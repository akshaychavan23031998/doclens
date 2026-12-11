import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  GroundedChatServiceDependencies,
} from "../src/modules/conversations/grounded-chat.service.js";

import {
  GroundedChatService,
} from "../src/modules/conversations/grounded-chat.service.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const conversationId =
  "22222222-2222-4222-8222-222222222222";

const documentId =
  "33333333-3333-4333-8333-333333333333";

const versionId =
  "44444444-4444-4444-8444-444444444444";

const firstChunkId =
  "55555555-5555-4555-8555-555555555555";

const secondChunkId =
  "66666666-6666-4666-8666-666666666666";

const replyToMessageId =
  "77777777-7777-4777-8777-777777777777";

function createDependencies() {
  return {
    retrieveEvidence:
      vi.fn(),

    generateAnswer:
      vi.fn(),

    appendAssistantMessage:
      vi.fn(),
  };
}

function createEvidenceResult() {
  return {
    target: {
      conversationId,

      documentId,

      documentName:
        "Annual Report",

      activeVersionId:
        versionId,
    },

    rankedCandidates:
      [],

    evidence: [
      {
        chunkId:
          firstChunkId,

        versionId,

        chunkIndex:
          0,

        pageNumber:
          4,

        content:
          "Revenue increased to 120 million in the reporting period.",

        vectorScore:
          0.82,

        textScore:
          0.5,

        hybridScore:
          0.03,
      },

      {
        chunkId:
          secondChunkId,

        versionId,

        chunkIndex:
          1,

        pageNumber:
          5,

        content:
          "Operating margin increased to 18 percent.",

        vectorScore:
          0.75,

        textScore:
          0.4,

        hybridScore:
          0.02,
      },
    ],

    hasSufficientEvidence:
      true,
  };
}

describe(
  "GroundedChatService",
  () => {
    let dependencies:
      ReturnType<
        typeof createDependencies
      >;

    beforeEach(
      () => {
        dependencies =
          createDependencies();

        dependencies
          .appendAssistantMessage
          .mockImplementation(
            async (
              _tenant,
              _conversationId,
              input,
            ) => input,
          );
      },
    );

    it(
      "abstains without calling Gemini when retrieval evidence is insufficient",
      async () => {
        dependencies
          .retrieveEvidence
          .mockResolvedValue({
            ...createEvidenceResult(),

            evidence:
              [],

            hasSufficientEvidence:
              false,
          });

        const service =
          new GroundedChatService(
            dependencies as unknown as
              GroundedChatServiceDependencies,
          );

        await service.answerQuestion(
          tenant,
          conversationId,
          "What is the CEO's favorite food?",
          replyToMessageId,
        );

        expect(
          dependencies
            .generateAnswer,
        ).not.toHaveBeenCalled();

        expect(
          dependencies
            .appendAssistantMessage,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          expect.objectContaining({
            expectedActiveVersionId:
              versionId,

            replyToMessageId,

            citations:
              [],
          }),
        );
      },
    );

    it(
      "maps model source numbers to trusted chunk IDs and persisted evidence",
      async () => {
        dependencies
          .retrieveEvidence
          .mockResolvedValue(
            createEvidenceResult(),
          );

        dependencies
          .generateAnswer
          .mockResolvedValue({
            status:
              "ANSWER",

            answer:
              "Revenue increased to 120 million and operating margin reached 18 percent.",

            citations: [
              1,
              2,
            ],
          });

        const service =
          new GroundedChatService(
            dependencies as unknown as
              GroundedChatServiceDependencies,
          );

        await service.answerQuestion(
          tenant,
          conversationId,
          "How did the business perform?",
          replyToMessageId,
        );

        expect(
          dependencies
            .appendAssistantMessage,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          {
            content:
              "Revenue increased to 120 million and operating margin reached 18 percent.",

            expectedActiveVersionId:
              versionId,

            replyToMessageId,

            citations: [
              {
                chunkId:
                  firstChunkId,

                quote:
                  "Revenue increased to 120 million in the reporting period.",
              },

              {
                chunkId:
                  secondChunkId,

                quote:
                  "Operating margin increased to 18 percent.",
              },
            ],
          },
        );
      },
    );

    it(
      "downgrades an answer to abstention when Gemini cites a nonexistent source",
      async () => {
        dependencies
          .retrieveEvidence
          .mockResolvedValue(
            createEvidenceResult(),
          );

        dependencies
          .generateAnswer
          .mockResolvedValue({
            status:
              "ANSWER",

            answer:
              "Unsupported answer",

            citations: [
              99,
            ],
          });

        const service =
          new GroundedChatService(
            dependencies as unknown as
              GroundedChatServiceDependencies,
          );

        await service.answerQuestion(
          tenant,
          conversationId,
          "Question",
          replyToMessageId,
        );

        expect(
          dependencies
            .appendAssistantMessage,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          expect.objectContaining({
            expectedActiveVersionId:
              versionId,

            replyToMessageId,

            citations:
              [],
          }),
        );
      },
    );

    it(
      "persists a deterministic abstention when Gemini says evidence is insufficient",
      async () => {
        dependencies
          .retrieveEvidence
          .mockResolvedValue(
            createEvidenceResult(),
          );

        dependencies
          .generateAnswer
          .mockResolvedValue({
            status:
              "ABSTAIN",

            answer:
              "The evidence does not support this.",

            citations:
              [],
          });

        const service =
          new GroundedChatService(
            dependencies as unknown as
              GroundedChatServiceDependencies,
          );

        await service.answerQuestion(
          tenant,
          conversationId,
          "Unsupported question",
          replyToMessageId,
        );

        expect(
          dependencies
            .appendAssistantMessage,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          expect.objectContaining({
            content:
              "I couldn't find enough evidence in the active document to answer that reliably.",

            replyToMessageId,

            citations:
              [],
          }),
        );
      },
    );

    it(
      "deduplicates repeated model citation numbers",
      async () => {
        dependencies
          .retrieveEvidence
          .mockResolvedValue(
            createEvidenceResult(),
          );

        dependencies
          .generateAnswer
          .mockResolvedValue({
            status:
              "ANSWER",

            answer:
              "Revenue increased.",

            citations: [
              1,
              1,
              1,
            ],
          });

        const service =
          new GroundedChatService(
            dependencies as unknown as
              GroundedChatServiceDependencies,
          );

        await service.answerQuestion(
          tenant,
          conversationId,
          "What happened to revenue?",
          replyToMessageId,
        );

        const persistenceInput =
          dependencies
            .appendAssistantMessage
            .mock
            .calls[0]?.[2];

        expect(
          persistenceInput
            ?.replyToMessageId,
        ).toBe(
          replyToMessageId,
        );

        expect(
          persistenceInput
            ?.citations,
        ).toHaveLength(
          1,
        );

        expect(
          persistenceInput
            ?.citations[0]
            ?.chunkId,
        ).toBe(
          firstChunkId,
        );
      },
    );
  },
);