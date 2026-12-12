import {
  createHash,
  randomUUID,
} from "node:crypto";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  logger,
} from "../../lib/logger.js";

import {
  embedDocuments,
} from "../../infrastructure/gemini/embedding.client.js";

import {
  extractPdf,
} from "../../infrastructure/pdf/pdf-extractor.js";

import {
  downloadDocumentObject,
} from "../../infrastructure/supabase/storage.client.js";

import {
  chunkDocument,
} from "./chunker.js";

import * as repository from "./ingestion.repository.js";

import type {
  EmbeddedDocumentChunk,
} from "./ingestion.types.js";

export interface IngestionServiceDependencies {
  downloadDocument(
    storageKey: string,
  ): Promise<Uint8Array>;

  extractDocument(
    bytes: Uint8Array,
  ): ReturnType<
    typeof extractPdf
  >;

  embedDocuments(
    inputs: Array<{
      title: string;
      content: string;
    }>,
  ): Promise<number[][]>;

  repository:
    typeof repository;
}

const defaultDependencies:
  IngestionServiceDependencies = {
    downloadDocument:
      downloadDocumentObject,

    extractDocument:
      extractPdf,

    embedDocuments,

    repository,
  };

function calculateSha256(
  bytes: Uint8Array,
): string {
  return createHash(
    "sha256",
  )
    .update(
      bytes,
    )
    .digest("hex");
}

function normalizeFailureReason(
  error: unknown,
): string {
  if (
    error instanceof Error
  ) {
    return error.message;
  }

  return "Document ingestion failed";
}

export class IngestionService {
  public constructor(
    private readonly dependencies:
      IngestionServiceDependencies =
        defaultDependencies,
  ) {}

  public async ingestVersion(
    tenant: TenantContext,
    documentId: string,
    versionId: string,
  ): Promise<void> {
    const processingToken =
      randomUUID();

    const target =
      await this.dependencies.repository
        .beginIngestion(
          tenant,
          documentId,
          versionId,
          processingToken,
        );

    try {
      const bytes =
        await this.dependencies
          .downloadDocument(
            target.storageKey,
          );

      const checksum =
        calculateSha256(
          bytes,
        );

      if (
        checksum !==
        target.checksumSha256
      ) {
        throw new Error(
          "Downloaded PDF checksum does not match the uploaded document checksum",
        );
      }

      const extracted =
        await this.dependencies
          .extractDocument(
            bytes,
          );

      if (
        extracted.pageCount <=
        0
      ) {
        throw new Error(
          "PDF contains no pages",
        );
      }

      const chunks =
        chunkDocument(
          extracted,
        );

      if (
        chunks.length ===
        0
      ) {
        throw new Error(
          "PDF contains no extractable text",
        );
      }

      const embeddings =
        await this.dependencies
          .embedDocuments(
            chunks.map(
              (chunk) => ({
                title:
                  `${target.documentName} — page ${chunk.pageNumber}`,

                content:
                  chunk.content,
              }),
            ),
          );

      if (
        embeddings.length !==
        chunks.length
      ) {
        throw new Error(
          "Embedding provider returned an unexpected number of vectors",
        );
      }

      const embeddedChunks:
        EmbeddedDocumentChunk[] =
          chunks.map(
            (
              chunk,
              index,
            ) => {
              const embedding =
                embeddings[index];

              if (!embedding) {
                throw new Error(
                  "Embedding provider omitted a document chunk",
                );
              }

              return {
                ...chunk,
                embedding,
              };
            },
          );

      await this.dependencies.repository
        .persistChunksAndActivate(
          tenant,
          target,
          embeddedChunks,
          extracted.pageCount,
        );

      logger.info(
        {
          documentId,
          versionId,
          pageCount:
            extracted.pageCount,
          chunkCount:
            embeddedChunks.length,
        },
        "document ingestion completed",
      );
    } catch (error) {
      const reason =
        normalizeFailureReason(
          error,
        );

      logger.error(
        {
          documentId,
          versionId,
          err: error,
          failureReason:
            reason,
        },
        "document ingestion pipeline failed",
      );

      try {
        await this.dependencies.repository
          .markIngestionFailed(
            tenant,
            target,
            reason,
          );
      } catch (
        lifecycleError
      ) {
        logger.error(
          {
            documentId,
            versionId,
            err:
              lifecycleError,
          },
          "failed to persist document ingestion failure",
        );
      }

      throw error;
    }
  }
}

export const ingestionService =
  new IngestionService();

export async function startDocumentIngestion(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
): Promise<void> {
  try {
    await ingestionService
      .ingestVersion(
        tenant,
        documentId,
        versionId,
      );
  } catch (
    error
  ) {
    logger.error(
      {
        documentId,
        versionId,
        err:
          error,
      },
      "document ingestion failed",
    );
  }
}