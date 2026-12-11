import express from "express";
import request from "supertest";
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  errorHandler,
} from "../src/middleware/error-handler.js";
import {
  createRequestRateLimiter,
} from "../src/middleware/rate-limit.js";
import {
  requestIdMiddleware,
} from "../src/middleware/request-id.js";

describe(
  "backend security middleware",
  () => {
    it(
      "returns 400 for malformed JSON instead of leaking a 500",
      async () => {
        const app = express();

        app.use(
          requestIdMiddleware,
        );

        app.use(
          express.json({
            limit: "1kb",
          }),
        );

        app.post(
          "/test",
          (_req, res) => {
            res.status(200).json({
              ok: true,
            });
          },
        );

        app.use(errorHandler);

        const response =
          await request(app)
            .post("/test")
            .set(
              "content-type",
              "application/json",
            )
            .send('{"broken":');

        expect(response.status).toBe(
          400,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code: "INVALID_JSON",
          },
        });

        expect(
          response.body.error
            .requestId,
        ).toBeDefined();
      },
    );

    it(
      "returns 413 for oversized request bodies",
      async () => {
        const app = express();

        app.use(
          requestIdMiddleware,
        );

        app.use(
          express.json({
            limit: "100b",
          }),
        );

        app.post(
          "/test",
          (_req, res) => {
            res.status(200).json({
              ok: true,
            });
          },
        );

        app.use(errorHandler);

        const response =
          await request(app)
            .post("/test")
            .send({
              payload:
                "x".repeat(1000),
            });

        expect(response.status).toBe(
          413,
        );

        expect(
          response.body,
        ).toMatchObject({
          error: {
            code:
              "PAYLOAD_TOO_LARGE",
          },
        });
      },
    );

    it(
      "returns 429 after the configured request limit is exceeded",
      async () => {
        const app = express();

        app.use(
          requestIdMiddleware,
        );

        app.use(
          createRequestRateLimiter({
            windowMs: 60_000,
            limit: 2,
            code:
              "TEST_RATE_LIMIT",
            message:
              "Test request limit exceeded",
          }),
        );

        app.get(
          "/limited",
          (_req, res) => {
            res.status(200).json({
              ok: true,
            });
          },
        );

        app.use(errorHandler);

        const first =
          await request(app)
            .get("/limited");

        const second =
          await request(app)
            .get("/limited");

        const third =
          await request(app)
            .get("/limited");

        expect(first.status).toBe(
          200,
        );

        expect(second.status).toBe(
          200,
        );

        expect(third.status).toBe(
          429,
        );

        expect(
          third.body,
        ).toMatchObject({
          error: {
            code:
              "TEST_RATE_LIMIT",
          },
        });
      },
    );
  },
);