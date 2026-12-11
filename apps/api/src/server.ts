import {
  prisma,
} from "@doclens/database";

import {
  env,
} from "./config/env.js";

import {
  logger,
} from "./lib/logger.js";

import {
  createApp,
} from "./app.js";

const app =
  createApp();

const server =
  app.listen(
    env.PORT,
    () => {
      logger.info(
        {
          port:
            env.PORT,

          environment:
            env.NODE_ENV,
        },
        "DocLens API started",
      );
    },
  );

let shutdownStarted =
  false;

async function disconnectDatabase(): Promise<void> {
  try {
    await prisma.$disconnect();

    logger.info(
      "Database connection closed",
    );
  } catch (
    error
  ) {
    logger.error(
      {
        err:
          error,
      },
      "Failed to close database connection cleanly",
    );

    process.exitCode =
      1;
  }
}

function shutdown(
  signal: string,
): void {
  if (
    shutdownStarted
  ) {
    return;
  }

  shutdownStarted =
    true;

  logger.info(
    {
      signal,
    },
    "Shutting down DocLens API",
  );

  server.close(
    async (
      error,
    ) => {
      if (
        error
      ) {
        logger.error(
          {
            err:
              error,
          },
          "Failed to close HTTP server cleanly",
        );

        process.exitCode =
          1;
      }

      await disconnectDatabase();

      if (
        error
      ) {
        return;
      }

      logger.info(
        "DocLens API stopped",
      );

      process.exitCode =
        process.exitCode ??
        0;
    },
  );
}

process.on(
  "SIGTERM",
  () => {
    shutdown(
      "SIGTERM",
    );
  },
);

process.on(
  "SIGINT",
  () => {
    shutdown(
      "SIGINT",
    );
  },
);