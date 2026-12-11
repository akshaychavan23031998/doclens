import type {
  NextFunction,
  Request,
  Response,
} from "express";

import { AppError } from "../../middleware/error-handler.js";
import { createTenantContext } from "../../lib/tenant-context.js";
import { AuthenticationError } from "./auth.errors.js";
import {
  authService,
  type AuthService,
} from "./auth.service.js";

function extractBearerToken(
  authorizationHeader: string | undefined,
): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const [scheme, token, ...rest] =
    authorizationHeader.trim().split(/\s+/);

  if (
    scheme?.toLowerCase() !== "bearer" ||
    !token ||
    rest.length > 0
  ) {
    return null;
  }

  return token;
}

export function createAuthMiddleware(
  service: AuthService,
) {
  return async function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const accessToken = extractBearerToken(
      req.header("authorization"),
    );

    if (!accessToken) {
      next(
        new AppError(
          401,
          "UNAUTHORIZED",
          "A valid Bearer access token is required",
        ),
      );

      return;
    }

    try {
      const user =
        await service.authenticate(accessToken);

      res.locals["authUser"] = user;
      res.locals["tenant"] = createTenantContext(user);

      next();
    } catch (error) {
      if (error instanceof AuthenticationError) {
        next(
          new AppError(
            401,
            "UNAUTHORIZED",
            "Invalid or expired access token",
          ),
        );

        return;
      }

      next(error);
    }
  };
}

export const authMiddleware =
  createAuthMiddleware(authService);