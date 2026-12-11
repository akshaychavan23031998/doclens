import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  ConversationServiceDependencies,
} from "../src/modules/conversations/conversation.service.js";

import {
  ConversationService,
} from "../src/modules/conversations/conversation.service.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const documentId =
  "22222222-2222-4222-8222-222222222222";

const conversationId =
  "33333333-3333-4333-8333-333333333333";

const versionId =
  "44444444-4444-4444-8444-444444444444";

const userMessageId =
  "55555555-5555-4555-8555-555555555555";

const assistantMessageId =
  "66666666-6666-4666-8666-666666666666";

const clientRequestId =
  "77777777-7777-4777-8777-777777777777";

function createSummaryRecord() {
  const now =
    new Date();

  return {
    id:
      conversationId,

    ownerId:
      tenant.ownerId,

    documentId,

    title:
      "Annual Report",

    createdAt:
      now,

    updatedAt:
      now,

    deletedAt:
      null,

    document: {
      id:
        documentId,

      name:
        "Annual Report",

      status:
        "READY" as const,

      activeVersionId:
        versionId,
    },

    _count: {
      messages:
        0,
    },
  };
}

function createDependencies() {
  return {
    answerQuestion:
      vi.fn(),

    repository: {
      createConversationForTenant:
        vi.fn(),

      listConversationsForTenant:
        vi.fn(),

      getConversationForTenant:
        vi.fn(),

      appendUserMessage:
        vi.fn(),

      getOrCreateUserMessageForRequest:
        vi.fn(),

      appendAssistantMessage:
        vi.fn(),

      deleteConversationForTenant:
        vi.fn(),
    },
  };
}

