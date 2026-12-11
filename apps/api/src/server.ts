import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { createApp } from "./app.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      environment: env.NODE_ENV,
    },
    "DocLens API started",
  );
});

function shutdown(signal: string): void {
  logger.info(
    {
      signal,
    },
    "Shutting down DocLens API",
  );

  server.close((error) => {
    if (error) {
      logger.error(
        {
          err: error,
        },
        "Failed to close HTTP server cleanly",
      );

      process.exitCode = 1;
      return;
    }

    logger.info("DocLens API stopped");

    process.exitCode = 0;
  });
}

process.on("SIGTERM", () => {
  shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  shutdown("SIGINT");
});