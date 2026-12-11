import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

config({
  path: resolve(process.cwd(), "../../.env"),
});

const envSchema = z
  .object({
    NODE_ENV: z
      .enum([
        "development",
        "test",
        "production",
      ])
      .default("development"),

    PORT: z.coerce
      .number()
      .int()
      .positive()
      .max(65535)
      .default(4000),

    DATABASE_URL: z.string().min(1),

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
      .default("info"),

    CORS_ORIGIN: z
      .string()
      .default("http://localhost:3000"),

    TRUST_PROXY_HOPS: z.coerce
      .number()
      .int()
      .min(0)
      .max(5)
      .default(0),

    API_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),

    API_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .positive()
      .default(300),

    MUTATION_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .positive()
      .default(60),

    SUPABASE_URL: z
      .string()
      .url()
      .optional(),

    SUPABASE_PUBLISHABLE_KEY: z
      .string()
      .min(1)
      .optional(),

    SUPABASE_SECRET_KEY: z
      .string()
      .min(1)
      .optional(),

    SUPABASE_DOCUMENTS_BUCKET: z
      .string()
      .min(1)
      .default("documents"),
  })
  .passthrough()
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") {
      return;
    }

    const requiredKeys = [
      "SUPABASE_URL",
      "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SECRET_KEY",
    ] as const;

    for (const key of requiredKeys) {
      if (!value[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} is required in production`,
        });
      }
    }
  });

const result =
  envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    z.treeifyError(result.error),
  );

  throw new Error(
    "Invalid environment configuration",
  );
}

export const env = result.data;