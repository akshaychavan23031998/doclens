import {
  randomUUID,
} from "node:crypto";

import {
  DocumentStatus,
  DocumentVersionStatus,
  prisma,
} from "@doclens/database";

import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  beginIngestion,
  markIngestionFailed,
  persistChunksAndActivate,
} from "../src/modules/ingestion/ingestion.repository.js";

import {
  DocumentNotFoundError,
} from "../src/modules/documents/document.errors.js";

const createdUserIds:
  string[] = [];

function embedding():
  number[] {
  return Array.from(
    {
      length:
        768,
    },
    () => 0.01,
  );
}

async function createUser() {
  const id =
    randomUUID();

  createdUserIds.push(
    id,
  );

  await prisma.userProfile.create({
    data: {
      id,
      email:
        `${id}@example.com`,
    },
  });

  return {
    ownerId:
      id,
  };
}

async function createInitialUploadedDocument(
  ownerId: string,
) {
  const documentId =
    randomUUID();

  const versionId =
    randomUUID();

  await prisma.document.create({
    data: {
      id:
        documentId,

      ownerId,

      name:
        "Initial Upload",

      status:
        DocumentStatus.UPLOADED,

      versions: {
        create: {
          id:
            versionId,

          versionNumber:
            1,

          originalName:
            "initial.pdf",

          storageKey:
            `${ownerId}/${documentId}/${versionId}/initial.pdf`,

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
            DocumentVersionStatus.UPLOADED,
        },
      },
    },
  });

  return {
    documentId,
    versionId,
  };
}

async function createDocumentWithReplacement(
  ownerId: string,
) {
  const documentId =
    randomUUID();

  const oldVersionId =
    randomUUID();

  const replacementVersionId =
    randomUUID();

  await prisma.document.create({
    data: {
      id:
        documentId,

      ownerId,

      name:
        "Versioned Report",

      status:
        DocumentStatus.READY,

      versions: {
        create: [
          {
            id:
              oldVersionId,

            versionNumber:
              1,

            originalName:
              "version-1.pdf",

            storageKey:
              `${ownerId}/${documentId}/${oldVersionId}/version-1.pdf`,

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
              DocumentVersionStatus.READY,

            pageCount:
              1,

            activatedAt:
              new Date(),
          },

          {
            id:
              replacementVersionId,

            versionNumber:
              2,

            originalName:
              "version-2.pdf",

            storageKey:
              `${ownerId}/${documentId}/${replacementVersionId}/version-2.pdf`,

            mimeType:
              "application/pdf",

            sizeBytes:
              BigInt(
                100,
              ),

            checksumSha256:
              "b".repeat(
                64,
              ),

            status:
              DocumentVersionStatus.UPLOADED,
          },
        ],
      },
    },
  });

  await prisma.document.update({
    where: {
      id:
        documentId,
    },

    data: {
      activeVersionId:
        oldVersionId,
    },
  });

  return {
    documentId,
    oldVersionId,
    replacementVersionId,
  };
}

afterEach(
  async () => {
    if (
      createdUserIds.length ===
      0
    ) {
      return;
    }

    await prisma.userProfile.deleteMany({
      where: {
        id: {
          in:
            createdUserIds,
        },
      },
    });

    createdUserIds.splice(
      0,
      createdUserIds.length,
    );
  },
);

