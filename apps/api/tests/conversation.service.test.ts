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

function createSummaryRecord() {
  const now = new Date();

  return {
    id: conversationId,
    ownerId: tenant.ownerId,
    documentId,
    title: "Annual Report",
    createdAt: now,
    updatedAt: now,
    deletedAt: null,

    document: {
      id: documentId,
      name: "Annual Report",
      status: "READY" as const,
      activeVersionId:
        "44444444-4444-4444-8444-444444444444",
    },

    _count: {
      messages: 0,
    },
  };
}

function createDependencies() {
  return {
    repository: {
      createConversationForTenant:
        vi.fn(),

      listConversationsForTenant:
        vi.fn(),

      getConversationForTenant:
        vi.fn(),

      appendUserMessage:
        vi.fn(),

      appendAssistantMessage:
        vi.fn(),

      deleteConversationForTenant:
        vi.fn(),
    },
  };
}

describe("ConversationService", () => {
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
            title: "Annual Report",
          },
        );

      expect(result.id).toBe(
        conversationId,
      );

      expect(result.document.id).toBe(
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

      const now = new Date();

      dependencies.repository
        .appendUserMessage
        .mockResolvedValue({
          id:
            "55555555-5555-4555-8555-555555555555",

          conversationId,

          role: "USER" as const,

          content:
            "What is the total revenue?",

          createdAt: now,

          citations: [],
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
            "55555555-5555-4555-8555-555555555555",

          conversationId,

          role: "USER" as const,

          content: "x".repeat(100),

          createdAt: new Date(),

          citations: [],
        });

      const service =
        new ConversationService(
          dependencies as unknown as
            ConversationServiceDependencies,
        );

      await service.appendUserMessage(
        tenant,
        conversationId,
        "x".repeat(100),
      );

      const call =
        dependencies.repository
          .appendUserMessage
          .mock.calls[0];

      const generatedTitle =
        call?.[3] as string;

      expect(generatedTitle.length).toBe(
        80,
      );

      expect(
        generatedTitle.endsWith("..."),
      ).toBe(true);
    },
  );

  it(
    "delegates conversation deletion using the tenant context",
    async () => {
      const dependencies =
        createDependencies();

      dependencies.repository
        .deleteConversationForTenant
        .mockResolvedValue(undefined);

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
});