import { z } from "zod";

import {
  isoDateTimeSchema,
  paginationQuerySchema,
  uuidSchema,
} from "./common.js";

import {
  documentStatusSchema,
} from "./documents.js";

export const MAX_CHAT_MESSAGE_LENGTH =
  4000;

export const MAX_CONVERSATION_TITLE_LENGTH =
  120;

export const messageRoleSchema =
  z.enum([
    "USER",
    "ASSISTANT",
  ]);

export const createConversationRequestSchema =
  z
    .object({
      documentId:
        uuidSchema,

      title: z
        .string()
        .trim()
        .min(1)
        .max(
          MAX_CONVERSATION_TITLE_LENGTH,
        )
        .optional(),
    })
    .strict();

export const createUserMessageRequestSchema =
  z
    .object({
      content: z
        .string()
        .trim()
        .min(1)
        .max(
          MAX_CHAT_MESSAGE_LENGTH,
        ),

      clientRequestId:
        uuidSchema,
    })
    .strict();

export const citationSchema =
  z
    .object({
      id:
        uuidSchema,

      chunkId:
        uuidSchema,

      quote:
        z.string().min(1),

      pageNumber:
        z
          .number()
          .int()
          .positive(),
    })
    .strict();

export const conversationMessageSchema =
  z
    .object({
      id:
        uuidSchema,

      role:
        messageRoleSchema,

      content:
        z.string(),

      createdAt:
        isoDateTimeSchema,

      citations:
        z.array(
          citationSchema,
        ),
    })
    .strict();

export const conversationTurnSchema =
  z
    .object({
      userMessage:
        conversationMessageSchema,

      assistantMessage:
        conversationMessageSchema,
    })
    .strict();

export const conversationDocumentSchema =
  z
    .object({
      id:
        uuidSchema,

      name:
        z.string(),

      status:
        documentStatusSchema,

      activeVersionId:
        uuidSchema.nullable(),
    })
    .strict();

export const conversationSummarySchema =
  z
    .object({
      id:
        uuidSchema,

      title:
        z.string().nullable(),

      document:
        conversationDocumentSchema,

      messageCount:
        z
          .number()
          .int()
          .nonnegative(),

      createdAt:
        isoDateTimeSchema,

      updatedAt:
        isoDateTimeSchema,
    })
    .strict();

export const conversationDetailSchema =
  conversationSummarySchema
    .omit({
      messageCount:
        true,
    })
    .extend({
      messages:
        z.array(
          conversationMessageSchema,
        ),
    })
    .strict();

export const conversationListQuerySchema =
  paginationQuerySchema;

export const conversationListResponseSchema =
  z
    .object({
      data:
        z.array(
          conversationSummarySchema,
        ),

      pagination:
        z
          .object({
            page:
              z
                .number()
                .int()
                .positive(),

            limit:
              z
                .number()
                .int()
                .positive(),

            total:
              z
                .number()
                .int()
                .nonnegative(),

            totalPages:
              z
                .number()
                .int()
                .nonnegative(),
          })
          .strict(),
    })
    .strict();

export const createConversationResponseSchema =
  z
    .object({
      data:
        conversationSummarySchema,
    })
    .strict();

export const conversationResponseSchema =
  z
    .object({
      data:
        conversationDetailSchema,
    })
    .strict();

export const conversationMessageResponseSchema =
  z
    .object({
      data:
        conversationMessageSchema,
    })
    .strict();

export const conversationTurnResponseSchema =
  z
    .object({
      data:
        conversationTurnSchema,
    })
    .strict();

export type CreateConversationRequest =
  z.infer<
    typeof createConversationRequestSchema
  >;

export type CreateUserMessageRequest =
  z.infer<
    typeof createUserMessageRequestSchema
  >;

export type ConversationMessageDto =
  z.infer<
    typeof conversationMessageSchema
  >;

export type ConversationTurnDto =
  z.infer<
    typeof conversationTurnSchema
  >;

export type ConversationSummaryDto =
  z.infer<
    typeof conversationSummarySchema
  >;

export type ConversationDetailDto =
  z.infer<
    typeof conversationDetailSchema
  >;

export type ConversationListQuery =
  z.infer<
    typeof conversationListQuerySchema
  >;

export type CitationDto =
  z.infer<
    typeof citationSchema
  >;