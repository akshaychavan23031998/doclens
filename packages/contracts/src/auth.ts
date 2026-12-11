import { z } from "zod";

import { uuidSchema } from "./common.js";

export const authenticatedUserSchema = z
  .object({
    id: uuidSchema,
    email: z.string().email().nullable(),
  })
  .strict();

export const authMeResponseSchema = z
  .object({
    data: authenticatedUserSchema,
  })
  .strict();

export type AuthenticatedUser = z.infer<typeof authenticatedUserSchema>;
export type AuthMeResponse = z.infer<typeof authMeResponseSchema>;