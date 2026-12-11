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
  searchTextCandidates,
  searchVectorCandidates,
} from "../src/modules/retrieval/retrieval.repository.js";

import type {
  RetrievalTarget,
} from "../src/modules/retrieval/retrieval.types.js";

const createdUserIds:
  string[] = [];

function embedding(
  value:
    number,
): number[] {
  return Array.from(
    {
      length:
        768,
    },
    () =>
      value,
  );
}

function vectorLiteral(
  values:
    number[],
): string {
  return `[${values.join(",")}]`;
}

async function createUser() {
  const ownerId =
    randomUUID();

  createdUserIds.push(
    ownerId,
  );

  await prisma.userProfile.create({
    data: {
      id:
        ownerId,

      email:
        `${ownerId}@example.com`,
    },
  });

  return {
    ownerId,
  };
}

async function insertChunk(
  versionId: string,
  chunkIndex: number,
  pageNumber: number,
  content: string,
  vector:
    number[],
): Promise<string> {
  const chunkId =
    randomUUID();

  const serializedVector =
    vectorLiteral(
      vector,
    );

  await prisma.$executeRaw`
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
      CAST(${chunkId} AS uuid),
      CAST(${versionId} AS uuid),
      ${chunkIndex},
      ${pageNumber},
      ${content},
      20,
      '{}'::jsonb,
      CAST(${serializedVector} AS vector),
      CURRENT_TIMESTAMP
    )
  `;

  return chunkId;
}

async function createReadyDocument(
  ownerId: string,
  name: string,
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

      name,

      status:
        DocumentStatus.READY,

      versions: {
        create: {
          id:
            versionId,

          versionNumber:
            1,

          originalName:
            "document.pdf",

          storageKey:
            `${ownerId}/${documentId}/${versionId}/document.pdf`,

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
            3,

          activatedAt:
            new Date(),
        },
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
        versionId,
    },
  });

  return {
    documentId,
    versionId,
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
  "retrieval adversarial repository behavior",
  () => {
    it(
      "rejects a forged full-text target for another tenant",
      async () => {
        const tenantA =
          await createUser();

        const tenantB =
          await createUser();

        const documentB =
          await createReadyDocument(
            tenantB.ownerId,
            "Tenant B Secret",
          );

        await insertChunk(
          documentB.versionId,
          0,
          1,
          "confidential acquisition target revenue",
          embedding(
            0.02,
          ),
        );

        const forgedTarget:
          RetrievalTarget = {
            conversationId:
              randomUUID(),

            documentId:
              documentB.documentId,

            documentName:
              "forged",

            activeVersionId:
              documentB.versionId,
          };

        const results =
          await searchTextCandidates(
            tenantA,
            forgedTarget,
            "acquisition revenue",
            10,
          );

        expect(
          results,
        ).toEqual(
          [],
        );
      },
    );

    it(
      "returns no results from a stale version after replacement activation",
      async () => {
        const tenant =
          await createUser();

        const document =
          await createReadyDocument(
            tenant.ownerId,
            "Versioned Report",
          );

        await insertChunk(
          document.versionId,
          0,
          1,
          "old revenue was 100 million",
          embedding(
            0.02,
          ),
        );

        const staleTarget:
          RetrievalTarget = {
            conversationId:
              randomUUID(),

            documentId:
              document.documentId,

            documentName:
              "Versioned Report",

            activeVersionId:
              document.versionId,
          };

        const replacementVersionId =
          randomUUID();

        await prisma.documentVersion.create({
          data: {
            id:
              replacementVersionId,

            documentId:
              document.documentId,

            versionNumber:
              2,

            originalName:
              "replacement.pdf",

            storageKey:
              `${tenant.ownerId}/${document.documentId}/${replacementVersionId}/replacement.pdf`,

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
              DocumentVersionStatus.READY,

            pageCount:
              1,

            activatedAt:
              new Date(),
          },
        });

        await insertChunk(
          replacementVersionId,
          0,
          1,
          "new revenue was 200 million",
          embedding(
            0.03,
          ),
        );

        await prisma.$transaction([
          prisma.documentVersion.update({
            where: {
              id:
                document.versionId,
            },

            data: {
              status:
                DocumentVersionStatus.SUPERSEDED,
            },
          }),

          prisma.document.update({
            where: {
              id:
                document.documentId,
            },

            data: {
              activeVersionId:
                replacementVersionId,
            },
          }),
        ]);

        const vectorResults =
          await searchVectorCandidates(
            tenant,
            staleTarget,
            embedding(
              0.02,
            ),
            10,
          );

        const textResults =
          await searchTextCandidates(
            tenant,
            staleTarget,
            "revenue",
            10,
          );

        expect(
          vectorResults,
        ).toEqual(
          [],
        );

        expect(
          textResults,
        ).toEqual(
          [],
        );
      },
    );

    it(
      "retrieves table-style evidence with the correct source page",
      async () => {
        const tenant =
          await createUser();

        const document =
          await createReadyDocument(
            tenant.ownerId,
            "Regional Revenue",
          );

        const tableContent = [
          "Region\tRevenue\tGrowth",
          "India\t120 million\t18 percent",
          "Europe\t95 million\t11 percent",
          "North America\t140 million\t9 percent",
        ].join(
          "\n",
        );

        const chunkId =
          await insertChunk(
            document.versionId,
            0,
            14,
            tableContent,
            embedding(
              0.02,
            ),
          );

        const target:
          RetrievalTarget = {
            conversationId:
              randomUUID(),

            documentId:
              document.documentId,

            documentName:
              "Regional Revenue",

            activeVersionId:
              document.versionId,
          };

        const results =
          await searchTextCandidates(
            tenant,
            target,
            "India revenue",
            10,
          );

        expect(
          results.length,
        ).toBeGreaterThan(
          0,
        );

        expect(
          results[0]
            ?.chunkId,
        ).toBe(
          chunkId,
        );

        expect(
          results[0]
            ?.pageNumber,
        ).toBe(
          14,
        );

        expect(
          results[0]
            ?.content,
        ).toContain(
          "India\t120 million\t18 percent",
        );
      },
    );
  },
);