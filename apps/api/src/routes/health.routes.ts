import { Router } from "express";

import { prisma } from "@doclens/database";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

healthRouter.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ready",
      dependencies: {
        database: "ok",
      },
    });
  } catch {
    res.status(503).json({
      status: "not_ready",
      dependencies: {
        database: "unavailable",
      },
    });
  }
});