describe(
  "ingestion repository",
  () => {
    it(
      "prevents another tenant from beginning ingestion",
      async () => {
        const owner =
          await createUser();

        const attacker =
          await createUser();

        const {
          documentId,
          versionId,
        } =
          await createInitialUploadedDocument(
            owner.ownerId,
          );

        await expect(
          beginIngestion(
            attacker,
            documentId,
            versionId,
            randomUUID(),
          ),
        ).rejects.toBeInstanceOf(
          DocumentNotFoundError,
        );
      },
    );

    it(
      "activates an initial version only after chunks are persisted",
      async () => {
        const tenant =
          await createUser();

        const {
          documentId,
          versionId,
        } =
          await createInitialUploadedDocument(
            tenant.ownerId,
          );

        const token =
          randomUUID();

        const target =
          await beginIngestion(
            tenant,
            documentId,
            versionId,
            token,
          );

        const processingDocument =
          await prisma.document.findUniqueOrThrow({
            where: {
              id:
                documentId,
            },
          });

        expect(
          processingDocument.status,
        ).toBe(
          DocumentStatus.PROCESSING,
        );

        expect(
          processingDocument.activeVersionId,
        ).toBeNull();

        await persistChunksAndActivate(
          tenant,
          target,
          [
            {
              chunkIndex:
                0,

              pageNumber:
                1,

              content:
                "Grounded source evidence.",

              tokenCount:
                6,

              metadata: {
                source:
                  "pdf",

                pageNumber:
                  1,

                overlapCharacters:
                  0,
              },

              embedding:
                embedding(),
            },
          ],
          1,
        );

        const document =
          await prisma.document.findUniqueOrThrow({
            where: {
              id:
                documentId,
            },

            include: {
              versions:
                true,
            },
          });

        expect(
          document.status,
        ).toBe(
          DocumentStatus.READY,
        );

        expect(
          document.activeVersionId,
        ).toBe(
          versionId,
        );

        const version =
          document.versions.find(
            (candidate) =>
              candidate.id ===
              versionId,
          );

        expect(
          version?.status,
        ).toBe(
          DocumentVersionStatus.READY,
        );

        expect(
          version?.pageCount,
        ).toBe(
          1,
        );

        expect(
          version?.processingToken,
        ).toBeNull();

        const chunks =
          await prisma.documentChunk.findMany({
            where: {
              versionId,
            },
          });

        expect(
          chunks,
        ).toHaveLength(
          1,
        );

        expect(
          chunks[0]
            ?.pageNumber,
        ).toBe(
          1,
        );
      },
    );

    it(
      "keeps the previous active version when replacement ingestion fails",
      async () => {
        const tenant =
          await createUser();

        const {
          documentId,
          oldVersionId,
          replacementVersionId,
        } =
          await createDocumentWithReplacement(
            tenant.ownerId,
          );

        const target =
          await beginIngestion(
            tenant,
            documentId,
            replacementVersionId,
            randomUUID(),
          );

        await markIngestionFailed(
          tenant,
          target,
          "embedding provider unavailable",
        );

        const document =
          await prisma.document.findUniqueOrThrow({
            where: {
              id:
                documentId,
            },
          });

        expect(
          document.status,
        ).toBe(
          DocumentStatus.READY,
        );

        expect(
          document.activeVersionId,
        ).toBe(
          oldVersionId,
        );

        const oldVersion =
          await prisma.documentVersion.findUniqueOrThrow({
            where: {
              id:
                oldVersionId,
            },
          });

        const replacement =
          await prisma.documentVersion.findUniqueOrThrow({
            where: {
              id:
                replacementVersionId,
            },
          });

        expect(
          oldVersion.status,
        ).toBe(
          DocumentVersionStatus.READY,
        );

        expect(
          replacement.status,
        ).toBe(
          DocumentVersionStatus.FAILED,
        );

        expect(
          replacement.processingError,
        ).toContain(
          "embedding provider unavailable",
        );
      },
    );

    it(
      "atomically activates a replacement and supersedes the old version",
      async () => {
        const tenant =
          await createUser();

        const {
          documentId,
          oldVersionId,
          replacementVersionId,
        } =
          await createDocumentWithReplacement(
            tenant.ownerId,
          );

        const target =
          await beginIngestion(
            tenant,
            documentId,
            replacementVersionId,
            randomUUID(),
          );

        await persistChunksAndActivate(
          tenant,
          target,
          [
            {
              chunkIndex:
                0,

              pageNumber:
                1,

              content:
                "Evidence from replacement version.",

              tokenCount:
                8,

              metadata: {
                source:
                  "pdf",

                pageNumber:
                  1,

                overlapCharacters:
                  0,
              },

              embedding:
                embedding(),
            },
          ],
          1,
        );

        const document =
          await prisma.document.findUniqueOrThrow({
            where: {
              id:
                documentId,
            },
          });

        expect(
          document.activeVersionId,
        ).toBe(
          replacementVersionId,
        );

        expect(
          document.status,
        ).toBe(
          DocumentStatus.READY,
        );

        const oldVersion =
          await prisma.documentVersion.findUniqueOrThrow({
            where: {
              id:
                oldVersionId,
            },
          });

        const replacement =
          await prisma.documentVersion.findUniqueOrThrow({
            where: {
              id:
                replacementVersionId,
            },
          });

        expect(
          oldVersion.status,
        ).toBe(
          DocumentVersionStatus.SUPERSEDED,
        );

        expect(
          replacement.status,
        ).toBe(
          DocumentVersionStatus.READY,
        );

        expect(
          replacement.activatedAt,
        ).not.toBeNull();
      },
    );

    it(
      "replaces stale derived chunks during a retry instead of duplicating them",
      async () => {
        const tenant =
          await createUser();

        const {
          documentId,
          versionId,
        } =
          await createInitialUploadedDocument(
            tenant.ownerId,
          );

        await prisma.documentVersion.update({
          where: {
            id:
              versionId,
          },

          data: {
            status:
              DocumentVersionStatus.FAILED,
          },
        });

        await prisma.documentChunk.create({
          data: {
            versionId,

            chunkIndex:
              0,

            pageNumber:
              1,

            content:
              "stale derived chunk",

            tokenCount:
              4,

            metadata: {
              source:
                "pdf",

              pageNumber:
                1,

              overlapCharacters:
                0,
            },
          },
        });

        const target =
          await beginIngestion(
            tenant,
            documentId,
            versionId,
            randomUUID(),
          );

        await persistChunksAndActivate(
          tenant,
          target,
          [
            {
              chunkIndex:
                0,

              pageNumber:
                1,

              content:
                "fresh derived chunk",

              tokenCount:
                4,

              metadata: {
                source:
                  "pdf",

                pageNumber:
                  1,

                overlapCharacters:
                  0,
              },

              embedding:
                embedding(),
            },
          ],
          1,
        );

        const chunks =
          await prisma.documentChunk.findMany({
            where: {
              versionId,
            },
          });

        expect(
          chunks,
        ).toHaveLength(
          1,
        );

        expect(
          chunks[0]
            ?.content,
        ).toBe(
          "fresh derived chunk",
        );
      },
    );
  },
);