import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  DocumentServiceDependencies,
} from "../src/modules/documents/document.service.js";

import {
  DocumentService,
} from "../src/modules/documents/document.service.js";

import {
  DocumentUploadVerificationError,
} from "../src/modules/documents/document.errors.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const documentId =
  "22222222-2222-4222-8222-222222222222";

const versionId =
  "33333333-3333-4333-8333-333333333333";

function createDocumentRecord() {
  const now =
    new Date();

  return {
    id:
      documentId,

    ownerId:
      tenant.ownerId,

    name:
      "Annual Report",

    status:
      "PENDING_UPLOAD" as const,

    activeVersionId:
      null,

    createdAt:
      now,

    updatedAt:
      now,

    deletedAt:
      null,

    versions: [
      {
        id:
          versionId,

        documentId,

        versionNumber:
          1,

        originalName:
          "annual-report.pdf",

        storageKey:
          `${tenant.ownerId}/${documentId}/${versionId}/annual-report.pdf`,

        mimeType:
          "application/pdf",

        sizeBytes:
          BigInt(
            100,
          ),

        checksumSha256:
          "a".repeat(
            64,
          ),

        status:
          "PENDING_UPLOAD" as const,

        pageCount:
          null,

        ingestionCursor:
          0,

        processingToken:
          null,

        processingError:
          null,

        createdAt:
          now,

        updatedAt:
          now,

        activatedAt:
          null,

        deletedAt:
          null,
      },
    ],
  };
}

function createDependencies() {
  const repository = {
    createInitialDocument:
      vi.fn(),

    removeInitialDocument:
      vi.fn(),

    createReplacementVersion:
      vi.fn(),

    removePendingReplacementVersion:
      vi.fn(),

    findDocumentVersionForTenant:
      vi.fn(),

    confirmVersionUploaded:
      vi.fn(),

    markUploadFailed:
      vi.fn(),

    listDocumentsForTenant:
      vi.fn(),

    getDocumentForTenant:
      vi.fn(),

    beginDocumentDeletion:
      vi.fn(),

    finalizeDocumentDeletion:
      vi.fn(),
  };

  return {
    createSignedUpload:
      vi.fn(),

    getObjectInfo:
      vi.fn(),

    removeObjects:
      vi.fn(),

    startIngestion:
      vi.fn(),

    scheduleBackgroundTask:
      vi.fn(),

    repository,
  };
}

