import {
  DocumentStatus,
  DocumentVersionStatus,
  MessageRole,
  prisma,
} from "@doclens/database";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  tenantWhere,
} from "../../lib/tenant-repository.js";

import {
  ConversationDocumentChangedError,
  ConversationDocumentNotFoundError,
  ConversationIdempotencyConflictError,
  ConversationNotFoundError,
  InvalidAssistantCitationError,
} from "./conversation.errors.js";

import type {
  AppendAssistantMessageInput,
} from "./conversation.types.js";

const messageWithCitationsInclude = {
  citations: {
    orderBy: {
      createdAt:
        "asc" as const,
    },

    include: {
      chunk: {
        select: {
          pageNumber:
            true,
        },
      },
    },
  },
};

const idempotentUserMessageInclude = {
  ...messageWithCitationsInclude,

  reply: {
    include:
      messageWithCitationsInclude,
  },
};

const conversationSummaryInclude = {
  document: {
    select: {
      id:
        true,

      name:
        true,

      status:
        true,

      activeVersionId:
        true,
    },
  },

  _count: {
    select: {
      messages:
        true,
    },
  },
};

const conversationDetailInclude = {
  document: {
    select: {
      id:
        true,

      name:
        true,

      status:
        true,

      activeVersionId:
        true,
    },
  },

  messages: {
    orderBy: {
      createdAt:
        "asc" as const,
    },

    include:
      messageWithCitationsInclude,
  },
};

interface LockedDocumentRow {
  id: string;
  activeVersionId: string;
}

function assertIdempotentUserMessage(
  message: {
    role:
      MessageRole;

    content:
      string;
  },
  content: string,
): void {
  if (
    message.role !==
      MessageRole.USER ||
    message.content !==
      content
  ) {
    throw new ConversationIdempotencyConflictError();
  }
}

export async function createConversationForTenant(
  tenant: TenantContext,
  documentId: string,
  title?: string,
) {
  return prisma.$transaction(
    async (
      tx,
    ) => {
      const document =
        await tx.document.findFirst({
          where: {
            id:
              documentId,

            ...tenantWhere(
              tenant,
            ),

            deletedAt:
              null,

            status: {
              notIn: [
                DocumentStatus.DELETING,
                DocumentStatus.DELETED,
              ],
            },
          },

          select: {
            id:
              true,
          },
        });

      if (
        !document
      ) {
        throw new ConversationDocumentNotFoundError();
      }

      return tx.conversation.create({
        data: {
          ownerId:
            tenant.ownerId,

          documentId,

          title:
            title ??
            null,
        },

        include:
          conversationSummaryInclude,
      });
    },
  );
}

export async function listConversationsForTenant(
  tenant: TenantContext,
  page: number,
  limit: number,
) {
  const skip =
    (
      page -
      1
    ) *
    limit;

  const where = {
    ...tenantWhere(
      tenant,
    ),

    deletedAt:
      null,
  };

  const [
    conversations,
    total,
  ] =
    await prisma.$transaction([
      prisma.conversation.findMany({
        where,

        include:
          conversationSummaryInclude,

        orderBy: {
          updatedAt:
            "desc",
        },

        skip,

        take:
          limit,
      }),

      prisma.conversation.count({
        where,
      }),
    ]);

  return {
    conversations,
    total,
  };
}

export async function getConversationForTenant(
  tenant: TenantContext,
  conversationId: string,
) {
  const conversation =
    await prisma.conversation.findFirst({
      where: {
        id:
          conversationId,

        ...tenantWhere(
          tenant,
        ),

        deletedAt:
          null,
      },

      include:
        conversationDetailInclude,
    });

  if (
    !conversation
  ) {
    throw new ConversationNotFoundError();
  }

  return conversation;
}

