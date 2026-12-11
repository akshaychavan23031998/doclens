import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";

import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error-handler.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { conversationRouter } from "./modules/conversations/conversation.routes.js";
import { documentRouter } from "./modules/documents/document.routes.js";
import { openApiSpec } from "./openapi/spec.js";
import { healthRouter } from "./routes/health.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");

  app.use(helmet());

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );

  app.use(
    express.json({
      limit: "1mb",
    }),
  );

  app.use(
    express.urlencoded({
      extended: false,
      limit: "1mb",
    }),
  );

  app.use(requestIdMiddleware);

  app.use(
    pinoHttp({
      logger,

      genReqId: (_req, res) =>
        (res.locals["requestId"] as
          | string
          | undefined) ?? "unknown",
    }),
  );

  app.use(healthRouter);

  app.use(authRouter);

  app.use(
    "/api/v1/documents",
    documentRouter,
  );

  app.use(
    "/api/v1/conversations",
    conversationRouter,
  );

  app.get("/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });

  app.use(
    "/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      explorer: false,
    }),
  );

  app.use(notFoundHandler);

  app.use(errorHandler);

  return app;
}