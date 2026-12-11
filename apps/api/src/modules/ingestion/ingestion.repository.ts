import {
  DocumentStatus,
  DocumentVersionStatus,
  prisma,
} from "@doclens/database";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  tenantWhere,
} from "../../lib/tenant-repository.js";

import {
  DocumentNotFoundError,
  DocumentVersionNotFoundError,
  InvalidDocumentStateError,
} from "../documents/document.errors.js";

import type {
  EmbeddedDocumentChunk,
  IngestionTarget,
} from "./ingestion.types.js";

const VECTOR_DIMENSIONS =
  768;

export async function beginIngestion(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
  processingToken: string,
): Promise<IngestionTarget> {
  return prisma.$transaction(
    async (tx) => {
      const document =
        await tx.document.findFirst({
          where: {
            id: documentId,
            ...tenantWhere(tenant),
            deletedAt: null,

            status: {
              notIn: [
                DocumentStatus.DELETING,
                DocumentStatus.DELETED,
              ],
            },
          },

          select: {
            id: true,
            name: true,
            activeVersionId: true,
          },
        });

      if (!document) {
        throw new DocumentNotFoundError();
      }

      const version =
        await tx.documentVersion.findFirst({
          where: {
            id: versionId,
            documentId,
            deletedAt: null,
          },
        });

      if (!version) {
        throw new DocumentVersionNotFoundError();
      }

      if (
        version.status !==
          DocumentVersionStatus.UPLOADED &&
        version.status !==
          DocumentVersionStatus.FAILED
      ) {
        throw new InvalidDocumentStateError(
          "Only an uploaded or failed document version can begin ingestion",
        );
      }

      await tx.documentVersion.update({
        where: {
          id: versionId,
        },

        data: {
          status:
            DocumentVersionStatus.PROCESSING,

          processingToken,
          processingError: null,
          ingestionCursor: 0,
        },
      });

      if (
        !document.activeVersionId
      ) {
        await tx.document.update({
          where: {
            id: documentId,
          },

          data: {
            status:
              DocumentStatus.PROCESSING,
          },
        });
      }

      return {
        documentId,
        versionId,

        documentName:
          document.name,

        originalName:
          version.originalName,

        storageKey:
          version.storageKey,

        checksumSha256:
          version.checksumSha256,

        processingToken,
      };
    },
  );
}

function validateEmbedding(
  embedding: number[],
): void {
  if (
    embedding.length !==
    VECTOR_DIMENSIONS
  ) {
    throw new Error(
      `Embedding must contain exactly ${VECTOR_DIMENSIONS} dimensions`,
    );
  }

  if (
    embedding.some(
      (value) =>
        !Number.isFinite(
          value,
        ),
    )
  ) {
    throw new Error(
      "Embedding contains a non-finite value",
    );
  }
}

function toVectorLiteral(
  embedding: number[],
): string {
  validateEmbedding(
    embedding,
  );

  return `[${embedding.join(",")}]`;
}

