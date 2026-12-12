"use client";

import {
  createDocumentUploadResponseSchema,
  documentListResponseSchema,
  documentResponseSchema,
  type DocumentDto,
} from "@doclens/contracts";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  apiRequest,
  apiRequestVoid,
} from "@/lib/api/browser-client";

import {
  calculateSha256,
} from "@/lib/documents/file-utils";

import {
  uploadToSignedStorage,
  type UploadStageState,
  uploadStages,
} from "@/lib/documents/upload";

export const documentQueryKeys = {
  all: [
    "documents",
  ] as const,

  lists: () =>
    [
      ...documentQueryKeys.all,
      "list",
    ] as const,

  list: (
    page: number,
    limit: number,
  ) =>
    [
      ...documentQueryKeys.lists(),
      page,
      limit,
    ] as const,

  details: () =>
    [
      ...documentQueryKeys.all,
      "detail",
    ] as const,

  detail: (
    documentId: string,
  ) =>
    [
      ...documentQueryKeys.details(),
      documentId,
    ] as const,
};

const DOCUMENT_STATUS_POLL_INTERVAL_MS =
  4_000;

function isDocumentStillProcessing(
  document: DocumentDto,
): boolean {
  return [
    "PENDING_UPLOAD",
    "UPLOADED",
    "PROCESSING",
  ].includes(
    document.status,
  );
}

export function useDocumentsQuery(
  page = 1,
  limit = 20,
) {
  return useQuery({
    queryKey:
      documentQueryKeys.list(
        page,
        limit,
      ),

    queryFn: () =>
      apiRequest(
        `/api/v1/documents?page=${page}&limit=${limit}`,
        documentListResponseSchema,
      ),

    staleTime: 15_000,

    refetchInterval: (
      query,
    ) => {
      const response =
        query.state.data;

      if (!response) {
        return false;
      }

      const hasProcessingDocument =
        response.data.some(
          isDocumentStillProcessing,
        );

      return hasProcessingDocument
        ? DOCUMENT_STATUS_POLL_INTERVAL_MS
        : false;
    },

    refetchIntervalInBackground:
      false,
  });
}

export function useDocumentQuery(
  documentId: string,
) {
  return useQuery({
    queryKey:
      documentQueryKeys.detail(
        documentId,
      ),

    queryFn: async () => {
      const response =
        await apiRequest(
          `/api/v1/documents/${documentId}`,
          documentResponseSchema,
        );

      return response.data;
    },

    enabled:
      documentId.length > 0,

    refetchInterval: (
      query,
    ) => {
      const document =
        query.state.data;

      if (!document) {
        return false;
      }

      return isDocumentStillProcessing(
        document,
      )
        ? DOCUMENT_STATUS_POLL_INTERVAL_MS
        : false;
    },

    refetchIntervalInBackground:
      false,
  });
}

interface UploadDocumentVariables {
  name: string;
  file: File;

  onStage?(
    state: UploadStageState,
  ): void;
}

function findNewestVersion(
  document: DocumentDto,
) {
  const sorted =
    [...document.versions].sort(
      (a, b) =>
        b.versionNumber -
        a.versionNumber,
    );

  const newest =
    sorted[0];

  if (!newest) {
    throw new Error(
      "The API did not return the created document version.",
    );
  }

  return newest;
}

export function useCreateDocumentMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async ({
      name,
      file,
      onStage,
    }: UploadDocumentVariables) => {
      onStage?.(
        uploadStages.hashing,
      );

      const checksumSha256 =
        await calculateSha256(
          file,
        );

      onStage?.(
        uploadStages.authorizing,
      );

      const authorization =
        await apiRequest(
          "/api/v1/documents/upload-requests",
          createDocumentUploadResponseSchema,
          {
            method: "POST",

            body: JSON.stringify({
              name,
              originalName:
                file.name,
              mimeType:
                "application/pdf",
              sizeBytes:
                file.size,
              checksumSha256,
            }),
          },
        );

      const version =
        findNewestVersion(
          authorization.data
            .document,
        );

      onStage?.(
        uploadStages.uploading,
      );

      await uploadToSignedStorage(
        authorization.data.upload,
        file,
      );

      onStage?.(
        uploadStages.verifying,
      );

      const confirmed =
        await apiRequest(
          `/api/v1/documents/${authorization.data.document.id}/versions/${version.id}/confirm-upload`,
          documentResponseSchema,
          {
            method: "POST",
          },
        );

      onStage?.(
        uploadStages.complete,
      );

      return confirmed.data;
    },

    onSuccess: async (
      document,
    ) => {
      queryClient.setQueryData(
        documentQueryKeys.detail(
          document.id,
        ),
        document,
      );

      await queryClient.invalidateQueries({
        queryKey:
          documentQueryKeys.lists(),
      });
    },
  });
}

interface ReplaceDocumentVariables {
  documentId: string;
  file: File;

  onStage?(
    state: UploadStageState,
  ): void;
}

export function useReplaceDocumentMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async ({
      documentId,
      file,
      onStage,
    }: ReplaceDocumentVariables) => {
      onStage?.(
        uploadStages.hashing,
      );

      const checksumSha256 =
        await calculateSha256(
          file,
        );

      onStage?.(
        uploadStages.authorizing,
      );

      const authorization =
        await apiRequest(
          `/api/v1/documents/${documentId}/versions/upload-requests`,
          createDocumentUploadResponseSchema,
          {
            method: "POST",

            body: JSON.stringify({
              originalName:
                file.name,

              mimeType:
                "application/pdf",

              sizeBytes:
                file.size,

              checksumSha256,
            }),
          },
        );

      const version =
        findNewestVersion(
          authorization.data
            .document,
        );

      onStage?.(
        uploadStages.uploading,
      );

      await uploadToSignedStorage(
        authorization.data.upload,
        file,
      );

      onStage?.(
        uploadStages.verifying,
      );

      const confirmed =
        await apiRequest(
          `/api/v1/documents/${documentId}/versions/${version.id}/confirm-upload`,
          documentResponseSchema,
          {
            method: "POST",
          },
        );

      onStage?.(
        uploadStages.complete,
      );

      return confirmed.data;
    },

    onSuccess: async (
      document,
    ) => {
      queryClient.setQueryData(
        documentQueryKeys.detail(
          document.id,
        ),
        document,
      );

      await queryClient.invalidateQueries({
        queryKey:
          documentQueryKeys.lists(),
      });
    },
  });
}

export function useDeleteDocumentMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async (
      documentId: string,
    ) => {
      await apiRequestVoid(
        `/api/v1/documents/${documentId}`,
        {
          method: "DELETE",
        },
      );

      return documentId;
    },

    onSuccess: async (
      documentId,
    ) => {
      queryClient.removeQueries({
        queryKey:
          documentQueryKeys.detail(
            documentId,
          ),
      });

      await queryClient.invalidateQueries({
        queryKey:
          documentQueryKeys.lists(),
      });
    },
  });
}