describe(
  "ConversationService",
  () => {
    it(
      "creates a conversation scoped to a document",
      async () => {
        const dependencies =
          createDependencies();

        dependencies.repository
          .createConversationForTenant
          .mockResolvedValue(
            createSummaryRecord(),
          );

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        const result =
          await service.createConversation(
            tenant,
            {
              documentId,

              title:
                "Annual Report",
            },
          );

        expect(
          result.id,
        ).toBe(
          conversationId,
        );

        expect(
          result.document.id,
        ).toBe(
          documentId,
        );

        expect(
          dependencies.repository
            .createConversationForTenant,
        ).toHaveBeenCalledWith(
          tenant,
          documentId,
          "Annual Report",
        );
      },
    );

    it(
      "creates a fallback title from the first user message",
      async () => {
        const dependencies =
          createDependencies();

        const now =
          new Date();

        dependencies.repository
          .appendUserMessage
          .mockResolvedValue({
            id:
              userMessageId,

            conversationId,

            role:
              "USER" as const,

            content:
              "What is the total revenue?",

            clientRequestId:
              null,

            replyToMessageId:
              null,

            createdAt:
              now,

            citations:
              [],
          });

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        await service.appendUserMessage(
          tenant,
          conversationId,
          "What is the total revenue?",
        );

        expect(
          dependencies.repository
            .appendUserMessage,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          "What is the total revenue?",
          "What is the total revenue?",
        );
      },
    );

    it(
      "truncates long generated titles",
      async () => {
        const dependencies =
          createDependencies();

        dependencies.repository
          .appendUserMessage
          .mockResolvedValue({
            id:
              userMessageId,

            conversationId,

            role:
              "USER" as const,

            content:
              "x".repeat(
                100,
              ),

            clientRequestId:
              null,

            replyToMessageId:
              null,

            createdAt:
              new Date(),

            citations:
              [],
          });

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        await service.appendUserMessage(
          tenant,
          conversationId,
          "x".repeat(
            100,
          ),
        );

        const call =
          dependencies.repository
            .appendUserMessage
            .mock.calls[0];

        const generatedTitle =
          call?.[3] as string;

        expect(
          generatedTitle.length,
        ).toBe(
          80,
        );

        expect(
          generatedTitle.endsWith(
            "...",
          ),
        ).toBe(
          true,
        );
      },
    );

    it(
      "reuses the idempotent user message before requesting the grounded assistant answer",
      async () => {
        const dependencies =
          createDependencies();

        const userCreatedAt =
          new Date(
            "2026-12-11T12:00:00.000Z",
          );

        const assistantCreatedAt =
          new Date(
            "2026-12-11T12:00:01.000Z",
          );

        const userMessage = {
          id:
            userMessageId,

          conversationId,

          role:
            "USER" as const,

          content:
            "What is the revenue?",

          clientRequestId,

          replyToMessageId:
            null,

          createdAt:
            userCreatedAt,

          citations:
            [],

          reply:
            null,
        };

        dependencies.repository
          .getOrCreateUserMessageForRequest
          .mockResolvedValue({
            userMessage,

            assistantMessage:
              null,
          });

        dependencies
          .answerQuestion
          .mockResolvedValue({
            id:
              assistantMessageId,

            conversationId,

            role:
              "ASSISTANT" as const,

            content:
              "Revenue was 120 million.",

            clientRequestId:
              null,

            replyToMessageId:
              userMessageId,

            createdAt:
              assistantCreatedAt,

            citations:
              [],
          });

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        const result =
          await service
            .appendUserMessageAndAnswer(
              tenant,
              conversationId,
              "What is the revenue?",
              clientRequestId,
            );

        expect(
          dependencies.repository
            .getOrCreateUserMessageForRequest,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          "What is the revenue?",
          "What is the revenue?",
          clientRequestId,
        );

        expect(
          dependencies
            .answerQuestion,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          "What is the revenue?",
          userMessageId,
        );

        expect(
          result.userMessage.id,
        ).toBe(
          userMessageId,
        );

        expect(
          result.assistantMessage.id,
        ).toBe(
          assistantMessageId,
        );
      },
    );

    it(
      "returns an already persisted idempotent turn without generating another answer",
      async () => {
        const dependencies =
          createDependencies();

        const userCreatedAt =
          new Date(
            "2026-12-11T12:00:00.000Z",
          );

        const assistantCreatedAt =
          new Date(
            "2026-12-11T12:00:01.000Z",
          );

        const assistantMessage = {
          id:
            assistantMessageId,

          conversationId,

          role:
            "ASSISTANT" as const,

          content:
            "Revenue was 120 million.",

          clientRequestId:
            null,

          replyToMessageId:
            userMessageId,

          createdAt:
            assistantCreatedAt,

          citations:
            [],
        };

        dependencies.repository
          .getOrCreateUserMessageForRequest
          .mockResolvedValue({
            userMessage: {
              id:
                userMessageId,

              conversationId,

              role:
                "USER" as const,

              content:
                "What is the revenue?",

              clientRequestId,

              replyToMessageId:
                null,

              createdAt:
                userCreatedAt,

              citations:
                [],

              reply:
                assistantMessage,
            },

            assistantMessage,
          });

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        const result =
          await service
            .appendUserMessageAndAnswer(
              tenant,
              conversationId,
              "What is the revenue?",
              clientRequestId,
            );

        expect(
          dependencies
            .answerQuestion,
        ).not.toHaveBeenCalled();

        expect(
          result.userMessage.id,
        ).toBe(
          userMessageId,
        );

        expect(
          result.assistantMessage.id,
        ).toBe(
          assistantMessageId,
        );
      },
    );

    it(
      "delegates conversation deletion using the tenant context",
      async () => {
        const dependencies =
          createDependencies();

        dependencies.repository
          .deleteConversationForTenant
          .mockResolvedValue(
            undefined,
          );

        const service =
          new ConversationService(
            dependencies as unknown as
              ConversationServiceDependencies,
          );

        await service.deleteConversation(
          tenant,
          conversationId,
        );

        expect(
          dependencies.repository
            .deleteConversationForTenant,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
        );
      },
    );
  },
);