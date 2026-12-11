import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  generateGroundedAnswer,
} from "../../infrastructure/gemini/grounded-answer.client.js";

import type {
  GroundedAnswerResult,
} from "../../infrastructure/gemini/grounded-answer.client.js";

import {
  retrievalService,
} from "../retrieval/retrieval.service.js";

import type {
  RetrievalEvidenceResult,
  SelectedEvidence,
} from "../retrieval/retrieval.types.js";

import * as conversationRepository from "./conversation.repository.js";

import type {
  AppendAssistantMessageInput,
} from "./conversation.types.js";

const ABSTAIN_MESSAGE =
  "I couldn't find enough evidence in the active document to answer that reliably.";

export interface GroundedChatServiceDependencies {
  retrieveEvidence(
    tenant: TenantContext,
    conversationId: string,
    question: string,
  ): Promise<RetrievalEvidenceResult>;

  generateAnswer(
    input: {
      question:
        string;

      documentName:
        string;

      evidence:
        SelectedEvidence[];
    },
  ): Promise<GroundedAnswerResult>;

  appendAssistantMessage:
    typeof conversationRepository.appendAssistantMessage;
}

const defaultDependencies:
  GroundedChatServiceDependencies = {
    retrieveEvidence:
      (
        tenant,
        conversationId,
        question,
      ) =>
        retrievalService
          .retrieveEvidence(
            tenant,
            conversationId,
            question,
          ),

    generateAnswer:
      generateGroundedAnswer,

    appendAssistantMessage:
      conversationRepository
        .appendAssistantMessage,
  };

function buildCitations(
  generation:
    GroundedAnswerResult,
  evidence:
    SelectedEvidence[],
) {
  if (
    generation.status !==
    "ANSWER"
  ) {
    return [];
  }

  const uniqueNumbers = [
    ...new Set(
      generation.citations,
    ),
  ];

  if (
    uniqueNumbers.length ===
    0
  ) {
    return null;
  }

  const citations:
    AppendAssistantMessageInput[
      "citations"
    ] = [];

  for (
    const sourceNumber of uniqueNumbers
  ) {
    const evidenceItem =
      evidence[
        sourceNumber -
        1
      ];

    if (
      !evidenceItem
    ) {
      /*
       * Model attempted to cite a source that
       * the backend never supplied.
       *
       * Do not partially trust the response.
       */
      return null;
    }

    citations.push({
      chunkId:
        evidenceItem.chunkId,

      /*
       * Quote provenance comes from persisted
       * evidence, never model-generated text.
       */
      quote:
        evidenceItem.content,
    });
  }

  return citations;
}

export class GroundedChatService {
  public constructor(
    private readonly dependencies:
      GroundedChatServiceDependencies =
        defaultDependencies,
  ) {}

  public async answerQuestion(
    tenant: TenantContext,
    conversationId: string,
    question: string,
    replyToMessageId: string,
  ) {
    const retrieval =
      await this.dependencies
        .retrieveEvidence(
          tenant,
          conversationId,
          question,
        );

    /*
     * First abstention gate.
     *
     * No useful retrieval evidence means no
     * expensive generation call at all.
     */
    if (
      !retrieval.hasSufficientEvidence ||
      retrieval.evidence.length ===
        0
    ) {
      return this.dependencies
        .appendAssistantMessage(
          tenant,
          conversationId,
          {
            content:
              ABSTAIN_MESSAGE,

            expectedActiveVersionId:
              retrieval.target
                .activeVersionId,

            replyToMessageId,

            citations:
              [],
          },
        );
    }

    const generation =
      await this.dependencies
        .generateAnswer({
          question,

          documentName:
            retrieval.target
              .documentName,

          evidence:
            retrieval.evidence,
        });

    /*
     * Second abstention gate.
     */
    if (
      generation.status ===
      "ABSTAIN"
    ) {
      return this.dependencies
        .appendAssistantMessage(
          tenant,
          conversationId,
          {
            content:
              ABSTAIN_MESSAGE,

            expectedActiveVersionId:
              retrieval.target
                .activeVersionId,

            replyToMessageId,

            citations:
              [],
          },
        );
    }

    const citations =
      buildCitations(
        generation,
        retrieval.evidence,
      );

    /*
     * An ANSWER without trustworthy citation
     * references is downgraded to abstention.
     */
    if (
      !citations ||
      citations.length ===
        0 ||
      !generation.answer.trim()
    ) {
      return this.dependencies
        .appendAssistantMessage(
          tenant,
          conversationId,
          {
            content:
              ABSTAIN_MESSAGE,

            expectedActiveVersionId:
              retrieval.target
                .activeVersionId,

            replyToMessageId,

            citations:
              [],
          },
        );
    }

    return this.dependencies
      .appendAssistantMessage(
        tenant,
        conversationId,
        {
          content:
            generation.answer.trim(),

          expectedActiveVersionId:
            retrieval.target
              .activeVersionId,

          replyToMessageId,

          citations,
        },
      );
  }
}

export const groundedChatService =
  new GroundedChatService();