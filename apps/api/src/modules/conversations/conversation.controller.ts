import type {
  Request,
  Response,
} from "express";

import {
  conversationListQuerySchema,
  createConversationRequestSchema,
  createUserMessageRequestSchema,
  uuidSchema,
} from "@doclens/contracts";

import {
  GroundedAnswerProviderError,
} from "../../infrastructure/gemini/grounded-answer.client.js";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  AppError,
} from "../../middleware/error-handler.js";

import {
  RetrievalUnavailableError,
} from "../retrieval/retrieval.errors.js";

import {
  ConversationDocumentChangedError,
  ConversationDocumentNotFoundError,
  ConversationIdempotencyConflictError,
  ConversationNotFoundError,
  InvalidAssistantCitationError,
} from "./conversation.errors.js";

import {
  conversationService,
  type ConversationService,
} from "./conversation.service.js";

function getTenant(
  res: Response,
): TenantContext {
  return res.locals[
    "tenant"
  ] as TenantContext;
}

function validationError(
  details: unknown,
): AppError {
  return new AppError(
    400,
    "VALIDATION_ERROR",
    "Request validation failed",
    details,
  );
}

function mapConversationError(
  error: unknown,
): never {
  if (
    error instanceof
      ConversationNotFoundError ||
    error instanceof
      ConversationDocumentNotFoundError
  ) {
    throw new AppError(
      404,
      "CONVERSATION_NOT_FOUND",
      "Conversation or document not found",
    );
  }

  if (
    error instanceof
    RetrievalUnavailableError
  ) {
    throw new AppError(
      409,
      "DOCUMENT_NOT_READY",
      error.message,
    );
  }

  if (
    error instanceof
    ConversationDocumentChangedError
  ) {
    throw new AppError(
      409,
      "DOCUMENT_CHANGED",
      "The document changed while the answer was being generated. Please retry.",
    );
  }

  if (
    error instanceof
    InvalidAssistantCitationError
  ) {
    throw new AppError(
      409,
      "INVALID_CITATION",
      error.message,
    );
  }

  if (
    error instanceof
    ConversationIdempotencyConflictError
  ) {
    throw new AppError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "This request ID has already been used for a different chat message.",
    );
  }

  if (
    error instanceof
    GroundedAnswerProviderError
  ) {
    throw new AppError(
      503,
      "AI_PROVIDER_UNAVAILABLE",
      "The AI answer service is temporarily unavailable. Please retry shortly.",
    );
  }

  throw error;
}

export class ConversationController {
  public constructor(
    private readonly service:
      ConversationService =
        conversationService,
  ) {}

  public createConversation = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      createConversationRequestSchema.safeParse(
        req.body,
      );

    if (
      !parsed.success
    ) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    try {
      const conversation =
        await this.service
          .createConversation(
            getTenant(
              res,
            ),
            parsed.data,
          );

      res.status(
        201,
      ).json({
        data:
          conversation,
      });
    } catch (
      error
    ) {
      mapConversationError(
        error,
      );
    }
  };

  public listConversations = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      conversationListQuerySchema.safeParse(
        req.query,
      );

    if (
      !parsed.success
    ) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    const result =
      await this.service
        .listConversations(
          getTenant(
            res,
          ),
          parsed.data,
        );

    res.status(
      200,
    ).json(
      result,
    );
  };

  public getConversation = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const conversationId =
      uuidSchema.safeParse(
        req.params[
          "conversationId"
        ],
      );

    if (
      !conversationId.success
    ) {
      throw validationError(
        conversationId.error.flatten(),
      );
    }

    try {
      const conversation =
        await this.service
          .getConversation(
            getTenant(
              res,
            ),
            conversationId.data,
          );

      res.status(
        200,
      ).json({
        data:
          conversation,
      });
    } catch (
      error
    ) {
      mapConversationError(
        error,
      );
    }
  };

  public appendUserMessage = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const conversationId =
      uuidSchema.safeParse(
        req.params[
          "conversationId"
        ],
      );

    const body =
      createUserMessageRequestSchema.safeParse(
        req.body,
      );

    if (
      !conversationId.success ||
      !body.success
    ) {
      throw validationError({
        conversationId:
          conversationId.success
            ? undefined
            : conversationId.error.flatten(),

        body:
          body.success
            ? undefined
            : body.error.flatten(),
      });
    }

    try {
      const turn =
        await this.service
          .appendUserMessageAndAnswer(
            getTenant(
              res,
            ),
            conversationId.data,
            body.data.content,
            body.data.clientRequestId,
          );

      res.status(
        201,
      ).json({
        data:
          turn,
      });
    } catch (
      error
    ) {
      mapConversationError(
        error,
      );
    }
  };

  public deleteConversation = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const conversationId =
      uuidSchema.safeParse(
        req.params[
          "conversationId"
        ],
      );

    if (
      !conversationId.success
    ) {
      throw validationError(
        conversationId.error.flatten(),
      );
    }

    try {
      await this.service
        .deleteConversation(
          getTenant(
            res,
          ),
          conversationId.data,
        );

      res.status(
        204,
      ).send();
    } catch (
      error
    ) {
      mapConversationError(
        error,
      );
    }
  };
}

export const conversationController =
  new ConversationController();