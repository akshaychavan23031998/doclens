import {
  apiErrorResponseSchema,
  type ApiErrorResponse,
} from "@doclens/contracts";

import type {
  ZodType,
} from "zod";

import {
  publicEnv,
} from "@/lib/env/public";

import {
  createClient,
} from "@/lib/supabase/client";

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly requestId?: string;
  public readonly details?: unknown;

  public constructor(
    statusCode: number,
    error: ApiErrorResponse["error"],
  ) {
    super(error.message);

    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.code = error.code;
    this.requestId =
      error.requestId;
    this.details =
      error.details;
  }
}

function createApiUrl(
  path: string,
): string {
  const base =
    publicEnv
      .NEXT_PUBLIC_API_URL
      .replace(/\/+$/, "");

  const normalizedPath =
    path.startsWith("/")
      ? path
      : `/${path}`;

  return `${base}${normalizedPath}`;
}

async function getAccessToken(): Promise<string> {
  const supabase =
    createClient();

  const {
    data,
    error,
  } =
    await supabase.auth.getSession();

  if (error) {
    throw new Error(
      "Unable to read the current authentication session",
    );
  }

  const accessToken =
    data.session?.access_token;

  if (!accessToken) {
    throw new ApiClientError(
      401,
      {
        code: "UNAUTHORIZED",
        message:
          "Authentication is required",
      },
    );
  }

  return accessToken;
}

async function performRequest(
  path: string,
  init: RequestInit,
): Promise<Response> {
  const accessToken =
    await getAccessToken();

  const headers =
    new Headers(init.headers);

  headers.set(
    "Authorization",
    `Bearer ${accessToken}`,
  );

  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set(
      "Content-Type",
      "application/json",
    );
  }

  return fetch(
    createApiUrl(path),
    {
      ...init,
      headers,
    },
  );
}

async function parseApiError(
  response: Response,
): Promise<never> {
  const isJson =
    response.headers
      .get("content-type")
      ?.includes(
        "application/json",
      ) ?? false;

  const body: unknown =
    isJson
      ? await response.json()
      : null;

  const parsedError =
    apiErrorResponseSchema.safeParse(
      body,
    );

  if (parsedError.success) {
    throw new ApiClientError(
      response.status,
      parsedError.data.error,
    );
  }

  throw new ApiClientError(
    response.status,
    {
      code:
        "UNEXPECTED_API_ERROR",

      message:
        "The API returned an unexpected error response",
    },
  );
}

export async function apiRequest<T>(
  path: string,
  schema: ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  const response =
    await performRequest(
      path,
      init,
    );

  if (!response.ok) {
    return parseApiError(
      response,
    );
  }

  const body: unknown =
    await response.json();

  return schema.parse(body);
}

export async function apiRequestVoid(
  path: string,
  init: RequestInit = {},
): Promise<void> {
  const response =
    await performRequest(
      path,
      init,
    );

  if (!response.ok) {
    return parseApiError(
      response,
    );
  }
}