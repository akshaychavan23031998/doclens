import {
  randomUUID,
} from "node:crypto";

import type {
  CreateDocumentUploadRequest,
  DocumentDto,
  DocumentListQuery,
  ReplaceDocumentUploadRequest,
  SignedUpload,
} from "@doclens/contracts";

import {
  env,
} from "../../config/env.js";

import {
  scheduleBackgroundTask,
} from "../../infrastructure/vercel/background-task.js";

import {
  createSignedDocumentUpload,
  getDocumentObjectInfo,
  removeDocumentObjects,
} from "../../infrastructure/supabase/storage.client.js";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  startDocumentIngestion,
} from "../ingestion/ingestion.service.js";

import {
  DocumentStorageError,
  DocumentUploadVerificationError,
} from "./document.errors.js";

import * as repository from "./document.repository.js";

const SIGNED_UPLOAD_EXPIRES_IN_SECONDS =
  2 * 60 * 60;

function sanitizeStorageFileName(
  originalName: string,
): string {
  const basename =
    originalName
      .split(
        /[\\/]/,
      )
      .pop() ??
    "document.pdf";

  const sanitized =
    basename
      .replace(
        /[^A-Za-z0-9._-]/g,
        "_",
      )
      .replace(
        /_+/g,
        "_",
      )
      .slice(-120);

  if (
    sanitized
      .toLowerCase()
      .endsWith(
        ".pdf",
      )
  ) {
    return sanitized;
  }

  return `${sanitized}.pdf`;
}

function createStorageKey(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
  originalName: string,
): string {
  return [
    tenant.ownerId,
    documentId,
    versionId,
    sanitizeStorageFileName(
      originalName,
    ),
  ].join("/");
}

function toDocumentDto(
  document: Awaited<
    ReturnType<
      typeof repository.getDocumentForTenant
    >
  >,
): DocumentDto {
  return {
    id: document.id,
    name: document.name,
    status: document.status,

    activeVersionId:
      document.activeVersionId,

    createdAt:
      document.createdAt.toISOString(),

    updatedAt:
      document.updatedAt.toISOString(),

    versions:
      document.versions.map(
        (version) => ({
          id:
            version.id,

          versionNumber:
            version.versionNumber,

          originalName:
            version.originalName,

          mimeType:
            version.mimeType,

          sizeBytes:
            Number(
              version.sizeBytes,
            ),

          checksumSha256:
            version.checksumSha256,

          status:
            version.status,

          pageCount:
            version.pageCount,

          createdAt:
            version.createdAt.toISOString(),

          activatedAt:
            version.activatedAt
              ?.toISOString() ??
            null,
        }),
      ),
  };
}

export interface DocumentServiceDependencies {
  createSignedUpload(
    storageKey: string,
  ): Promise<{
    path: string;
    token: string;
    signedUrl: string;
  }>;

  getObjectInfo(
    storageKey: string,
  ): Promise<{
    sizeBytes: number;
    contentType:
      | string
      | null;
  }>;

  removeObjects(
    storageKeys: string[],
  ): Promise<void>;

  startIngestion(
    tenant: TenantContext,
    documentId: string,
    versionId: string,
  ): Promise<void>;

  scheduleBackgroundTask(
    task: Promise<void>,
  ): void;

  repository:
    typeof repository;
}

const defaultDependencies:
  DocumentServiceDependencies = {
    createSignedUpload:
      createSignedDocumentUpload,

    getObjectInfo:
      getDocumentObjectInfo,

    removeObjects:
      removeDocumentObjects,

    startIngestion:
      startDocumentIngestion,

    scheduleBackgroundTask,

    repository,
  };

export class DocumentService {
  public constructor(
    private readonly dependencies:
      DocumentServiceDependencies =
        defaultDependencies,
  ) {}

  public async createUploadRequest(
    tenant: TenantContext,
    input: CreateDocumentUploadRequest,
  ): Promise<{
    document: DocumentDto;
    upload: SignedUpload;
  }> {
    const documentId =
      randomUUID();

    const versionId =
      randomUUID();

    const storageKey =
      createStorageKey(
        tenant,
        documentId,
        versionId,
        input.originalName,
      );

    const document =
      await this.dependencies.repository
        .createInitialDocument(
          tenant,
          {
            ...input,
            documentId,
            versionId,
            storageKey,
          },
        );

    try {
      const upload =
        await this.dependencies
          .createSignedUpload(
            storageKey,
          );

      return {
        document:
          toDocumentDto(
            document,
          ),

        upload: {
          bucket:
            env.SUPABASE_DOCUMENTS_BUCKET,

          path:
            upload.path,

          token:
            upload.token,

          signedUrl:
            upload.signedUrl,

          expiresInSeconds:
            SIGNED_UPLOAD_EXPIRES_IN_SECONDS,
        },
      };
    } catch (
      error
    ) {
      await this.dependencies.repository
        .removeInitialDocument(
          tenant,
          documentId,
        );

      throw error;
    }
  }

