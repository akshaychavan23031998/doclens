import {
  DocumentStatus,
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
  ConversationDocumentNotFoundError,
  ConversationNotFoundError,
  InvalidAssistantCitationError,
} from "./conversation.errors.js";
import type {
  AppendAssistantMessageInput,
} from "./conversation.types.js";

const conversationSummaryInclude = {
  document: {
    select: {
      id: true,
      name: true,
      status: true,
      activeVersionId: true,
    },
  },

  _count: {
    select: {
      messages: true,
    },
  },
};

const conversationDetailInclude = {
  document: {
    select: {
      id: true,
      name: true,
      status: true,
      activeVersionId: true,
    },
  },

  messages: {
    orderBy: {
      createdAt: "asc" as const,
    },

    include: {
      citations: {
        orderBy: {
          createdAt: "asc" as const,
        },

        include: {
          chunk: {
            select: {
              pageNumber: true,
            },
          },
        },
      },
    },
  },
};

export async function createConversationForTenant(
  tenant: TenantContext,
  documentId: string,
  title?: string,
) {
  return prisma.$transaction(async (tx) => {
    const document =
      await tx.document.findFirst({
        where: {
          id: documentId,
          ...tenantWhere(tenant),
          deletedAt: null,

          status: {
            notIn: [
              DocumentStatus.DELETING,
              DocumentStatus.DELETED,
            ],
          },
        },

        select: {
          id: true,
        },
      });

    if (!document) {
      throw new ConversationDocumentNotFoundError();
    }

    return tx.conversation.create({
      data: {
        ownerId: tenant.ownerId,
        documentId,
        title: title ?? null,
      },

      include: conversationSummaryInclude,
    });
  });
}

export async function listConversationsForTenant(
  tenant: TenantContext,
  page: number,
  limit: number,
) {
  const skip = (page - 1) * limit;

  const where = {
    ...tenantWhere(tenant),
    deletedAt: null,
  };

  const [conversations, total] =
    await prisma.$transaction([
      prisma.conversation.findMany({
        where,

        include:
          conversationSummaryInclude,

        orderBy: {
          updatedAt: "desc",
        },

        skip,
        take: limit,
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
        id: conversationId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },

      include:
        conversationDetailInclude,
    });

  if (!conversation) {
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
  return prisma.$transaction(async (tx) => {
    const conversation =
      await tx.conversation.findFirst({
        where: {
          id: conversationId,
          ...tenantWhere(tenant),
          deletedAt: null,
        },

        select: {
          id: true,
          title: true,
        },
      });

    if (!conversation) {
      throw new ConversationNotFoundError();
    }

    const message =
      await tx.message.create({
        data: {
          conversationId,
          role: MessageRole.USER,
          content,
        },

        include: {
          citations: {
            include: {
              chunk: {
                select: {
                  pageNumber: true,
                },
              },
            },
          },
        },
      });

    await tx.conversation.update({
      where: {
        id: conversationId,
      },

      data: {
        updatedAt: new Date(),

        ...(conversation.title
          ? {}
          : {
              title: fallbackTitle,
            }),
      },
    });

    return message;
  });
}

export async function appendAssistantMessage(
  tenant: TenantContext,
  conversationId: string,
  input: AppendAssistantMessageInput,
) {
  return prisma.$transaction(async (tx) => {
    const conversation =
      await tx.conversation.findFirst({
        where: {
          id: conversationId,
          ...tenantWhere(tenant),
          deletedAt: null,
        },

        select: {
          id: true,
          documentId: true,
        },
      });

    if (!conversation) {
      throw new ConversationNotFoundError();
    }

    const citationByChunkId = new Map<
      string,
      string
    >();

    for (const citation of input.citations) {
      citationByChunkId.set(
        citation.chunkId,
        citation.quote,
      );
    }

    const citationChunkIds = [
      ...citationByChunkId.keys(),
    ];

    if (citationChunkIds.length > 0) {
      const document =
        await tx.document.findFirst({
          where: {
            id: conversation.documentId,
            ...tenantWhere(tenant),
            deletedAt: null,
          },

          select: {
            activeVersionId: true,
          },
        });

      if (
        !document ||
        !document.activeVersionId
      ) {
        throw new InvalidAssistantCitationError(
          "The conversation document has no active version",
        );
      }

      const allowedChunks =
        await tx.documentChunk.findMany({
          where: {
            id: {
              in: citationChunkIds,
            },

            versionId:
              document.activeVersionId,

            version: {
              documentId:
                conversation.documentId,
            },
          },

          select: {
            id: true,
          },
        });

      if (
        allowedChunks.length !==
        citationChunkIds.length
      ) {
        throw new InvalidAssistantCitationError(
          "One or more citations do not belong to the active document version",
        );
      }
    }

    const message =
      await tx.message.create({
        data: {
          conversationId,
          role: MessageRole.ASSISTANT,
          content: input.content,

          citations:
            citationChunkIds.length === 0
              ? undefined
              : {
                  create:
                    citationChunkIds.map(
                      (chunkId) => ({
                        chunkId,

                        quote:
                          citationByChunkId.get(
                            chunkId,
                          )!,
                      }),
                    ),
                },
        },

        include: {
          citations: {
            orderBy: {
              createdAt: "asc",
            },

            include: {
              chunk: {
                select: {
                  pageNumber: true,
                },
              },
            },
          },
        },
      });

    await tx.conversation.update({
      where: {
        id: conversationId,
      },

      data: {
        updatedAt: new Date(),
      },
    });

    return message;
  });
}

export async function deleteConversationForTenant(
  tenant: TenantContext,
  conversationId: string,
): Promise<void> {
  const result =
    await prisma.conversation.deleteMany({
      where: {
        id: conversationId,
        ...tenantWhere(tenant),
      },
    });

  if (result.count === 0) {
    throw new ConversationNotFoundError();
  }
}