export async function appendUserMessage(
  tenant: TenantContext,
  conversationId: string,
  content: string,
  fallbackTitle: string,
) {
  return prisma.$transaction(
    async (
      tx,
    ) => {
      const conversation =
        await tx.conversation.findFirst({
          where: {
            id:
              conversationId,

            ...tenantWhere(
              tenant,
            ),

            deletedAt:
              null,
          },

          select: {
            id:
              true,

            title:
              true,
          },
        });

      if (
        !conversation
      ) {
        throw new ConversationNotFoundError();
      }

      const message =
        await tx.message.create({
          data: {
            conversationId,

            role:
              MessageRole.USER,

            content,
          },

          include:
            messageWithCitationsInclude,
        });

      await tx.conversation.update({
        where: {
          id:
            conversationId,
        },

        data: {
          updatedAt:
            new Date(),

          ...(
            conversation.title
              ? {}
              : {
                  title:
                    fallbackTitle,
                }
          ),
        },
      });

      return message;
    },
  );
}

export async function getOrCreateUserMessageForRequest(
  tenant: TenantContext,
  conversationId: string,
  content: string,
  fallbackTitle: string,
  clientRequestId: string,
) {
  return prisma.$transaction(
    async (
      tx,
    ) => {
      const conversation =
        await tx.conversation.findFirst({
          where: {
            id:
              conversationId,

            ...tenantWhere(
              tenant,
            ),

            deletedAt:
              null,
          },

          select: {
            id:
              true,

            title:
              true,
          },
        });

      if (
        !conversation
      ) {
        throw new ConversationNotFoundError();
      }

      const existingMessage =
        await tx.message.findUnique({
          where: {
            conversationId_clientRequestId: {
              conversationId,

              clientRequestId,
            },
          },

          include:
            idempotentUserMessageInclude,
        });

      if (
        existingMessage
      ) {
        assertIdempotentUserMessage(
          existingMessage,
          content,
        );

        return {
          userMessage:
            existingMessage,

          assistantMessage:
            existingMessage.reply,
        };
      }

      /*
       * The compound unique constraint on
       * (conversationId, clientRequestId)
       * is the final concurrency guard.
       *
       * Two near-simultaneous requests may both
       * reach this upsert after seeing no row.
       * PostgreSQL still guarantees only one USER
       * message exists for the request ID.
       */
      const userMessage =
        await tx.message.upsert({
          where: {
            conversationId_clientRequestId: {
              conversationId,

              clientRequestId,
            },
          },

          update:
            {},

          create: {
            conversationId,

            role:
              MessageRole.USER,

            content,

            clientRequestId,
          },

          include:
            idempotentUserMessageInclude,
        });

      assertIdempotentUserMessage(
        userMessage,
        content,
      );

      await tx.conversation.update({
        where: {
          id:
            conversationId,
        },

        data: {
          updatedAt:
            new Date(),

          ...(
            conversation.title
              ? {}
              : {
                  title:
                    fallbackTitle,
                }
          ),
        },
      });

      return {
        userMessage,

        assistantMessage:
          userMessage.reply,
      };
    },
  );
}

