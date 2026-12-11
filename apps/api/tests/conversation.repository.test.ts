import {
  randomUUID,
} from "node:crypto";

import {
  DocumentStatus,
  MessageRole,
  prisma,
} from "@doclens/database";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  ConversationDocumentNotFoundError,
  ConversationIdempotencyConflictError,
  ConversationNotFoundError,
} from "../src/modules/conversations/conversation.errors.js";

import {
  createConversationForTenant,
  getConversationForTenant,
  getOrCreateUserMessageForRequest,
} from "../src/modules/conversations/conversation.repository.js";

const userA =
  randomUUID();

const userB =
  randomUUID();

const documentA =
  randomUUID();

const documentB =
  randomUUID();

const tenantA = {
  ownerId:
    userA,
};

const tenantB = {
  ownerId:
    userB,
};

beforeAll(
  async () => {
    await prisma.userProfile.createMany({
      data: [
        {
          id:
            userA,

          email:
            `${userA}@example.com`,
        },

        {
          id:
            userB,

          email:
            `${userB}@example.com`,
        },
      ],
    });

    await prisma.document.createMany({
      data: [
        {
          id:
            documentA,

          ownerId:
            userA,

          name:
            "User A Document",

          status:
            DocumentStatus.PENDING_UPLOAD,
        },

        {
          id:
            documentB,

          ownerId:
            userB,

          name:
            "User B Document",

          status:
            DocumentStatus.PENDING_UPLOAD,
        },
      ],
    });
  },
);

afterAll(
  async () => {
    await prisma.userProfile.deleteMany({
      where: {
        id: {
          in: [
            userA,
            userB,
          ],
        },
      },
    });
  },
);

describe(
  "conversation repository tenant isolation and idempotency",
  () => {
    it(
      "prevents creating a conversation for another tenant's document",
      async () => {
        await expect(
          createConversationForTenant(
            tenantA,
            documentB,
          ),
        ).rejects.toBeInstanceOf(
          ConversationDocumentNotFoundError,
        );
      },
    );

    it(
      "prevents one tenant from reading another tenant's conversation",
      async () => {
        const conversation =
          await createConversationForTenant(
            tenantA,
            documentA,
            "Private Conversation",
          );

        await expect(
          getConversationForTenant(
            tenantB,
            conversation.id,
          ),
        ).rejects.toBeInstanceOf(
          ConversationNotFoundError,
        );
      },
    );

    it(
      "reuses the same USER message when an idempotent request is retried",
      async () => {
        const conversation =
          await createConversationForTenant(
            tenantA,
            documentA,
            "Idempotency Test",
          );

        const clientRequestId =
          randomUUID();

        const first =
          await getOrCreateUserMessageForRequest(
            tenantA,
            conversation.id,
            "What is revenue?",
            "What is revenue?",
            clientRequestId,
          );

        const second =
          await getOrCreateUserMessageForRequest(
            tenantA,
            conversation.id,
            "What is revenue?",
            "What is revenue?",
            clientRequestId,
          );

        expect(
          second.userMessage.id,
        ).toBe(
          first.userMessage.id,
        );

        const userMessageCount =
          await prisma.message.count({
            where: {
              conversationId:
                conversation.id,

              role:
                MessageRole.USER,

              clientRequestId,
            },
          });

        expect(
          userMessageCount,
        ).toBe(
          1,
        );
      },
    );

    it(
      "rejects reuse of the same request ID for different content",
      async () => {
        const conversation =
          await createConversationForTenant(
            tenantA,
            documentA,
            "Conflict Test",
          );

        const clientRequestId =
          randomUUID();

        await getOrCreateUserMessageForRequest(
          tenantA,
          conversation.id,
          "What is revenue?",
          "What is revenue?",
          clientRequestId,
        );

        await expect(
          getOrCreateUserMessageForRequest(
            tenantA,
            conversation.id,
            "What is operating margin?",
            "What is operating margin?",
            clientRequestId,
          ),
        ).rejects.toBeInstanceOf(
          ConversationIdempotencyConflictError,
        );

        const userMessageCount =
          await prisma.message.count({
            where: {
              conversationId:
                conversation.id,

              role:
                MessageRole.USER,

              clientRequestId,
            },
          });

        expect(
          userMessageCount,
        ).toBe(
          1,
        );
      },
    );
  },
);