  public async createReplacementUploadRequest(
    tenant: TenantContext,
    documentId: string,
    input: ReplaceDocumentUploadRequest,
  ): Promise<{
    document: DocumentDto;
    upload: SignedUpload;
  }> {
    const versionId =
      randomUUID();

    const storageKey =
      createStorageKey(
        tenant,
        documentId,
        versionId,
        input.originalName,
      );

    const document =
      await this.dependencies.repository
        .createReplacementVersion(
          tenant,
          documentId,
          {
            ...input,
            versionId,
            storageKey,
          },
        );

    try {
      const upload =
        await this.dependencies
          .createSignedUpload(
            storageKey,
          );

      return {
        document:
          toDocumentDto(
            document,
          ),

        upload: {
          bucket:
            env.SUPABASE_DOCUMENTS_BUCKET,

          path:
            upload.path,

          token:
            upload.token,

          signedUrl:
            upload.signedUrl,

          expiresInSeconds:
            SIGNED_UPLOAD_EXPIRES_IN_SECONDS,
        },
      };
    } catch (
      error
    ) {
      await this.dependencies.repository
        .removePendingReplacementVersion(
          tenant,
          documentId,
          versionId,
        );

      throw error;
    }
  }

  public async confirmUpload(
    tenant: TenantContext,
    documentId: string,
    versionId: string,
  ): Promise<DocumentDto> {
    const {
      version,
    } =
      await this.dependencies.repository
        .findDocumentVersionForTenant(
          tenant,
          documentId,
          versionId,
        );

    const objectInfo =
      await this.dependencies
        .getObjectInfo(
          version.storageKey,
        );

    const expectedSize =
      Number(
        version.sizeBytes,
      );

    if (
      objectInfo.sizeBytes !==
      expectedSize
    ) {
      const message =
        "Uploaded file size does not match the declared file size";

      await this.dependencies.repository
        .markUploadFailed(
          tenant,
          documentId,
          versionId,
          message,
        );

      throw new DocumentUploadVerificationError(
        message,
      );
    }

    if (
      objectInfo.contentType !==
      "application/pdf"
    ) {
      const message =
        "Uploaded object is not a PDF";

      await this.dependencies.repository
        .markUploadFailed(
          tenant,
          documentId,
          versionId,
          message,
        );

      throw new DocumentUploadVerificationError(
        message,
      );
    }

    const document =
      await this.dependencies.repository
        .confirmVersionUploaded(
          tenant,
          documentId,
          versionId,
        );

    const ingestionTask =
      this.dependencies
        .startIngestion(
          tenant,
          documentId,
          versionId,
        );

    this.dependencies
      .scheduleBackgroundTask(
        ingestionTask,
      );

    return toDocumentDto(
      document,
    );
  }

  public async listDocuments(
    tenant: TenantContext,
    query: DocumentListQuery,
  ) {
    const result =
      await this.dependencies.repository
        .listDocumentsForTenant(
          tenant,
          query.page,
          query.limit,
        );

    return {
      data:
        result.documents.map(
          toDocumentDto,
        ),

      pagination: {
        page:
          query.page,

        limit:
          query.limit,

        total:
          result.total,

        totalPages:
          result.total ===
          0
            ? 0
            : Math.ceil(
                result.total /
                  query.limit,
              ),
      },
    };
  }

  public async getDocument(
    tenant: TenantContext,
    documentId: string,
  ): Promise<DocumentDto> {
    const document =
      await this.dependencies.repository
        .getDocumentForTenant(
          tenant,
          documentId,
        );

    return toDocumentDto(
      document,
    );
  }

  public async deleteDocument(
    tenant: TenantContext,
    documentId: string,
  ): Promise<void> {
    const {
      storageKeys,
    } =
      await this.dependencies.repository
        .beginDocumentDeletion(
          tenant,
          documentId,
        );

    try {
      await this.dependencies
        .removeObjects(
          storageKeys,
        );
    } catch (
      error
    ) {
      if (
        error instanceof
        DocumentStorageError
      ) {
        throw error;
      }

      throw new DocumentStorageError(
        "Document deletion could not be completed",
      );
    }

    await this.dependencies.repository
      .finalizeDocumentDeletion(
        tenant,
        documentId,
      );
  }
}

export const documentService =
  new DocumentService();