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
  ConversationNotFoundError,
} from "../conversations/conversation.errors.js";

import {
  RetrievalUnavailableError,
} from "./retrieval.errors.js";

import type {
  RetrievalCandidate,
  RetrievalTarget,
} from "./retrieval.types.js";

const VECTOR_DIMENSIONS =
  768;

interface RetrievalRow {
  chunkId: string;
  versionId: string;

  chunkIndex: number;
  pageNumber: number;

  content: string;
  tokenCount: number | null;

  score: number;
}

function validateQueryEmbedding(
  embedding: number[],
): void {
  if (
    embedding.length !==
    VECTOR_DIMENSIONS
  ) {
    throw new Error(
      `Query embedding must contain exactly ${VECTOR_DIMENSIONS} dimensions`,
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
      "Query embedding contains a non-finite value",
    );
  }
}

function toVectorLiteral(
  embedding: number[],
): string {
  validateQueryEmbedding(
    embedding,
  );

  return `[${embedding.join(",")}]`;
}

function normalizeCandidate(
  row: RetrievalRow,
): RetrievalCandidate {
  return {
    chunkId:
      row.chunkId,

    versionId:
      row.versionId,

    chunkIndex:
      row.chunkIndex,

    pageNumber:
      row.pageNumber,

    content:
      row.content,

    tokenCount:
      row.tokenCount,

    score:
      Number(
        row.score,
      ),
  };
}

export async function resolveRetrievalTarget(
  tenant: TenantContext,
  conversationId: string,
): Promise<RetrievalTarget> {
  const conversation =
    await prisma.conversation.findFirst({
      where: {
        id:
          conversationId,

        ...tenantWhere(
          tenant,
        ),

        deletedAt:
          null,
      },

      select: {
        id:
          true,

        document: {
          select: {
            id:
              true,

            name:
              true,

            status:
              true,

            deletedAt:
              true,

            activeVersionId:
              true,

            activeVersion: {
              select: {
                id:
                  true,

                status:
                  true,

                deletedAt:
                  true,
              },
            },
          },
        },
      },
    });

  if (!conversation) {
    throw new ConversationNotFoundError();
  }

  const document =
    conversation.document;

  if (
    document.deletedAt ||
    document.status !==
      DocumentStatus.READY ||
    !document.activeVersionId ||
    !document.activeVersion ||
    document.activeVersion.id !==
      document.activeVersionId ||
    document.activeVersion.deletedAt ||
    document.activeVersion.status !==
      DocumentVersionStatus.READY
  ) {
    throw new RetrievalUnavailableError();
  }

  return {
    conversationId:
      conversation.id,

    documentId:
      document.id,

    documentName:
      document.name,

    activeVersionId:
      document.activeVersionId,
  };
}

export async function searchVectorCandidates(
  tenant: TenantContext,
  target: RetrievalTarget,
  queryEmbedding: number[],
  limit: number,
): Promise<RetrievalCandidate[]> {
  if (
    limit <= 0
  ) {
    return [];
  }

  const vector =
    toVectorLiteral(
      queryEmbedding,
    );

  const rows =
    await prisma.$queryRaw<
      RetrievalRow[]
    >`
      SELECT
        dc."id" AS "chunkId",
        dc."version_id" AS "versionId",
        dc."chunk_index" AS "chunkIndex",
        dc."page_number" AS "pageNumber",
        dc."content" AS "content",
        dc."token_count" AS "tokenCount",

        (
          1 -
          (
            dc."embedding"
            <=>
            CAST(${vector} AS vector)
          )
        )::double precision
          AS "score"

      FROM "document_chunks" dc

      INNER JOIN "document_versions" dv
        ON dv."id" = dc."version_id"

      INNER JOIN "documents" d
        ON d."id" = dv."document_id"

      WHERE
        d."owner_id" =
          CAST(${tenant.ownerId} AS uuid)

        AND d."id" =
          CAST(${target.documentId} AS uuid)

        AND d."deleted_at" IS NULL

        AND d."status" =
          'READY'::"DocumentStatus"

        AND d."active_version_id" =
          CAST(${target.activeVersionId} AS uuid)

        AND dv."id" =
          CAST(${target.activeVersionId} AS uuid)

        AND dv."document_id" =
          d."id"

        AND dv."deleted_at" IS NULL

        AND dv."status" =
          'READY'::"DocumentVersionStatus"

        AND dc."version_id" =
          dv."id"

        AND dc."embedding"
          IS NOT NULL

      ORDER BY
        dc."embedding"
          <=>
          CAST(${vector} AS vector)
          ASC,

        dc."chunk_index"
          ASC

      LIMIT ${limit}
    `;

  return rows.map(
    normalizeCandidate,
  );
}

export async function searchTextCandidates(
  tenant: TenantContext,
  target: RetrievalTarget,
  query: string,
  limit: number,
): Promise<RetrievalCandidate[]> {
  const normalized =
    query.trim();

  if (
    !normalized ||
    limit <= 0
  ) {
    return [];
  }

  const rows =
    await prisma.$queryRaw<
      RetrievalRow[]
    >`
      WITH retrieval_query AS (
        SELECT
          websearch_to_tsquery(
            'english',
            ${normalized}
          ) AS value
      )

      SELECT
        dc."id" AS "chunkId",
        dc."version_id" AS "versionId",
        dc."chunk_index" AS "chunkIndex",
        dc."page_number" AS "pageNumber",
        dc."content" AS "content",
        dc."token_count" AS "tokenCount",

        ts_rank_cd(
          to_tsvector(
            'english',
            dc."content"
          ),

          retrieval_query.value
        )::double precision
          AS "score"

      FROM "document_chunks" dc

      INNER JOIN "document_versions" dv
        ON dv."id" =
          dc."version_id"

      INNER JOIN "documents" d
        ON d."id" =
          dv."document_id"

      CROSS JOIN retrieval_query

      WHERE
        d."owner_id" =
          CAST(${tenant.ownerId} AS uuid)

        AND d."id" =
          CAST(${target.documentId} AS uuid)

        AND d."deleted_at" IS NULL

        AND d."status" =
          'READY'::"DocumentStatus"

        AND d."active_version_id" =
          CAST(${target.activeVersionId} AS uuid)

        AND dv."id" =
          CAST(${target.activeVersionId} AS uuid)

        AND dv."document_id" =
          d."id"

        AND dv."deleted_at" IS NULL

        AND dv."status" =
          'READY'::"DocumentVersionStatus"

        AND dc."version_id" =
          dv."id"

        AND to_tsvector(
          'english',
          dc."content"
        ) @@
          retrieval_query.value

      ORDER BY
        "score" DESC,

        dc."chunk_index"
          ASC

      LIMIT ${limit}
    `;

  return rows.map(
    normalizeCandidate,
  );
}