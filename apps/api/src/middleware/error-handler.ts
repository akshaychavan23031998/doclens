import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  Response,
} from "express";

import { logger } from "../lib/logger.js";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  public constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);

    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

function isBodyParserError(
  error: unknown,
): error is BodyParserError {
  return error instanceof Error;
}

function mapBodyParserError(
  error: unknown,
): AppError | null {
  if (!isBodyParserError(error)) {
    return null;
  }

  if (
    error.type === "entity.too.large" ||
    error.status === 413
  ) {
    return new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      "Request payload is too large",
    );
  }

  if (
    error.type === "entity.parse.failed" ||
    (
      error instanceof SyntaxError &&
      error.status === 400
    )
  ) {
    return new AppError(
      400,
      "INVALID_JSON",
      "Request body contains invalid JSON",
    );
  }

  return null;
}

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(
    new AppError(
      404,
      "NOT_FOUND",
      `Route ${req.method} ${req.originalUrl} was not found`,
    ),
  );
}

export const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  _next,
): void => {
  const requestId =
    res.locals["requestId"] as
      | string
      | undefined;

  const normalizedError =
    error instanceof AppError
      ? error
      : mapBodyParserError(error);

  if (normalizedError) {
    logger.warn(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode:
          normalizedError.statusCode,
        errorCode:
          normalizedError.code,
      },
      normalizedError.message,
    );

    res
      .status(normalizedError.statusCode)
      .json({
        error: {
          code: normalizedError.code,
          message:
            normalizedError.message,
          requestId,

          ...(normalizedError.details ===
          undefined
            ? {}
            : {
                details:
                  normalizedError.details,
              }),
        },
      });

    return;
  }

  logger.error(
    {
      err: error,
      requestId,
      method: req.method,
      path: req.originalUrl,
    },
    "Unhandled request error",
  );

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        "An unexpected error occurred",
      requestId,
    },
  });
};