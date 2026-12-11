import cors from "cors";
import express from "express";
import type {
  RequestHandler,
} from "express";
import helmetModule from "helmet";
import {
  pinoHttp,
} from "pino-http";

import {
  env,
} from "./config/env.js";

import {
  logger,
} from "./lib/logger.js";

import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error-handler.js";

import {
  apiRateLimiter,
} from "./middleware/rate-limit.js";

import {
  requestIdMiddleware,
} from "./middleware/request-id.js";

import {
  authRouter,
} from "./modules/auth/auth.routes.js";

import {
  conversationRouter,
} from "./modules/conversations/conversation.routes.js";

import {
  documentRouter,
} from "./modules/documents/document.routes.js";

import {
  openApiSpec,
} from "./openapi/spec.js";

import {
  healthRouter,
} from "./routes/health.routes.js";

type HelmetFactory =
  () => RequestHandler;

const helmetCandidate =
  helmetModule as unknown as
    | HelmetFactory
    | {
        default:
          HelmetFactory;
      };

const createHelmetMiddleware =
  typeof helmetCandidate ===
  "function"
    ? helmetCandidate
    : helmetCandidate.default;

const swaggerUiHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1"
  />
  <title>DocLens API Docs</title>

  <link
    rel="stylesheet"
    href="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui.css"
  />
</head>

<body>
  <div id="swagger-ui"></div>

  <script
    src="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js"
  ></script>

  <script
    src="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-standalone-preset.js"
  ></script>

  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/openapi.json",
        dom_id: "#swagger-ui",
        deepLinking: true,

        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],

        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>`;

export function createApp() {
  const app =
    express();

  app.disable(
    "x-powered-by",
  );

  if (
    env.TRUST_PROXY_HOPS >
    0
  ) {
    app.set(
      "trust proxy",
      env.TRUST_PROXY_HOPS,
    );
  }

  app.use(
    createHelmetMiddleware(),
  );

  app.use(
    cors({
      origin:
        env.CORS_ORIGIN,

      credentials:
        true,
    }),
  );

  /*
   * Request IDs and request logging intentionally
   * run before body parsing.
   *
   * This ensures malformed JSON and oversized
   * payload errors still receive a request ID
   * and are logged consistently.
   */
  app.use(
    requestIdMiddleware,
  );

  app.use(
    pinoHttp({
      logger,

      genReqId: (
        _req,
        res,
      ) =>
        (
          res.locals[
            "requestId"
          ] as
            | string
            | undefined
        ) ??
        "unknown",
    }),
  );

  app.use(
    express.json({
      limit:
        "1mb",
    }),
  );

  app.use(
    express.urlencoded({
      extended:
        false,

      limit:
        "1mb",
    }),
  );

  /*
   * Health checks remain outside the API
   * rate limiter so infrastructure probes
   * do not consume user API capacity.
   */
  app.use(
    healthRouter,
  );

  /*
   * Rate-limit application API traffic.
   */
  app.use(
    "/api/v1",
    apiRateLimiter,
  );

  app.use(
    authRouter,
  );

  app.use(
    "/api/v1/documents",
    documentRouter,
  );

  app.use(
    "/api/v1/conversations",
    conversationRouter,
  );

  app.get(
    "/openapi.json",
    (
      _req,
      res,
    ) => {
      res.json(
        openApiSpec,
      );
    },
  );

  /*
   * Vercel ignores express.static() for Express deployments.
   *
   * swagger-ui-express normally serves its CSS/JS assets
   * through Express static middleware, so production requests
   * for those assets fall through and return HTML instead.
   *
   * Serve a small Swagger HTML shell instead and load the exact
   * swagger-ui-dist version locked by this project from unpkg.
   */
  app.get(
    [
      "/docs",
      "/docs/",
    ],
    (
      _req,
      res,
    ) => {
      res.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' https://unpkg.com",
          "style-src 'self' 'unsafe-inline' https://unpkg.com",
          "img-src 'self' data: https:",
          "font-src 'self' data: https:",
          "connect-src 'self'",
        ].join(
          "; ",
        ),
      );

      res
        .status(
          200,
        )
        .type(
          "html",
        )
        .send(
          swaggerUiHtml,
        );
    },
  );

  app.use(
    notFoundHandler,
  );

  app.use(
    errorHandler,
  );

  return app;
}

const app =
  createApp();

export default app;