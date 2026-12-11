import {
  GoogleGenAI,
} from "@google/genai";

import {
  env,
} from "../../config/env.js";

export interface EmbeddingDocumentInput {
  title: string;
  content: string;
}

export class EmbeddingProviderError
  extends Error {
  public constructor(
    message: string,
  ) {
    super(message);

    this.name =
      "EmbeddingProviderError";
  }
}

let client:
  | GoogleGenAI
  | undefined;

function getClient():
  GoogleGenAI {
  if (
    !env.GEMINI_API_KEY
  ) {
    throw new EmbeddingProviderError(
      "Gemini embeddings are not configured",
    );
  }

  client ??=
    new GoogleGenAI({
      apiKey:
        env.GEMINI_API_KEY,
    });

  return client;
}

function createDocumentInput(
  input:
    EmbeddingDocumentInput,
): string {
  return [
    `title: ${input.title}`,
    `text: ${input.content}`,
  ].join(" | ");
}

async function embedOne(
  input:
    EmbeddingDocumentInput,
): Promise<number[]> {
  let response;

  try {
    response =
      await getClient()
        .models
        .embedContent({
          model:
            env.GEMINI_EMBEDDING_MODEL,

          contents:
            createDocumentInput(
              input,
            ),

          config: {
            outputDimensionality:
              env.GEMINI_EMBEDDING_DIMENSIONS,

            abortSignal:
              AbortSignal.timeout(
                env.GEMINI_EMBEDDING_TIMEOUT_MS,
              ),
          },
        });
  } catch {
    throw new EmbeddingProviderError(
      "Gemini embedding request failed",
    );
  }

  const values =
    response
      .embeddings?.[0]
      ?.values;

  if (
    !values ||
    values.length !==
      env.GEMINI_EMBEDDING_DIMENSIONS
  ) {
    throw new EmbeddingProviderError(
      "Gemini returned an invalid embedding",
    );
  }

  if (
    values.some(
      (value) =>
        typeof value !==
          "number" ||
        !Number.isFinite(
          value,
        ),
    )
  ) {
    throw new EmbeddingProviderError(
      "Gemini returned a non-finite embedding value",
    );
  }

  return values;
}

export async function embedDocuments(
  inputs:
    EmbeddingDocumentInput[],
): Promise<number[][]> {
  if (
    inputs.length === 0
  ) {
    return [];
  }

  const results =
    new Array<number[]>(
      inputs.length,
    );

  let nextIndex =
    0;

  async function worker():
    Promise<void> {
    while (true) {
      const index =
        nextIndex;

      nextIndex += 1;

      if (
        index >=
        inputs.length
      ) {
        return;
      }

      const input =
        inputs[index];

      if (!input) {
        throw new EmbeddingProviderError(
          "Embedding input is missing",
        );
      }

      results[index] =
        await embedOne(
          input,
        );
    }
  }

  const workerCount =
    Math.min(
      env.GEMINI_EMBEDDING_CONCURRENCY,
      inputs.length,
    );

  await Promise.all(
    Array.from(
      {
        length:
          workerCount,
      },
      () =>
        worker(),
    ),
  );

  return results;
}