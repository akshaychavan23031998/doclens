import type {
  ConversationDetailDto,
  ConversationListQuery,
  ConversationMessageDto,
  ConversationSummaryDto,
  ConversationTurnDto,
  CreateConversationRequest,
} from "@doclens/contracts";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  groundedChatService,
} from "./grounded-chat.service.js";

import * as repository from "./conversation.repository.js";

import type {
  AppendAssistantMessageInput,
} from "./conversation.types.js";

function createFallbackTitle(
  content: string,
): string {
  const normalized =
    content
      .trim()
      .replace(
        /\s+/g,
        " ",
      );

  if (
    normalized.length <=
    80
  ) {
    return normalized;
  }

  return `${normalized.slice(
    0,
    77,
  )}...`;
}

function toMessageDto(
  message: {
    id:
      string;

    role:
      | "USER"
      | "ASSISTANT";

    content:
      string;

    createdAt:
      Date;

    citations: Array<{
      id:
        string;

      chunkId:
        string;

      quote:
        string;

      chunk: {
        pageNumber:
          number;
      };
    }>;
  },
): ConversationMessageDto {
  return {
    id:
      message.id,

    role:
      message.role,

    content:
      message.content,

    createdAt:
      message.createdAt.toISOString(),

    citations:
      message.citations.map(
        (
          citation,
        ) => ({
          id:
            citation.id,

          chunkId:
            citation.chunkId,

          quote:
            citation.quote,

          pageNumber:
            citation.chunk.pageNumber,
        }),
      ),
  };
}

function toConversationSummaryDto(
  conversation: {
    id:
      string;

    title:
      string | null;

    createdAt:
      Date;

    updatedAt:
      Date;

    document: {
      id:
        string;

      name:
        string;

      status:
        | "PENDING_UPLOAD"
        | "UPLOADED"
        | "PROCESSING"
        | "READY"
        | "FAILED"
        | "DELETING"
        | "DELETED";

      activeVersionId:
        string | null;
    };

    _count: {
      messages:
        number;
    };
  },
): ConversationSummaryDto {
  return {
    id:
      conversation.id,

    title:
      conversation.title,

    document: {
      id:
        conversation.document.id,

      name:
        conversation.document.name,

      status:
        conversation.document.status,

      activeVersionId:
        conversation.document
          .activeVersionId,
    },

    messageCount:
      conversation._count.messages,

    createdAt:
      conversation.createdAt.toISOString(),

    updatedAt:
      conversation.updatedAt.toISOString(),
  };
}

function toConversationDetailDto(
  conversation: {
    id:
      string;

    title:
      string | null;

    createdAt:
      Date;

    updatedAt:
      Date;

    document: {
      id:
        string;

      name:
        string;

      status:
        | "PENDING_UPLOAD"
        | "UPLOADED"
        | "PROCESSING"
        | "READY"
        | "FAILED"
        | "DELETING"
        | "DELETED";

      activeVersionId:
        string | null;
    };

    messages: Array<{
      id:
        string;

      role:
        | "USER"
        | "ASSISTANT";

      content:
        string;

      createdAt:
        Date;

      citations: Array<{
        id:
          string;

        chunkId:
          string;

        quote:
          string;

        chunk: {
          pageNumber:
            number;
        };
      }>;
    }>;
  },
): ConversationDetailDto {
  return {
    id:
      conversation.id,

    title:
      conversation.title,

    document: {
      id:
        conversation.document.id,

      name:
        conversation.document.name,

      status:
        conversation.document.status,

      activeVersionId:
        conversation.document
          .activeVersionId,
    },

    createdAt:
      conversation.createdAt.toISOString(),

    updatedAt:
      conversation.updatedAt.toISOString(),

    messages:
      conversation.messages.map(
        toMessageDto,
      ),
  };
}

export interface ConversationServiceDependencies {
  repository:
    typeof repository;

  answerQuestion(
    tenant: TenantContext,
    conversationId: string,
    question: string,
    replyToMessageId: string,
  ): Promise<
    Awaited<
      ReturnType<
        typeof repository.appendAssistantMessage
      >
    >
  >;
}

