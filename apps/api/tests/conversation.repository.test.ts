import { randomUUID } from "node:crypto";

import {
  DocumentStatus,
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
  ConversationNotFoundError,
} from "../src/modules/conversations/conversation.errors.js";
import {
  createConversationForTenant,
  getConversationForTenant,
} from "../src/modules/conversations/conversation.repository.js";

const userA = randomUUID();
const userB = randomUUID();

const documentA = randomUUID();
const documentB = randomUUID();

const tenantA = {
  ownerId: userA,
};

const tenantB = {
  ownerId: userB,
};

beforeAll(async () => {
  await prisma.userProfile.createMany({
    data: [
      {
        id: userA,
        email: `${userA}@example.com`,
      },

      {
        id: userB,
        email: `${userB}@example.com`,
      },
    ],
  });

  await prisma.document.createMany({
    data: [
      {
        id: documentA,
        ownerId: userA,
        name: "User A Document",
        status:
          DocumentStatus.PENDING_UPLOAD,
      },

      {
        id: documentB,
        ownerId: userB,
        name: "User B Document",
        status:
          DocumentStatus.PENDING_UPLOAD,
      },
    ],
  });
});

afterAll(async () => {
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
});

describe(
  "conversation repository tenant isolation",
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
  },
);