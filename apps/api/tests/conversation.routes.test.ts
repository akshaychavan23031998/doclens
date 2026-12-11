import express from "express";

import request from "supertest";

import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  GroundedAnswerProviderError,
} from "../src/infrastructure/gemini/grounded-answer.client.js";

import {
  errorHandler,
} from "../src/middleware/error-handler.js";

import {
  requestIdMiddleware,
} from "../src/middleware/request-id.js";

import {
  ConversationController,
} from "../src/modules/conversations/conversation.controller.js";

import {
  ConversationIdempotencyConflictError,
} from "../src/modules/conversations/conversation.errors.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const conversationId =
  "33333333-3333-4333-8333-333333333333";

const clientRequestId =
  "66666666-6666-4666-8666-666666666666";

function createTestApp() {
  const service = {
    createConversation:
      vi.fn(),

    listConversations:
      vi.fn(),

    getConversation:
      vi.fn(),

    appendUserMessage:
      vi.fn(),

    appendUserMessageAndAnswer:
      vi.fn(),

    appendAssistantMessage:
      vi.fn(),

    deleteConversation:
      vi.fn(),
  };

  const controller =
    new ConversationController(
      service as never,
    );

  const app =
    express();

  app.use(
    express.json(),
  );

  app.use(
    requestIdMiddleware,
  );

  app.use(
    (
      _req,
      res,
      next,
    ) => {
      res.locals[
        "tenant"
      ] =
        tenant;

      next();
    },
  );

  app.post(
    "/conversations",
    controller
      .createConversation,
  );

  app.post(
    "/conversations/:conversationId/messages",
    controller
      .appendUserMessage,
  );

  app.get(
    "/conversations/:conversationId",
    controller
      .getConversation,
  );

  app.use(
    errorHandler,
  );

  return {
    app,
    service,
  };
}

describe(
  "conversation routes",
  () => {
    it(
      "rejects an invalid document ID when creating a conversation",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        const response =
          await request(
            app,
          )
            .post(
              "/conversations",
            )
            .send({
              documentId:
                "not-a-uuid",
            });

        expect(
          response.status,
        ).toBe(
          400,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code:
              "VALIDATION_ERROR",
          },
        });

        expect(
          service
            .createConversation,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "rejects an empty user message",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        const response =
          await request(
            app,
          )
            .post(
              `/conversations/${conversationId}/messages`,
            )
            .send({
              content:
                "   ",

              clientRequestId,
            });

        expect(
          response.status,
        ).toBe(
          400,
        );

        expect(
          service
            .appendUserMessageAndAnswer,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "rejects a missing client request ID",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        const response =
          await request(
            app,
          )
            .post(
              `/conversations/${conversationId}/messages`,
            )
            .send({
              content:
                "What is revenue?",
            });

        expect(
          response.status,
        ).toBe(
          400,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code:
              "VALIDATION_ERROR",
          },
        });

        expect(
          service
            .appendUserMessageAndAnswer,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "returns a grounded user and assistant turn",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        service
          .appendUserMessageAndAnswer
          .mockResolvedValue({
            userMessage: {
              id:
                "44444444-4444-4444-8444-444444444444",

              role:
                "USER",

              content:
                "What is revenue?",

              createdAt:
                new Date().toISOString(),

              citations:
                [],
            },

            assistantMessage: {
              id:
                "55555555-5555-4555-8555-555555555555",

              role:
                "ASSISTANT",

              content:
                "Revenue was 120 million.",

              createdAt:
                new Date().toISOString(),

              citations:
                [],
            },
          });

        const response =
          await request(
            app,
          )
            .post(
              `/conversations/${conversationId}/messages`,
            )
            .send({
              content:
                "What is revenue?",

              clientRequestId,
            });

        expect(
          response.status,
        ).toBe(
          201,
        );

        expect(
          service
            .appendUserMessageAndAnswer,
        ).toHaveBeenCalledWith(
          tenant,
          conversationId,
          "What is revenue?",
          clientRequestId,
        );

        expect(
          response.body.data
            .assistantMessage.role,
        ).toBe(
          "ASSISTANT",
        );
      },
    );

    it(
      "returns a safe 503 when grounded generation is unavailable",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        service
          .appendUserMessageAndAnswer
          .mockRejectedValue(
            new GroundedAnswerProviderError(
              "Gemini grounded answer request failed",
              {
                kind:
                  "REQUEST_FAILED",

                providerStatus:
                  503,

                retryable:
                  true,

                attempts:
                  3,
              },
            ),
          );

        const response =
          await request(
            app,
          )
            .post(
              `/conversations/${conversationId}/messages`,
            )
            .send({
              content:
                "What is revenue?",

              clientRequestId,
            });

        expect(
          response.status,
        ).toBe(
          503,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code:
              "AI_PROVIDER_UNAVAILABLE",

            message:
              "The AI answer service is temporarily unavailable. Please retry shortly.",
          },
        });

        expect(
          response.body.error,
        ).not.toHaveProperty(
          "providerStatus",
        );

        expect(
          response.body.error,
        ).not.toHaveProperty(
          "details",
        );
      },
    );

    it(
      "returns 409 when a request ID is reused for different content",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        service
          .appendUserMessageAndAnswer
          .mockRejectedValue(
            new ConversationIdempotencyConflictError(),
          );

        const response =
          await request(
            app,
          )
            .post(
              `/conversations/${conversationId}/messages`,
            )
            .send({
              content:
                "Different question",

              clientRequestId,
            });

        expect(
          response.status,
        ).toBe(
          409,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code:
              "IDEMPOTENCY_CONFLICT",
          },
        });
      },
    );

    it(
      "rejects a malformed conversation ID",
      async () => {
        const {
          app,
          service,
        } =
          createTestApp();

        const response =
          await request(
            app,
          ).get(
            "/conversations/not-a-uuid",
          );

        expect(
          response.status,
        ).toBe(
          400,
        );

        expect(
          service
            .getConversation,
        ).not.toHaveBeenCalled();
      },
    );
  },
);