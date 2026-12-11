import {
  randomUUID,
} from "node:crypto";

import {
  DocumentStatus,
  DocumentVersionStatus,
  MessageRole,
  prisma,
} from "@doclens/database";

import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  ConversationDocumentChangedError,
} from "../src/modules/conversations/conversation.errors.js";

import {
  appendAssistantMessage,
} from "../src/modules/conversations/conversation.repository.js";

const createdUserIds:
  string[] = [];

async function createUser() {
  const ownerId =
    randomUUID();

  createdUserIds.push(
    ownerId,
  );

  await prisma.userProfile.create({
    data: {
      id:
        ownerId,

      email:
        `${ownerId}@example.com`,
    },
  });

  return {
    ownerId,
  };
}

async function createReadyConversation(
  ownerId: string,
) {
  const documentId =
    randomUUID();

  const versionId =
    randomUUID();

  const chunkId =
    randomUUID();

  await prisma.document.create({
    data: {
      id:
        documentId,

      ownerId,

      name:
        "Annual Report",

      status:
        DocumentStatus.READY,

      versions: {
        create: {
          id:
            versionId,

          versionNumber:
            1,

          originalName:
            "report.pdf",

          storageKey:
            `${ownerId}/${documentId}/${versionId}/report.pdf`,

          mimeType:
            "application/pdf",

          sizeBytes:
            BigInt(
              100,
            ),

          checksumSha256:
            "a".repeat(
              64,
            ),

          status:
            DocumentVersionStatus.READY,

          pageCount:
            1,

          activatedAt:
            new Date(),

          chunks: {
            create: {
              id:
                chunkId,

              chunkIndex:
                0,

              pageNumber:
                4,

              content:
                "Revenue increased to 120 million.",

              tokenCount:
                8,

              metadata: {
                source:
                  "pdf",

                pageNumber:
                  4,

                overlapCharacters:
                  0,
              },
            },
          },
        },
      },
    },
  });

  await prisma.document.update({
    where: {
      id:
        documentId,
    },

    data: {
      activeVersionId:
        versionId,
    },
  });

  const conversation =
    await prisma.conversation.create({
      data: {
        ownerId,

        documentId,

        title:
          "Annual Report Chat",
      },
    });

  return {
    documentId,
    versionId,
    chunkId,

    conversationId:
      conversation.id,
  };
}

async function createUserMessage(
  conversationId: string,
) {
  return prisma.message.create({
    data: {
      conversationId,

      role:
        MessageRole.USER,

      content:
        "What was the revenue?",

      clientRequestId:
        randomUUID(),
    },
  });
}

afterEach(
  async () => {
    if (
      createdUserIds.length ===
      0
    ) {
      return;
    }

    await prisma.userProfile.deleteMany({
      where: {
        id: {
          in:
            createdUserIds,
        },
      },
    });

    createdUserIds.splice(
      0,
      createdUserIds.length,
    );
  },
);

describe(
  "assistant message persistence",
  () => {
    it(
      "persists citations only for the expected active version",
      async () => {
        const tenant =
          await createUser();

        const {
          versionId,
          chunkId,
          conversationId,
        } =
          await createReadyConversation(
            tenant.ownerId,
          );

        const userMessage =
          await createUserMessage(
            conversationId,
          );

        const message =
          await appendAssistantMessage(
            tenant,
            conversationId,
            {
              content:
                "Revenue increased to 120 million.",

              expectedActiveVersionId:
                versionId,

              replyToMessageId:
                userMessage.id,

              citations: [
                {
                  chunkId,

                  quote:
                    "Revenue increased to 120 million.",
                },
              ],
            },
          );

        expect(
          message.role,
        ).toBe(
          "ASSISTANT",
        );

        expect(
          message.replyToMessageId,
        ).toBe(
          userMessage.id,
        );

        expect(
          message.citations,
        ).toHaveLength(
          1,
        );

        expect(
          message.citations[0]
            ?.chunk.pageNumber,
        ).toBe(
          4,
        );
      },
    );

    it(
      "returns the existing assistant when the same user message is persisted again",
      async () => {
        const tenant =
          await createUser();

        const {
          versionId,
          chunkId,
          conversationId,
        } =
          await createReadyConversation(
            tenant.ownerId,
          );

        const userMessage =
          await createUserMessage(
            conversationId,
          );

        const input = {
          content:
            "Revenue increased to 120 million.",

          expectedActiveVersionId:
            versionId,

          replyToMessageId:
            userMessage.id,

          citations: [
            {
              chunkId,

              quote:
                "Revenue increased to 120 million.",
            },
          ],
        };

        const first =
          await appendAssistantMessage(
            tenant,
            conversationId,
            input,
          );

        const second =
          await appendAssistantMessage(
            tenant,
            conversationId,
            input,
          );

        expect(
          second.id,
        ).toBe(
          first.id,
        );

        const assistantCount =
          await prisma.message.count({
            where: {
              conversationId,

              role:
                MessageRole.ASSISTANT,

              replyToMessageId:
                userMessage.id,
            },
          });

        expect(
          assistantCount,
        ).toBe(
          1,
        );
      },
    );

    it(
      "refuses to persist an answer when the active document version changed",
      async () => {
        const tenant =
          await createUser();

        const {
          documentId,
          versionId,
          conversationId,
        } =
          await createReadyConversation(
            tenant.ownerId,
          );

        const userMessage =
          await createUserMessage(
            conversationId,
          );

        const replacementVersionId =
          randomUUID();

        await prisma.documentVersion.create({
          data: {
            id:
              replacementVersionId,

            documentId,

            versionNumber:
              2,

            originalName:
              "replacement.pdf",

            storageKey:
              `${tenant.ownerId}/${documentId}/${replacementVersionId}/replacement.pdf`,

            mimeType:
              "application/pdf",

            sizeBytes:
              BigInt(
                100,
              ),

            checksumSha256:
              "b".repeat(
                64,
              ),

            status:
              DocumentVersionStatus.READY,

            pageCount:
              1,

            activatedAt:
              new Date(),
          },
        });

        await prisma.documentVersion.update({
          where: {
            id:
              versionId,
          },

          data: {
            status:
              DocumentVersionStatus.SUPERSEDED,
          },
        });

        await prisma.document.update({
          where: {
            id:
              documentId,
          },

          data: {
            activeVersionId:
              replacementVersionId,
          },
        });

        await expect(
          appendAssistantMessage(
            tenant,
            conversationId,
            {
              content:
                "This answer was generated from stale evidence.",

              expectedActiveVersionId:
                versionId,

              replyToMessageId:
                userMessage.id,

              citations:
                [],
            },
          ),
        ).rejects.toBeInstanceOf(
          ConversationDocumentChangedError,
        );

        const assistantCount =
          await prisma.message.count({
            where: {
              conversationId,

              role:
                MessageRole.ASSISTANT,
            },
          });

        expect(
          assistantCount,
        ).toBe(
          0,
        );
      },
    );
  },
);