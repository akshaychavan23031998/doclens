import pino from "pino";

import { env } from "../config/env.js";

export const logger = pino({
  level: env.LOG_LEVEL,

  base: {
    service: "doclens-api",
    environment: env.NODE_ENV,
  },

  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers.apikey",
      "req.headers.x-api-key",

      "req.body.password",
      "req.body.token",
      "req.body.accessToken",
      "req.body.refreshToken",
      "req.body.apiKey",
      "req.body.secret",
      "req.body.secretKey",

      "authorization",
      "cookie",
      "password",
      "token",
      "accessToken",
      "refreshToken",
      "apiKey",
      "secret",
      "secretKey",
    ],

    censor: "[REDACTED]",
  },
});