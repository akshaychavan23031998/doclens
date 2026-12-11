import {
  config,
} from "dotenv";

import {
  resolve,
} from "node:path";

import {
  z,
} from "zod";

config({
  path: resolve(
    process.cwd(),
    "../../.env",
  ),
});

const envSchema = z
  .object({
    NODE_ENV: z
      .enum([
        "development",
        "test",
        "production",
      ])
      .default(
        "development",
      ),

    PORT: z.coerce
      .number()
      .int()
      .positive()
      .max(
        65535,
      )
      .default(
        4000,
      ),

    DATABASE_URL:
      z.string().min(
        1,
      ),

    LOG_LEVEL: z
      .enum([
        "fatal",
        "error",
        "warn",
        "info",
        "debug",
        "trace",
        "silent",
      ])
      .default(
        "info",
      ),

    CORS_ORIGIN: z
      .string()
      .url()
      .default(
        "http://localhost:3000",
      ),

    TRUST_PROXY_HOPS:
      z.coerce
        .number()
        .int()
        .min(
          0,
        )
        .max(
          5,
        )
        .default(
          0,
        ),

    API_RATE_LIMIT_WINDOW_MS:
      z.coerce
        .number()
        .int()
        .positive()
        .default(
          15 *
            60 *
            1000,
        ),

    API_RATE_LIMIT_MAX:
      z.coerce
        .number()
        .int()
        .positive()
        .default(
          300,
        ),

    MUTATION_RATE_LIMIT_MAX:
      z.coerce
        .number()
        .int()
        .positive()
        .default(
          60,
        ),

    SUPABASE_URL: z
      .string()
      .url()
      .optional(),

    SUPABASE_PUBLISHABLE_KEY:
      z
        .string()
        .min(
          1,
        )
        .optional(),

    SUPABASE_SECRET_KEY:
      z
        .string()
        .min(
          1,
        )
        .optional(),

    SUPABASE_DOCUMENTS_BUCKET:
      z
        .string()
        .min(
          1,
        )
        .default(
          "documents",
        ),

    GEMINI_API_KEY: z
      .string()
      .min(
        1,
      )
      .optional(),

    GEMINI_EMBEDDING_MODEL:
      z
        .string()
        .min(
          1,
        )
        .default(
          "gemini-embedding-2",
        ),

    GEMINI_EMBEDDING_DIMENSIONS:
      z.coerce
        .number()
        .int()
        .refine(
          (
            value,
          ) =>
            value ===
            768,
          {
            message:
              "GEMINI_EMBEDDING_DIMENSIONS must remain 768 because the database uses vector(768)",
          },
        )
        .default(
          768,
        ),

    GEMINI_EMBEDDING_CONCURRENCY:
      z.coerce
        .number()
        .int()
        .min(
          1,
        )
        .max(
          8,
        )
        .default(
          4,
        ),

    GEMINI_EMBEDDING_TIMEOUT_MS:
      z.coerce
        .number()
        .int()
        .positive()
        .default(
          60_000,
        ),

    GEMINI_GENERATION_MODEL:
      z
        .string()
        .min(
          1,
        )
        .default(
          "gemini-3.8-flash",
        ),

    GEMINI_GENERATION_TIMEOUT_MS:
      z.coerce
        .number()
        .int()
        .positive()
        .default(
          60_000,
        ),
  })
  .passthrough()
  .superRefine(
    (
      value,
      ctx,
    ) => {
      if (
        value.NODE_ENV !==
        "production"
      ) {
        return;
      }

      const requiredKeys = [
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SECRET_KEY",
        "GEMINI_API_KEY",
      ] as const;

      for (
        const key of requiredKeys
      ) {
        if (
          !value[key]
        ) {
          ctx.addIssue({
            code:
              "custom",

            path:
              [
                key,
              ],

            message:
              `${key} is required in production`,
          });
        }
      }

      let corsUrl:
        URL | null =
          null;

      try {
        corsUrl =
          new URL(
            value.CORS_ORIGIN,
          );
      } catch {
        /*
         * The field-level URL validation will
         * report the malformed value.
         */
      }

      if (
        corsUrl &&
        (
          corsUrl.hostname ===
            "localhost" ||
          corsUrl.hostname ===
            "127.0.0.1" ||
          corsUrl.hostname ===
            "::1"
        )
      ) {
        ctx.addIssue({
          code:
            "custom",

          path: [
            "CORS_ORIGIN",
          ],

          message:
            "CORS_ORIGIN must use the deployed frontend origin in production",
        });
      }
    },
  );

const result =
  envSchema.safeParse(
    process.env,
  );

if (
  !result.success
) {
  console.error(
    "Invalid environment configuration:",
    z.treeifyError(
      result.error,
    ),
  );

  throw new Error(
    "Invalid environment configuration",
  );
}

export const env =
  result.data;