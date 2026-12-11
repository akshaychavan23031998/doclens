import { Router } from "express";

import {
  mutationRateLimiter,
} from "../../middleware/rate-limit.js";
import {
  authMiddleware,
} from "../auth/auth.middleware.js";
import {
  conversationController,
} from "./conversation.controller.js";

export const conversationRouter =
  Router();

conversationRouter.use(
  authMiddleware,
);

conversationRouter.post(
  "/",
  mutationRateLimiter,
  conversationController
    .createConversation,
);

conversationRouter.get(
  "/",
  conversationController
    .listConversations,
);

conversationRouter.get(
  "/:conversationId",
  conversationController
    .getConversation,
);

conversationRouter.post(
  "/:conversationId/messages",
  mutationRateLimiter,
  conversationController
    .appendUserMessage,
);

conversationRouter.delete(
  "/:conversationId",
  mutationRateLimiter,
  conversationController
    .deleteConversation,
);