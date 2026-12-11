import {
  z,
} from "zod";

const publicEnvSchema = z
  .object({
    NEXT_PUBLIC_API_URL: z
      .string()
      .url(),

    NEXT_PUBLIC_SUPABASE_URL: z
      .string()
      .url(),

    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      z.string().min(1),
  })
  .strict();

const result =
  publicEnvSchema.safeParse({
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL,

    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL,

    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env
        .NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

if (!result.success) {
  throw new Error(
    "Invalid public frontend environment configuration",
  );
}

export const publicEnv =
  result.data;