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
} from "./document.errors.js";
import type {
  CreateInitialDocumentInput,
  CreateReplacementVersionInput,
} from "./document.types.js";

const documentInclude = {
  versions: {
    orderBy: {
      versionNumber: "desc" as const,
    },
  },
};

export async function createInitialDocument(
  tenant: TenantContext,
  input: CreateInitialDocumentInput,
) {
  return prisma.$transaction(async (tx) => {
    await tx.document.create({
      data: {
        id: input.documentId,
        ownerId: tenant.ownerId,
        name: input.name,
        status:
          DocumentStatus.PENDING_UPLOAD,
      },
    });

    await tx.documentVersion.create({
      data: {
        id: input.versionId,
        documentId: input.documentId,
        versionNumber: 1,
        originalName: input.originalName,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        checksumSha256:
          input.checksumSha256,
        status:
          DocumentVersionStatus.PENDING_UPLOAD,
      },
    });

    return tx.document.findUniqueOrThrow({
      where: {
        id: input.documentId,
      },
      include: documentInclude,
    });
  });
}

export async function removeInitialDocument(
  tenant: TenantContext,
  documentId: string,
): Promise<void> {
  await prisma.document.deleteMany({
    where: {
      id: documentId,
      ...tenantWhere(tenant),
      activeVersionId: null,
    },
  });
}

export async function createReplacementVersion(
  tenant: TenantContext,
  documentId: string,
  input: CreateReplacementVersionInput,
) {
  return prisma.$transaction(async (tx) => {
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
      });

    if (!document) {
      throw new DocumentNotFoundError();
    }

    const latest =
      await tx.documentVersion.findFirst({
        where: {
          documentId,
        },
        orderBy: {
          versionNumber: "desc",
        },
        select: {
          versionNumber: true,
        },
      });

    const versionNumber =
      (latest?.versionNumber ?? 0) + 1;

    await tx.documentVersion.create({
      data: {
        id: input.versionId,
        documentId,
        versionNumber,
        originalName: input.originalName,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        checksumSha256:
          input.checksumSha256,
        status:
          DocumentVersionStatus.PENDING_UPLOAD,
      },
    });

    return tx.document.findFirstOrThrow({
      where: {
        id: documentId,
        ...tenantWhere(tenant),
      },
      include: documentInclude,
    });
  });
}

export async function removePendingReplacementVersion(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
): Promise<void> {
  const document =
    await prisma.document.findFirst({
      where: {
        id: documentId,
        ...tenantWhere(tenant),
      },
      select: {
        id: true,
      },
    });

  if (!document) {
    return;
  }

  await prisma.documentVersion.deleteMany({
    where: {
      id: versionId,
      documentId,
      status:
        DocumentVersionStatus.PENDING_UPLOAD,
    },
  });
}

export async function findDocumentVersionForTenant(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
) {
  const document =
    await prisma.document.findFirst({
      where: {
        id: documentId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: {
        id: true,
        activeVersionId: true,
        status: true,
      },
    });

  if (!document) {
    throw new DocumentNotFoundError();
  }

  const version =
    await prisma.documentVersion.findFirst({
      where: {
        id: versionId,
        documentId,
        deletedAt: null,
      },
    });

  if (!version) {
    throw new DocumentVersionNotFoundError();
  }

  return {
    document,
    version,
  };
}

export async function confirmVersionUploaded(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
) {
  return prisma.$transaction(async (tx) => {
    const document =
      await tx.document.findFirst({
        where: {
          id: documentId,
          ...tenantWhere(tenant),
          deletedAt: null,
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
      DocumentVersionStatus.PENDING_UPLOAD
    ) {
      throw new InvalidDocumentStateError(
        "Only a pending upload can be confirmed",
      );
    }

    await tx.documentVersion.update({
      where: {
        id: versionId,
      },
      data: {
        status:
          DocumentVersionStatus.UPLOADED,
      },
    });

    if (!document.activeVersionId) {
      await tx.document.update({
        where: {
          id: documentId,
        },
        data: {
          status: DocumentStatus.UPLOADED,
        },
      });
    }

    return tx.document.findFirstOrThrow({
      where: {
        id: documentId,
        ...tenantWhere(tenant),
      },
      include: documentInclude,
    });
  });
}

export async function markUploadFailed(
  tenant: TenantContext,
  documentId: string,
  versionId: string,
  reason: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const document =
      await tx.document.findFirst({
        where: {
          id: documentId,
          ...tenantWhere(tenant),
          deletedAt: null,
        },
      });

    if (!document) {
      return;
    }

    await tx.documentVersion.updateMany({
      where: {
        id: versionId,
        documentId,
      },
      data: {
        status:
          DocumentVersionStatus.FAILED,
        processingError: reason,
      },
    });

    if (!document.activeVersionId) {
      await tx.document.update({
        where: {
          id: documentId,
        },
        data: {
          status: DocumentStatus.FAILED,
        },
      });
    }
  });
}

export async function listDocumentsForTenant(
  tenant: TenantContext,
  page: number,
  limit: number,
) {
  const skip = (page - 1) * limit;

  const where = {
    ...tenantWhere(tenant),
    deletedAt: null,
    status: {
      not: DocumentStatus.DELETED,
    },
  };

  const [documents, total] =
    await prisma.$transaction([
      prisma.document.findMany({
        where,
        include: documentInclude,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),

      prisma.document.count({
        where,
      }),
    ]);

  return {
    documents,
    total,
  };
}

export async function getDocumentForTenant(
  tenant: TenantContext,
  documentId: string,
) {
  const document =
    await prisma.document.findFirst({
      where: {
        id: documentId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      include: documentInclude,
    });

  if (!document) {
    throw new DocumentNotFoundError();
  }

  return document;
}

export async function beginDocumentDeletion(
  tenant: TenantContext,
  documentId: string,
) {
  return prisma.$transaction(async (tx) => {
    const document =
      await tx.document.findFirst({
        where: {
          id: documentId,
          ...tenantWhere(tenant),
        },
        include: {
          versions: {
            select: {
              storageKey: true,
            },
          },
        },
      });

    if (!document) {
      throw new DocumentNotFoundError();
    }

    const deletedAt =
      document.deletedAt ?? new Date();

    await tx.document.update({
      where: {
        id: documentId,
      },
      data: {
        status: DocumentStatus.DELETING,
        deletedAt,
      },
    });

    await tx.documentVersion.updateMany({
      where: {
        documentId,
      },
      data: {
        status:
          DocumentVersionStatus.DELETING,
        deletedAt,
      },
    });

    return {
      storageKeys:
        document.versions.map(
          (version) => version.storageKey,
        ),
    };
  });
}

export async function finalizeDocumentDeletion(
  tenant: TenantContext,
  documentId: string,
): Promise<void> {
  await prisma.document.deleteMany({
    where: {
      id: documentId,
      ...tenantWhere(tenant),
      status: DocumentStatus.DELETING,
    },
  });
}