const defaultDependencies:
  ConversationServiceDependencies = {
    repository,

    answerQuestion:
      (
        tenant,
        conversationId,
        question,
        replyToMessageId,
      ) =>
        groundedChatService
          .answerQuestion(
            tenant,
            conversationId,
            question,
            replyToMessageId,
          ),
  };

export class ConversationService {
  public constructor(
    private readonly dependencies:
      ConversationServiceDependencies =
        defaultDependencies,
  ) {}

  public async createConversation(
    tenant: TenantContext,
    input: CreateConversationRequest,
  ): Promise<ConversationSummaryDto> {
    const conversation =
      await this.dependencies.repository
        .createConversationForTenant(
          tenant,
          input.documentId,
          input.title,
        );

    return toConversationSummaryDto(
      conversation,
    );
  }

  public async listConversations(
    tenant: TenantContext,
    query: ConversationListQuery,
  ) {
    const result =
      await this.dependencies.repository
        .listConversationsForTenant(
          tenant,
          query.page,
          query.limit,
        );

    return {
      data:
        result.conversations.map(
          toConversationSummaryDto,
        ),

      pagination: {
        page:
          query.page,

        limit:
          query.limit,

        total:
          result.total,

        totalPages:
          result.total ===
          0
            ? 0
            : Math.ceil(
                result.total /
                  query.limit,
              ),
      },
    };
  }

  public async getConversation(
    tenant: TenantContext,
    conversationId: string,
  ): Promise<ConversationDetailDto> {
    const conversation =
      await this.dependencies.repository
        .getConversationForTenant(
          tenant,
          conversationId,
        );

    return toConversationDetailDto(
      conversation,
    );
  }

  public async appendUserMessage(
    tenant: TenantContext,
    conversationId: string,
    content: string,
  ): Promise<ConversationMessageDto> {
    const message =
      await this.dependencies.repository
        .appendUserMessage(
          tenant,
          conversationId,
          content,
          createFallbackTitle(
            content,
          ),
        );

    return toMessageDto(
      message,
    );
  }

  public async appendUserMessageAndAnswer(
    tenant: TenantContext,
    conversationId: string,
    content: string,
    clientRequestId: string,
  ): Promise<ConversationTurnDto> {
    const requestState =
      await this.dependencies.repository
        .getOrCreateUserMessageForRequest(
          tenant,
          conversationId,
          content,
          createFallbackTitle(
            content,
          ),
          clientRequestId,
        );

    /*
     * The same request may be replayed because:
     *
     * - the provider previously failed;
     * - the browser lost the HTTP response;
     * - the user retried manually.
     *
     * If the assistant reply already exists,
     * return the exact persisted turn and perform
     * no retrieval or generation work.
     */
    if (
      requestState.assistantMessage
    ) {
      return {
        userMessage:
          toMessageDto(
            requestState.userMessage,
          ),

        assistantMessage:
          toMessageDto(
            requestState.assistantMessage,
          ),
      };
    }

    const assistantMessage =
      await this.dependencies
        .answerQuestion(
          tenant,
          conversationId,
          content,
          requestState
            .userMessage
            .id,
        );

    return {
      userMessage:
        toMessageDto(
          requestState.userMessage,
        ),

      assistantMessage:
        toMessageDto(
          assistantMessage,
        ),
    };
  }

  public async appendAssistantMessage(
    tenant: TenantContext,
    conversationId: string,
    input: AppendAssistantMessageInput,
  ): Promise<ConversationMessageDto> {
    const message =
      await this.dependencies.repository
        .appendAssistantMessage(
          tenant,
          conversationId,
          input,
        );

    return toMessageDto(
      message,
    );
  }

  public async deleteConversation(
    tenant: TenantContext,
    conversationId: string,
  ): Promise<void> {
    await this.dependencies.repository
      .deleteConversationForTenant(
        tenant,
        conversationId,
      );
  }
}

export const conversationService =
  new ConversationService();