export async function appendAssistantMessage(
  tenant: TenantContext,
  conversationId: string,
  input: AppendAssistantMessageInput,
) {
  return prisma.$transaction(
    async (
      tx,
    ) => {
      const conversation =
        await tx.conversation.findFirst({
          where: {
            id:
              conversationId,

            ...tenantWhere(
              tenant,
            ),

            deletedAt:
              null,
          },

          select: {
            id:
              true,

            documentId:
              true,
          },
        });

      if (
        !conversation
      ) {
        throw new ConversationNotFoundError();
      }

      /*
       * The assistant reply must belong to a USER
       * message inside this exact tenant-owned
       * conversation.
       */
      const userMessage =
        await tx.message.findFirst({
          where: {
            id:
              input.replyToMessageId,

            conversationId,

            role:
              MessageRole.USER,
          },

          select: {
            id:
              true,
          },
        });

      if (
        !userMessage
      ) {
        throw new ConversationIdempotencyConflictError();
      }

      /*
       * If this exact request already completed,
       * return the persisted assistant instead of
       * generating or inserting another reply.
       */
      const existingAssistant =
        await tx.message.findUnique({
          where: {
            replyToMessageId:
              input.replyToMessageId,
          },

          include:
            messageWithCitationsInclude,
        });

      if (
        existingAssistant
      ) {
        return existingAssistant;
      }

      /*
       * Lock the document row while validating the
       * active version and persisting the answer.
       *
       * A replacement activation also updates this
       * row, so it cannot silently switch versions
       * between this check and message persistence.
       */
      const lockedDocuments =
        await tx.$queryRaw<
          LockedDocumentRow[]
        >`
          SELECT
            "id" AS "id",
            "active_version_id" AS "activeVersionId"

          FROM "documents"

          WHERE
            "id" =
              CAST(${conversation.documentId} AS uuid)

            AND "owner_id" =
              CAST(${tenant.ownerId} AS uuid)

            AND "deleted_at"
              IS NULL

            AND "status" =
              'READY'::"DocumentStatus"

            AND "active_version_id" =
              CAST(${input.expectedActiveVersionId} AS uuid)

          FOR SHARE
        `;

      const lockedDocument =
        lockedDocuments[0];

      if (
        !lockedDocument
      ) {
        throw new ConversationDocumentChangedError();
      }

      const activeVersion =
        await tx.documentVersion.findFirst({
          where: {
            id:
              input.expectedActiveVersionId,

            documentId:
              conversation.documentId,

            deletedAt:
              null,

            status:
              DocumentVersionStatus.READY,
          },

          select: {
            id:
              true,
          },
        });

      if (
        !activeVersion
      ) {
        throw new ConversationDocumentChangedError();
      }

      const citationByChunkId =
        new Map<
          string,
          string
        >();

      for (
        const citation of input.citations
      ) {
        citationByChunkId.set(
          citation.chunkId,
          citation.quote,
        );
      }

      const citationChunkIds = [
        ...citationByChunkId.keys(),
      ];

      if (
        citationChunkIds.length >
        0
      ) {
        const allowedChunks =
          await tx.documentChunk.findMany({
            where: {
              id: {
                in:
                  citationChunkIds,
              },

              versionId:
                input.expectedActiveVersionId,

              version: {
                documentId:
                  conversation.documentId,
              },
            },

            select: {
              id:
                true,
            },
          });

        if (
          allowedChunks.length !==
          citationChunkIds.length
        ) {
          throw new InvalidAssistantCitationError(
            "One or more citations do not belong to the expected active document version",
          );
        }
      }

      /*
       * replyToMessageId is unique.
       *
       * If two retries reach this point together,
       * the upsert guarantees only one ASSISTANT
       * reply is stored for the USER message.
       */
      const message =
        await tx.message.upsert({
          where: {
            replyToMessageId:
              input.replyToMessageId,
          },

          update:
            {},

          create: {
            conversationId,

            role:
              MessageRole.ASSISTANT,

            content:
              input.content,

            replyToMessageId:
              input.replyToMessageId,

            citations:
              citationChunkIds.length ===
              0
                ? undefined
                : {
                    create:
                      citationChunkIds.map(
                        (
                          chunkId,
                        ) => ({
                          chunkId,

                          quote:
                            citationByChunkId.get(
                              chunkId,
                            )!,
                        }),
                      ),
                  },
          },

          include:
            messageWithCitationsInclude,
        });

      await tx.conversation.update({
        where: {
          id:
            conversationId,
        },

        data: {
          updatedAt:
            new Date(),
        },
      });

      return message;
    },
  );
}

export async function deleteConversationForTenant(
  tenant: TenantContext,
  conversationId: string,
): Promise<void> {
  const result =
    await prisma.conversation.deleteMany({
      where: {
        id:
          conversationId,

        ...tenantWhere(
          tenant,
        ),
      },
    });

  if (
    result.count ===
    0
  ) {
    throw new ConversationNotFoundError();
  }
}