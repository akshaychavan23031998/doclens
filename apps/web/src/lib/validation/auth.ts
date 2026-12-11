import {
  z,
} from "zod";

export const authFormSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email(
        "Enter a valid email address",
      ),

    password: z
      .string()
      .min(
        8,
        "Password must be at least 8 characters",
      )
      .max(
        128,
        "Password is too long",
      ),
  })
  .strict();

export type AuthFormValues =
  z.infer<
    typeof authFormSchema
  >;