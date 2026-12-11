import {
  createServerClient,
} from "@supabase/ssr";

import {
  NextResponse,
  type NextRequest,
} from "next/server";

import {
  publicEnv,
} from "@/lib/env/public";

export async function updateSession(
  request: NextRequest,
) {
  let response =
    NextResponse.next({
      request,
    });

  const supabase =
    createServerClient(
      publicEnv
        .NEXT_PUBLIC_SUPABASE_URL,

      publicEnv
        .NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,

      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },

          setAll(cookiesToSet) {
            for (
              const {
                name,
                value,
              } of cookiesToSet
            ) {
              request.cookies.set(
                name,
                value,
              );
            }

            response =
              NextResponse.next({
                request,
              });

            for (
              const {
                name,
                value,
                options,
              } of cookiesToSet
            ) {
              response.cookies.set(
                name,
                value,
                options,
              );
            }
          },
        },
      },
    );

  /*
   * Refreshes/verifies the cookie-backed
   * Supabase Auth state when necessary.
   */
  await supabase.auth.getClaims();

  return response;
}