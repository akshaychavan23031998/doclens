"use client";

import {
  authMeResponseSchema,
} from "@doclens/contracts";

import {
  useQuery,
} from "@tanstack/react-query";

import {
  apiRequest,
} from "@/lib/api/browser-client";

export const authQueryKeys = {
  all: [
    "auth",
  ] as const,

  me: [
    "auth",
    "me",
  ] as const,
};

async function getCurrentUser() {
  const response =
    await apiRequest(
      "/api/v1/auth/me",
      authMeResponseSchema,
    );

  return response.data;
}

export function useCurrentUserQuery() {
  return useQuery({
    queryKey:
      authQueryKeys.me,

    queryFn:
      getCurrentUser,

    staleTime:
      60_000,
  });
}