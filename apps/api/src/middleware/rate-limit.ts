import type {
  NextFunction,
  Request,
  Response,
} from "express";
import {
  rateLimit,
} from "express-rate-limit";

import { env } from "../config/env.js";
import { AppError } from "./error-handler.js";

interface RequestRateLimitOptions {
  windowMs: number;
  limit: number;
  code: string;
  message: string;
}

export function createRequestRateLimiter(
  options: RequestRateLimitOptions,
) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    handler: (
      _req: Request,
      _res: Response,
      next: NextFunction,
    ) => {
      next(
        new AppError(
          429,
          options.code,
          options.message,
        ),
      );
    },
  });
}

export const apiRateLimiter =
  createRequestRateLimiter({
    windowMs:
      env.API_RATE_LIMIT_WINDOW_MS,

    limit:
      env.API_RATE_LIMIT_MAX,

    code: "RATE_LIMIT_EXCEEDED",

    message:
      "Too many requests. Please try again later.",
  });

export const mutationRateLimiter =
  createRequestRateLimiter({
    windowMs:
      env.API_RATE_LIMIT_WINDOW_MS,

    limit:
      env.MUTATION_RATE_LIMIT_MAX,

    code: "MUTATION_RATE_LIMIT_EXCEEDED",

    message:
      "Too many state-changing requests. Please try again later.",
  });