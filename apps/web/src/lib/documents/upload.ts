import type {
  SignedUpload,
} from "@doclens/contracts";

import {
  createClient,
} from "@/lib/supabase/client";

export type UploadStage =
  | "idle"
  | "hashing"
  | "authorizing"
  | "uploading"
  | "verifying"
  | "complete";

export interface UploadStageState {
  stage: UploadStage;
  progress: number;
  message: string;
}

export const uploadStages: Record<
  Exclude<UploadStage, "idle">,
  UploadStageState
> = {
  hashing: {
    stage: "hashing",
    progress: 15,
    message:
      "Preparing and hashing PDF...",
  },

  authorizing: {
    stage: "authorizing",
    progress: 35,
    message:
      "Creating private upload authorization...",
  },

  uploading: {
    stage: "uploading",
    progress: 70,
    message:
      "Uploading PDF securely...",
  },

  verifying: {
    stage: "verifying",
    progress: 90,
    message:
      "Verifying uploaded document...",
  },

  complete: {
    stage: "complete",
    progress: 100,
    message:
      "Upload completed.",
  },
};

export async function uploadToSignedStorage(
  upload: SignedUpload,
  file: File,
): Promise<void> {
  const supabase =
    createClient();

  const {
    error,
  } =
    await supabase.storage
      .from(upload.bucket)
      .uploadToSignedUrl(
        upload.path,
        upload.token,
        file,
        {
          contentType:
            "application/pdf",
        },
      );

  if (error) {
    throw new Error(
      `Storage upload failed: ${error.message}`,
    );
  }
}