export async function persistChunksAndActivate(
  tenant: TenantContext,
  target: IngestionTarget,
  chunks: EmbeddedDocumentChunk[],
  pageCount: number,
): Promise<void> {
  if (
    chunks.length === 0
  ) {
    throw new InvalidDocumentStateError(
      "A document version cannot be activated without chunks",
    );
  }

  await prisma.$transaction(
    async (tx) => {
      const document =
        await tx.document.findFirst({
          where: {
            id: target.documentId,
            ...tenantWhere(tenant),
            deletedAt: null,

            status: {
              notIn: [
                DocumentStatus.DELETING,
                DocumentStatus.DELETED,
              ],
            },
          },

          select: {
            id: true,
            activeVersionId: true,
          },
        });

      if (!document) {
        throw new DocumentNotFoundError();
      }

      const version =
        await tx.documentVersion.findFirst({
          where: {
            id: target.versionId,
            documentId:
              target.documentId,
            deletedAt: null,
          },

          select: {
            id: true,
            status: true,
            processingToken: true,
          },
        });

      if (!version) {
        throw new DocumentVersionNotFoundError();
      }

      if (
        version.status !==
          DocumentVersionStatus.PROCESSING ||
        version.processingToken !==
          target.processingToken
      ) {
        throw new InvalidDocumentStateError(
          "Document ingestion no longer owns this version",
        );
      }

      await tx.documentChunk.deleteMany({
        where: {
          versionId:
            target.versionId,
        },
      });

      for (
        const chunk of chunks
      ) {
        const vector =
          toVectorLiteral(
            chunk.embedding,
          );

        const metadata =
          JSON.stringify(
            chunk.metadata,
          );

        await tx.$executeRaw`
          INSERT INTO "document_chunks" (
            "id",
            "version_id",
            "chunk_index",
            "page_number",
            "content",
            "token_count",
            "metadata",
            "embedding",
            "created_at"
          )
          VALUES (
            gen_random_uuid(),
            ${target.versionId}::uuid,
            ${chunk.chunkIndex},
            ${chunk.pageNumber},
            ${chunk.content},
            ${chunk.tokenCount},
            CAST(${metadata} AS jsonb),
            CAST(${vector} AS vector),
            CURRENT_TIMESTAMP
          )
        `;
      }

      const previousActiveVersionId =
        document.activeVersionId;

      if (
        previousActiveVersionId &&
        previousActiveVersionId !==
          target.versionId
      ) {
        await tx.documentVersion.updateMany({
          where: {
            id:
              previousActiveVersionId,

            documentId:
              target.documentId,

            status:
              DocumentVersionStatus.READY,
          },

          data: {
            status:
              DocumentVersionStatus.SUPERSEDED,
          },
        });
      }

      const activatedAt =
        new Date();

      await tx.documentVersion.update({
        where: {
          id: target.versionId,
        },

        data: {
          status:
            DocumentVersionStatus.READY,

          pageCount,

          ingestionCursor:
            chunks.length,

          processingToken:
            null,

          processingError:
            null,

          activatedAt,
        },
      });

      await tx.document.update({
        where: {
          id: target.documentId,
        },

        data: {
          status:
            DocumentStatus.READY,

          activeVersionId:
            target.versionId,
        },
      });
    },
    {
      timeout:
        30_000,
    },
  );
}

export async function markIngestionFailed(
  tenant: TenantContext,
  target: IngestionTarget,
  reason: string,
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const document =
        await tx.document.findFirst({
          where: {
            id: target.documentId,
            ...tenantWhere(tenant),
            deletedAt: null,
          },

          select: {
            id: true,
            activeVersionId: true,
          },
        });

      if (!document) {
        return;
      }

      const result =
        await tx.documentVersion.updateMany({
          where: {
            id: target.versionId,

            documentId:
              target.documentId,

            status:
              DocumentVersionStatus.PROCESSING,

            processingToken:
              target.processingToken,
          },

          data: {
            status:
              DocumentVersionStatus.FAILED,

            processingToken:
              null,

            processingError:
              reason.slice(
                0,
                2_000,
              ),
          },
        });

      if (
        result.count ===
        0
      ) {
        return;
      }

      if (
        !document.activeVersionId
      ) {
        await tx.document.update({
          where: {
            id: target.documentId,
          },

          data: {
            status:
              DocumentStatus.FAILED,
          },
        });
      }
    },
  );
}

export async function updateIngestionCursor(
  target: IngestionTarget,
  cursor: number,
): Promise<void> {
  await prisma.documentVersion.updateMany({
    where: {
      id: target.versionId,

      documentId:
        target.documentId,

      status:
        DocumentVersionStatus.PROCESSING,

      processingToken:
        target.processingToken,
    },

    data: {
      ingestionCursor:
        cursor,
    },
  });
}