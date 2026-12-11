import express from "express";
import request from "supertest";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  errorHandler,
} from "../src/middleware/error-handler.js";
import {
  requestIdMiddleware,
} from "../src/middleware/request-id.js";
import {
  ConversationController,
} from "../src/modules/conversations/conversation.controller.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

function createTestApp() {
  const service = {
    createConversation: vi.fn(),
    listConversations: vi.fn(),
    getConversation: vi.fn(),
    appendUserMessage: vi.fn(),
    appendAssistantMessage: vi.fn(),
    deleteConversation: vi.fn(),
  };

  const controller =
    new ConversationController(
      service as never,
    );

  const app = express();

  app.use(express.json());
  app.use(requestIdMiddleware);

  app.use((_req, res, next) => {
    res.locals["tenant"] = tenant;
    next();
  });

  app.post(
    "/conversations",
    controller.createConversation,
  );

  app.post(
    "/conversations/:conversationId/messages",
    controller.appendUserMessage,
  );

  app.get(
    "/conversations/:conversationId",
    controller.getConversation,
  );

  app.use(errorHandler);

  return {
    app,
    service,
  };
}

describe("conversation routes", () => {
  it(
    "rejects an invalid document ID when creating a conversation",
    async () => {
      const { app, service } =
        createTestApp();

      const response =
        await request(app)
          .post("/conversations")
          .send({
            documentId: "not-a-uuid",
          });

      expect(response.status).toBe(400);

      expect(response.body).toMatchObject({
        error: {
          code: "VALIDATION_ERROR",
        },
      });

      expect(
        service.createConversation,
      ).not.toHaveBeenCalled();
    },
  );

  it(
    "rejects an empty user message",
    async () => {
      const { app, service } =
        createTestApp();

      const response =
        await request(app)
          .post(
            "/conversations/33333333-3333-4333-8333-333333333333/messages",
          )
          .send({
            content: "   ",
          });

      expect(response.status).toBe(400);

      expect(
        service.appendUserMessage,
      ).not.toHaveBeenCalled();
    },
  );

  it(
    "rejects a malformed conversation ID",
    async () => {
      const { app, service } =
        createTestApp();

      const response =
        await request(app).get(
          "/conversations/not-a-uuid",
        );

      expect(response.status).toBe(400);

      expect(
        service.getConversation,
      ).not.toHaveBeenCalled();
    },
  );
});