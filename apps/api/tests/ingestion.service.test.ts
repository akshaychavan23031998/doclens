import {
  createHash,
} from "node:crypto";

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  IngestionServiceDependencies,
} from "../src/modules/ingestion/ingestion.service.js";

import {
  IngestionService,
} from "../src/modules/ingestion/ingestion.service.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const documentId =
  "22222222-2222-4222-8222-222222222222";

const versionId =
  "33333333-3333-4333-8333-333333333333";

const processingToken =
  "44444444-4444-4444-8444-444444444444";

const bytes =
  new TextEncoder().encode(
    "fake-pdf-content-for-test",
  );

const checksum =
  createHash(
    "sha256",
  )
    .update(
      bytes,
    )
    .digest(
      "hex",
    );

function createTarget() {
  return {
    documentId,
    versionId,

    documentName:
      "Annual Report",

    originalName:
      "annual-report.pdf",

    storageKey:
      `${tenant.ownerId}/${documentId}/${versionId}/annual-report.pdf`,

    checksumSha256:
      checksum,

    processingToken,
  };
}

function createDependencies() {
  const repository = {
    beginIngestion:
      vi.fn(),

    persistChunksAndActivate:
      vi.fn(),

    markIngestionFailed:
      vi.fn(),

    updateIngestionCursor:
      vi.fn(),
  };

  return {
    downloadDocument:
      vi.fn(),

    extractDocument:
      vi.fn(),

    embedDocuments:
      vi.fn(),

    repository,
  };
}

function createEmbedding():
  number[] {
  return Array.from(
    {
      length:
        768,
    },
    () => 0.01,
  );
}

describe(
  "IngestionService",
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
      "extracts, chunks, embeds and activates a valid PDF",
      async () => {
        dependencies.repository
          .beginIngestion
          .mockResolvedValue(
            createTarget(),
          );

        dependencies
          .downloadDocument
          .mockResolvedValue(
            bytes,
          );

        dependencies
          .extractDocument
          .mockResolvedValue({
            pageCount:
              2,

            pages: [
              {
                pageNumber:
                  1,

                text:
                  "The first page contains revenue information.",

                lineCount:
                  1,
              },

              {
                pageNumber:
                  2,

                text:
                  "The second page contains customer information.",

                lineCount:
                  1,
              },
            ],
          });

        dependencies
          .embedDocuments
          .mockResolvedValue([
            createEmbedding(),
            createEmbedding(),
          ]);

        dependencies.repository
          .persistChunksAndActivate
          .mockResolvedValue(
            undefined,
          );

        const service =
          new IngestionService(
            dependencies as unknown as
              IngestionServiceDependencies,
          );

        await service
          .ingestVersion(
            tenant,
            documentId,
            versionId,
          );

        expect(
          dependencies
            .downloadDocument,
        ).toHaveBeenCalledWith(
          createTarget()
            .storageKey,
        );

        expect(
          dependencies
            .embedDocuments,
        ).toHaveBeenCalledOnce();

        const embeddingInput =
          dependencies
            .embedDocuments
            .mock
            .calls[0]?.[0];

        expect(
          embeddingInput,
        ).toHaveLength(
          2,
        );

        expect(
          embeddingInput?.[0],
        ).toEqual({
          title:
            "Annual Report — page 1",

          content:
            "The first page contains revenue information.",
        });

        expect(
          dependencies.repository
            .persistChunksAndActivate,
        ).toHaveBeenCalledOnce();

        const persistedChunks =
          dependencies.repository
            .persistChunksAndActivate
            .mock
            .calls[0]?.[2];

        expect(
          persistedChunks,
        ).toHaveLength(
          2,
        );

        expect(
          persistedChunks?.[0]
            ?.embedding,
        ).toHaveLength(
          768,
        );

        expect(
          dependencies.repository
            .markIngestionFailed,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "fails before extraction when the downloaded PDF checksum does not match",
      async () => {
        dependencies.repository
          .beginIngestion
          .mockResolvedValue({
            ...createTarget(),

            checksumSha256:
              "f".repeat(
                64,
              ),
          });

        dependencies
          .downloadDocument
          .mockResolvedValue(
            bytes,
          );

        dependencies.repository
          .markIngestionFailed
          .mockResolvedValue(
            undefined,
          );

        const service =
          new IngestionService(
            dependencies as unknown as
              IngestionServiceDependencies,
          );

        await expect(
          service
            .ingestVersion(
              tenant,
              documentId,
              versionId,
            ),
        ).rejects.toThrow(
          "checksum does not match",
        );

        expect(
          dependencies
            .extractDocument,
        ).not.toHaveBeenCalled();

        expect(
          dependencies
            .embedDocuments,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .persistChunksAndActivate,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .markIngestionFailed,
        ).toHaveBeenCalledOnce();
      },
    );

    it(
      "marks ingestion failed when a PDF has no extractable text",
      async () => {
        dependencies.repository
          .beginIngestion
          .mockResolvedValue(
            createTarget(),
          );

        dependencies
          .downloadDocument
          .mockResolvedValue(
            bytes,
          );

        dependencies
          .extractDocument
          .mockResolvedValue({
            pageCount:
              1,

            pages: [
              {
                pageNumber:
                  1,

                text:
                  "",

                lineCount:
                  0,
              },
            ],
          });

        dependencies.repository
          .markIngestionFailed
          .mockResolvedValue(
            undefined,
          );

        const service =
          new IngestionService(
            dependencies as unknown as
              IngestionServiceDependencies,
          );

        await expect(
          service
            .ingestVersion(
              tenant,
              documentId,
              versionId,
            ),
        ).rejects.toThrow(
          "no extractable text",
        );

        expect(
          dependencies
            .embedDocuments,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .persistChunksAndActivate,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .markIngestionFailed,
        ).toHaveBeenCalledOnce();
      },
    );

    it(
      "fails if the embedding provider returns fewer vectors than chunks",
      async () => {
        dependencies.repository
          .beginIngestion
          .mockResolvedValue(
            createTarget(),
          );

        dependencies
          .downloadDocument
          .mockResolvedValue(
            bytes,
          );

        dependencies
          .extractDocument
          .mockResolvedValue({
            pageCount:
              2,

            pages: [
              {
                pageNumber:
                  1,

                text:
                  "Page one evidence.",

                lineCount:
                  1,
              },

              {
                pageNumber:
                  2,

                text:
                  "Page two evidence.",

                lineCount:
                  1,
              },
            ],
          });

        dependencies
          .embedDocuments
          .mockResolvedValue([
            createEmbedding(),
          ]);

        dependencies.repository
          .markIngestionFailed
          .mockResolvedValue(
            undefined,
          );

        const service =
          new IngestionService(
            dependencies as unknown as
              IngestionServiceDependencies,
          );

        await expect(
          service
            .ingestVersion(
              tenant,
              documentId,
              versionId,
            ),
        ).rejects.toThrow(
          "unexpected number of vectors",
        );

        expect(
          dependencies.repository
            .persistChunksAndActivate,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .markIngestionFailed,
        ).toHaveBeenCalledOnce();
      },
    );
  },
);