import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

import {
  env,
} from "../../config/env.js";

import {
  DocumentStorageError,
} from "../../modules/documents/document.errors.js";

import type {
  SignedStorageUpload,
  StorageObjectInfo,
} from "../../modules/documents/document.types.js";

let storageClient:
  | SupabaseClient
  | undefined;

function getStorageClient():
  SupabaseClient {
  if (
    !env.SUPABASE_URL ||
    !env.SUPABASE_SECRET_KEY
  ) {
    throw new DocumentStorageError(
      "Supabase Storage is not configured",
    );
  }

  if (!storageClient) {
    storageClient =
      createClient(
        env.SUPABASE_URL,
        env.SUPABASE_SECRET_KEY,
        {
          auth: {
            autoRefreshToken:
              false,
            persistSession:
              false,
            detectSessionInUrl:
              false,
          },
        },
      );
  }

  return storageClient;
}

export async function createSignedDocumentUpload(
  storageKey: string,
): Promise<SignedStorageUpload> {
  const {
    data,
    error,
  } =
    await getStorageClient()
      .storage
      .from(
        env.SUPABASE_DOCUMENTS_BUCKET,
      )
      .createSignedUploadUrl(
        storageKey,
        {
          upsert: false,
        },
      );

  if (
    error ||
    !data
  ) {
    throw new DocumentStorageError(
      "Failed to create signed document upload URL",
    );
  }

  return {
    path: data.path,
    token: data.token,
    signedUrl:
      data.signedUrl,
  };
}

export async function getDocumentObjectInfo(
  storageKey: string,
): Promise<StorageObjectInfo> {
  const {
    data,
    error,
  } =
    await getStorageClient()
      .storage
      .from(
        env.SUPABASE_DOCUMENTS_BUCKET,
      )
      .info(
        storageKey,
      );

  if (
    error ||
    !data
  ) {
    throw new DocumentStorageError(
      "Uploaded document could not be found in storage",
    );
  }

  if (
    typeof data.size !==
      "number" ||
    !Number.isFinite(
      data.size,
    ) ||
    data.size < 0
  ) {
    throw new DocumentStorageError(
      "Uploaded document has invalid storage metadata",
    );
  }

  return {
    sizeBytes:
      data.size,

    contentType:
      data.contentType ??
      null,
  };
}

export async function downloadDocumentObject(
  storageKey: string,
): Promise<Uint8Array> {
  const {
    data,
    error,
  } =
    await getStorageClient()
      .storage
      .from(
        env.SUPABASE_DOCUMENTS_BUCKET,
      )
      .download(
        storageKey,
      );

  if (
    error ||
    !data
  ) {
    throw new DocumentStorageError(
      "Document could not be downloaded from storage",
    );
  }

  try {
    const arrayBuffer =
      await data.arrayBuffer();

    return new Uint8Array(
      arrayBuffer,
    );
  } catch {
    throw new DocumentStorageError(
      "Downloaded document could not be read",
    );
  }
}

export async function removeDocumentObjects(
  storageKeys: string[],
): Promise<void> {
  if (
    storageKeys.length ===
    0
  ) {
    return;
  }

  const {
    error,
  } =
    await getStorageClient()
      .storage
      .from(
        env.SUPABASE_DOCUMENTS_BUCKET,
      )
      .remove(
        storageKeys,
      );

  if (error) {
    throw new DocumentStorageError(
      "Failed to delete document files from storage",
    );
  }
}