describe(
  "DocumentService",
  () => {
    let dependencies:
      ReturnType<
        typeof createDependencies
      >;

    beforeEach(
      () => {
        dependencies =
          createDependencies();
      },
    );

    it(
      "creates a signed upload after creating the initial document",
      async () => {
        const record =
          createDocumentRecord();

        dependencies.repository
          .createInitialDocument
          .mockResolvedValue(
            record,
          );

        dependencies
          .createSignedUpload
          .mockResolvedValue({
            path:
              record
                .versions[0]!
                .storageKey,

            token:
              "signed-token",

            signedUrl:
              "https://example.com/upload",
          });

        const service =
          new DocumentService(
            dependencies as unknown as
              DocumentServiceDependencies,
          );

        const result =
          await service
            .createUploadRequest(
              tenant,
              {
                name:
                  "Annual Report",

                originalName:
                  "annual-report.pdf",

                mimeType:
                  "application/pdf",

                sizeBytes:
                  100,

                checksumSha256:
                  "a".repeat(
                    64,
                  ),
              },
            );

        expect(
          dependencies.repository
            .createInitialDocument,
        ).toHaveBeenCalledTimes(
          1,
        );

        expect(
          dependencies
            .createSignedUpload,
        ).toHaveBeenCalledTimes(
          1,
        );

        expect(
          result.upload.token,
        ).toBe(
          "signed-token",
        );

        expect(
          result.upload
            .expiresInSeconds,
        ).toBe(
          7200,
        );
      },
    );

    it(
      "removes the initial database record if signed URL creation fails",
      async () => {
        dependencies.repository
          .createInitialDocument
          .mockResolvedValue(
            createDocumentRecord(),
          );

        dependencies
          .createSignedUpload
          .mockRejectedValue(
            new Error(
              "storage unavailable",
            ),
          );

        const service =
          new DocumentService(
            dependencies as unknown as
              DocumentServiceDependencies,
          );

        await expect(
          service
            .createUploadRequest(
              tenant,
              {
                name:
                  "Annual Report",

                originalName:
                  "annual-report.pdf",

                mimeType:
                  "application/pdf",

                sizeBytes:
                  100,

                checksumSha256:
                  "a".repeat(
                    64,
                  ),
              },
            ),
        ).rejects.toThrow(
          "storage unavailable",
        );

        expect(
          dependencies.repository
            .removeInitialDocument,
        ).toHaveBeenCalledTimes(
          1,
        );
      },
    );

    it(
      "confirms an upload and schedules ingestion when storage metadata matches",
      async () => {
        const record =
          createDocumentRecord();

        dependencies.repository
          .findDocumentVersionForTenant
          .mockResolvedValue({
            document: {
              id:
                documentId,

              activeVersionId:
                null,

              status:
                "PENDING_UPLOAD",
            },

            version:
              record
                .versions[0],
          });

        dependencies
          .getObjectInfo
          .mockResolvedValue({
            sizeBytes:
              100,

            contentType:
              "application/pdf",
          });

        dependencies.repository
          .confirmVersionUploaded
          .mockResolvedValue({
            ...record,

            status:
              "UPLOADED" as const,

            versions: [
              {
                ...record
                  .versions[0]!,

                status:
                  "UPLOADED" as const,
              },
            ],
          });

        const ingestionTask =
          Promise.resolve();

        dependencies
          .startIngestion
          .mockReturnValue(
            ingestionTask,
          );

        const service =
          new DocumentService(
            dependencies as unknown as
              DocumentServiceDependencies,
          );

        const result =
          await service
            .confirmUpload(
              tenant,
              documentId,
              versionId,
            );

        expect(
          result.status,
        ).toBe(
          "UPLOADED",
        );

        expect(
          dependencies.repository
            .confirmVersionUploaded,
        ).toHaveBeenCalledOnce();

        expect(
          dependencies
            .startIngestion,
        ).toHaveBeenCalledWith(
          tenant,
          documentId,
          versionId,
        );

        expect(
          dependencies
            .scheduleBackgroundTask,
        ).toHaveBeenCalledOnce();

        expect(
          dependencies
            .scheduleBackgroundTask,
        ).toHaveBeenCalledWith(
          ingestionTask,
        );
      },
    );

    it(
      "fails an upload when file size does not match",
      async () => {
        const record =
          createDocumentRecord();

        dependencies.repository
          .findDocumentVersionForTenant
          .mockResolvedValue({
            document: {
              id:
                documentId,

              activeVersionId:
                null,

              status:
                "PENDING_UPLOAD",
            },

            version:
              record
                .versions[0],
          });

        dependencies
          .getObjectInfo
          .mockResolvedValue({
            sizeBytes:
              999,

            contentType:
              "application/pdf",
          });

        const service =
          new DocumentService(
            dependencies as unknown as
              DocumentServiceDependencies,
          );

        await expect(
          service
            .confirmUpload(
              tenant,
              documentId,
              versionId,
            ),
        ).rejects.toBeInstanceOf(
          DocumentUploadVerificationError,
        );

        expect(
          dependencies.repository
            .markUploadFailed,
        ).toHaveBeenCalledOnce();

        expect(
          dependencies.repository
            .confirmVersionUploaded,
        ).not.toHaveBeenCalled();

        expect(
          dependencies
            .startIngestion,
        ).not.toHaveBeenCalled();

        expect(
          dependencies
            .scheduleBackgroundTask,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "deletes storage before hard-deleting database metadata",
      async () => {
        dependencies.repository
          .beginDocumentDeletion
          .mockResolvedValue({
            storageKeys: [
              "tenant/document/version/file.pdf",
            ],
          });

        dependencies
          .removeObjects
          .mockResolvedValue(
            undefined,
          );

        dependencies.repository
          .finalizeDocumentDeletion
          .mockResolvedValue(
            undefined,
          );

        const service =
          new DocumentService(
            dependencies as unknown as
              DocumentServiceDependencies,
          );

        await service
          .deleteDocument(
            tenant,
            documentId,
          );

        expect(
          dependencies
            .removeObjects,
        ).toHaveBeenCalledWith([
          "tenant/document/version/file.pdf",
        ]);

        expect(
          dependencies.repository
            .finalizeDocumentDeletion,
        ).toHaveBeenCalledWith(
          tenant,
          documentId,
        );

        expect(
          dependencies
            .removeObjects
            .mock
            .invocationCallOrder[0],
        ).toBeLessThan(
          dependencies.repository
            .finalizeDocumentDeletion
            .mock
            .invocationCallOrder[0]!,
        );
      },
    );
  },
);