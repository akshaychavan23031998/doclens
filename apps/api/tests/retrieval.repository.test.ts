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
  ConversationNotFoundError,
} from "../src/modules/conversations/conversation.errors.js";

import {
  resolveRetrievalTarget,
  searchTextCandidates,
  searchVectorCandidates,
} from "../src/modules/retrieval/retrieval.repository.js";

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
  values: number[],
): Promise<void> {
  const vector =
    vectorLiteral(
      values,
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
      gen_random_uuid(),
      CAST(${versionId} AS uuid),
      ${chunkIndex},
      ${pageNumber},
      ${content},
      10,
      '{}'::jsonb,
      CAST(${vector} AS vector),
      CURRENT_TIMESTAMP
    )
  `;
}

async function createReadyDocument(
  ownerId: string,
  name: string,
) {
  const documentId =
    randomUUID();

  const oldVersionId =
    randomUUID();

  const activeVersionId =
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
        create: [
          {
            id:
              oldVersionId,

            versionNumber:
              1,

            originalName:
              "old.pdf",

            storageKey:
              `${ownerId}/${documentId}/${oldVersionId}/old.pdf`,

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
              DocumentVersionStatus.SUPERSEDED,

            pageCount:
              1,

            activatedAt:
              new Date(),
          },

          {
            id:
              activeVersionId,

            versionNumber:
              2,

            originalName:
              "active.pdf",

            storageKey:
              `${ownerId}/${documentId}/${activeVersionId}/active.pdf`,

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
      activeVersionId,
    },
  });

  const conversation =
    await prisma.conversation.create({
      data: {
        ownerId,
        documentId,

        title:
          `Chat about ${name}`,
      },
    });

  return {
    documentId,
    oldVersionId,
    activeVersionId,

    conversationId:
      conversation.id,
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
  "retrieval repository",
  () => {
    it(
      "resolves only a tenant-owned READY conversation document and its active version",
      async () => {
        const tenant =
          await createUser();

        const {
          conversationId,
          documentId,
          activeVersionId,
        } =
          await createReadyDocument(
            tenant.ownerId,
            "Annual Report",
          );

        const target =
          await resolveRetrievalTarget(
            tenant,
            conversationId,
          );

        expect(
          target,
        ).toEqual({
          conversationId,

          documentId,

          documentName:
            "Annual Report",

          activeVersionId,
        });
      },
    );

    it(
      "prevents another tenant from resolving the conversation retrieval target",
      async () => {
        const owner =
          await createUser();

        const attacker =
          await createUser();

        const {
          conversationId,
        } =
          await createReadyDocument(
            owner.ownerId,
            "Private Report",
          );

        await expect(
          resolveRetrievalTarget(
            attacker,
            conversationId,
          ),
        ).rejects.toBeInstanceOf(
          ConversationNotFoundError,
        );
      },
    );

    it(
      "vector search returns only chunks from the tenant-owned active version",
      async () => {
        const tenantA =
          await createUser();

        const tenantB =
          await createUser();

        const documentA =
          await createReadyDocument(
            tenantA.ownerId,
            "Tenant A Report",
          );

        const documentB =
          await createReadyDocument(
            tenantB.ownerId,
            "Tenant B Secret",
          );

        await insertChunk(
          documentA.oldVersionId,
          0,
          1,
          "obsolete revenue evidence",
          embedding(
            0.01,
          ),
        );

        await insertChunk(
          documentA.activeVersionId,
          0,
          2,
          "current revenue evidence for tenant A",
          embedding(
            0.02,
          ),
        );

        await insertChunk(
          documentB.activeVersionId,
          0,
          9,
          "secret revenue evidence for tenant B",
          embedding(
            0.02,
          ),
        );

        const target =
          await resolveRetrievalTarget(
            tenantA,
            documentA.conversationId,
          );

        const results =
          await searchVectorCandidates(
            tenantA,
            target,
            embedding(
              0.02,
            ),
            10,
          );

        expect(
          results,
        ).toHaveLength(
          1,
        );

        expect(
          results[0]
            ?.versionId,
        ).toBe(
          documentA.activeVersionId,
        );

        expect(
          results[0]
            ?.content,
        ).toBe(
          "current revenue evidence for tenant A",
        );

        expect(
          results[0]
            ?.content,
        ).not.toContain(
          "secret",
        );

        expect(
          results[0]
            ?.content,
        ).not.toContain(
          "obsolete",
        );
      },
    );

    it(
      "full-text search returns only active-version evidence for the owning tenant",
      async () => {
        const tenantA =
          await createUser();

        const tenantB =
          await createUser();

        const documentA =
          await createReadyDocument(
            tenantA.ownerId,
            "Tenant A Revenue",
          );

        const documentB =
          await createReadyDocument(
            tenantB.ownerId,
            "Tenant B Revenue",
          );

        await insertChunk(
          documentA.oldVersionId,
          0,
          1,
          "legacy revenue forecast",
          embedding(
            0.01,
          ),
        );

        await insertChunk(
          documentA.activeVersionId,
          0,
          3,
          "current revenue increased significantly",
          embedding(
            0.02,
          ),
        );

        await insertChunk(
          documentB.activeVersionId,
          0,
          7,
          "private revenue details from another tenant",
          embedding(
            0.02,
          ),
        );

        const target =
          await resolveRetrievalTarget(
            tenantA,
            documentA.conversationId,
          );

        const results =
          await searchTextCandidates(
            tenantA,
            target,
            "revenue",
            10,
          );

        expect(
          results,
        ).toHaveLength(
          1,
        );

        expect(
          results[0]
            ?.versionId,
        ).toBe(
          documentA.activeVersionId,
        );

        expect(
          results[0]
            ?.content,
        ).toContain(
          "current revenue",
        );

        expect(
          results[0]
            ?.pageNumber,
        ).toBe(
          3,
        );
      },
    );

    it(
      "returns no vector results when a retrieval target is forged for another tenant",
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
          documentB.activeVersionId,
          0,
          1,
          "private competitor information",
          embedding(
            0.02,
          ),
        );

        const results =
          await searchVectorCandidates(
            tenantA,
            {
              conversationId:
                randomUUID(),

              documentId:
                documentB.documentId,

              documentName:
                "forged",

              activeVersionId:
                documentB.activeVersionId,
            },

            embedding(
              0.02,
            ),

            10,
          );

        expect(
          results,
        ).toEqual(
          [],
        );
      },
    );
  },
);