import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

import { env } from "../../config/env.js";
import { AuthenticationError } from "../../modules/auth/auth.errors.js";
import type { AuthenticatedUser } from "../../modules/auth/auth.types.js";

let authClient: SupabaseClient | undefined;

function getAuthClient(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      "Supabase Auth is not configured. SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.",
    );
  }

  if (!authClient) {
    authClient = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      },
    );
  }

  return authClient;
}

export async function verifySupabaseAccessToken(
  accessToken: string,
): Promise<AuthenticatedUser> {
  const {
    data: { user },
    error,
  } = await getAuthClient().auth.getUser(accessToken);

  if (error || !user) {
    throw new AuthenticationError("Invalid or expired access token");
  }

  return {
    id: user.id,
    email: user.email ?? null,
  };
}