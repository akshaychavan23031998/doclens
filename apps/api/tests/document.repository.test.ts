import { randomUUID } from "node:crypto";

import {
  DocumentStatus,
  DocumentVersionStatus,
  prisma,
} from "@doclens/database";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  DocumentNotFoundError,
} from "../src/modules/documents/document.errors.js";
import {
  findDocumentVersionForTenant,
  getDocumentForTenant,
} from "../src/modules/documents/document.repository.js";

const userA = randomUUID();
const userB = randomUUID();

const documentA = randomUUID();
const documentB = randomUUID();

const versionA = randomUUID();
const versionB = randomUUID();

const tenantA = {
  ownerId: userA,
};

const tenantB = {
  ownerId: userB,
};

beforeAll(async () => {
  await prisma.userProfile.createMany({
    data: [
      {
        id: userA,
        email: `${userA}@example.com`,
      },

      {
        id: userB,
        email: `${userB}@example.com`,
      },
    ],
  });

  await prisma.document.createMany({
    data: [
      {
        id: documentA,
        ownerId: userA,
        name: "Private User A Document",
        status:
          DocumentStatus.PENDING_UPLOAD,
      },

      {
        id: documentB,
        ownerId: userB,
        name: "Private User B Document",
        status:
          DocumentStatus.PENDING_UPLOAD,
      },
    ],
  });

  await prisma.documentVersion.createMany({
    data: [
      {
        id: versionA,
        documentId: documentA,
        versionNumber: 1,
        originalName: "user-a.pdf",
        storageKey:
          `${userA}/${documentA}/${versionA}/user-a.pdf`,
        mimeType: "application/pdf",
        sizeBytes: BigInt(100),
        checksumSha256:
          "a".repeat(64),
        status:
          DocumentVersionStatus.PENDING_UPLOAD,
      },

      {
        id: versionB,
        documentId: documentB,
        versionNumber: 1,
        originalName: "user-b.pdf",
        storageKey:
          `${userB}/${documentB}/${versionB}/user-b.pdf`,
        mimeType: "application/pdf",
        sizeBytes: BigInt(100),
        checksumSha256:
          "b".repeat(64),
        status:
          DocumentVersionStatus.PENDING_UPLOAD,
      },
    ],
  });
});

afterAll(async () => {
  await prisma.userProfile.deleteMany({
    where: {
      id: {
        in: [
          userA,
          userB,
        ],
      },
    },
  });
});

describe(
  "document repository tenant isolation",
  () => {
    it(
      "prevents one tenant from reading another tenant's document",
      async () => {
        await expect(
          getDocumentForTenant(
            tenantB,
            documentA,
          ),
        ).rejects.toBeInstanceOf(
          DocumentNotFoundError,
        );
      },
    );

    it(
      "prevents one tenant from resolving another tenant's document version",
      async () => {
        await expect(
          findDocumentVersionForTenant(
            tenantB,
            documentA,
            versionA,
          ),
        ).rejects.toBeInstanceOf(
          DocumentNotFoundError,
        );
      },
    );

    it(
      "allows the owning tenant to read its document",
      async () => {
        const document =
          await getDocumentForTenant(
            tenantA,
            documentA,
          );

        expect(document.id).toBe(
          documentA,
        );

        expect(document.ownerId).toBe(
          userA,
        );
      },
    );
  },
);