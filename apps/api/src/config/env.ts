import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

config({
  path: resolve(process.cwd(), "../../.env"),
});

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    PORT: z.coerce.number().int().positive().max(65535).default(4000),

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

    CORS_ORIGIN: z.string().default("http://localhost:3000"),
  })
  .passthrough();

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    z.treeifyError(result.error),
  );

  throw new Error("Invalid environment configuration");
}

export const env = result.data;