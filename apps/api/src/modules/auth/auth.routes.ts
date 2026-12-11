import { Router } from "express";

import type { AuthenticatedUser } from "./auth.types.js";
import { authMiddleware } from "./auth.middleware.js";

export const authRouter = Router();

authRouter.get(
  "/api/v1/auth/me",
  authMiddleware,
  (_req, res) => {
    const user =
      res.locals["authUser"] as AuthenticatedUser;

    res.status(200).json({
      data: {
        id: user.id,
        email: user.email,
      },
    });
  },
);