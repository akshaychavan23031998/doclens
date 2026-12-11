import { Router } from "express";

import { authMiddleware } from "../auth/auth.middleware.js";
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
  conversationController
    .appendUserMessage,
);

conversationRouter.delete(
  "/:conversationId",
  conversationController
    .deleteConversation,
);