import type {
  Request,
  Response,
} from "express";

import {
  createDocumentUploadRequestSchema,
  documentListQuerySchema,
  replaceDocumentUploadRequestSchema,
  uuidSchema,
} from "@doclens/contracts";

import type {
  TenantContext,
} from "../../lib/tenant-context.js";
import { AppError } from "../../middleware/error-handler.js";
import {
  DocumentNotFoundError,
  DocumentStorageError,
  DocumentUploadVerificationError,
  DocumentVersionNotFoundError,
  InvalidDocumentStateError,
} from "./document.errors.js";
import {
  documentService,
  type DocumentService,
} from "./document.service.js";

function getTenant(
  res: Response,
): TenantContext {
  return res.locals[
    "tenant"
  ] as TenantContext;
}

function validationError(
  details: unknown,
): AppError {
  return new AppError(
    400,
    "VALIDATION_ERROR",
    "Request validation failed",
    details,
  );
}

function mapDocumentError(
  error: unknown,
): never {
  if (
    error instanceof DocumentNotFoundError ||
    error instanceof
      DocumentVersionNotFoundError
  ) {
    throw new AppError(
      404,
      "DOCUMENT_NOT_FOUND",
      "Document not found",
    );
  }

  if (
    error instanceof
    InvalidDocumentStateError
  ) {
    throw new AppError(
      409,
      "INVALID_DOCUMENT_STATE",
      error.message,
    );
  }

  if (
    error instanceof
    DocumentUploadVerificationError
  ) {
    throw new AppError(
      422,
      "UPLOAD_VERIFICATION_FAILED",
      error.message,
    );
  }

  if (
    error instanceof DocumentStorageError
  ) {
    throw new AppError(
      502,
      "STORAGE_ERROR",
      error.message,
    );
  }

  throw error;
}

export class DocumentController {
  public constructor(
    private readonly service:
      DocumentService = documentService,
  ) {}

  public createUploadRequest = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      createDocumentUploadRequestSchema.safeParse(
        req.body,
      );

    if (!parsed.success) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    try {
      const result =
        await this.service.createUploadRequest(
          getTenant(res),
          parsed.data,
        );

      res.status(201).json({
        data: result,
      });
    } catch (error) {
      mapDocumentError(error);
    }
  };

  public createReplacementUploadRequest =
    async (
      req: Request,
      res: Response,
    ): Promise<void> => {
      const documentId =
        uuidSchema.safeParse(
          req.params["documentId"],
        );

      const body =
        replaceDocumentUploadRequestSchema.safeParse(
          req.body,
        );

      if (
        !documentId.success ||
        !body.success
      ) {
        throw validationError({
          documentId:
            documentId.success
              ? undefined
              : documentId.error.flatten(),

          body:
            body.success
              ? undefined
              : body.error.flatten(),
        });
      }

      try {
        const result =
          await this.service
            .createReplacementUploadRequest(
              getTenant(res),
              documentId.data,
              body.data,
            );

        res.status(201).json({
          data: result,
        });
      } catch (error) {
        mapDocumentError(error);
      }
    };

  public confirmUpload = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const documentId =
      uuidSchema.safeParse(
        req.params["documentId"],
      );

    const versionId =
      uuidSchema.safeParse(
        req.params["versionId"],
      );

    if (
      !documentId.success ||
      !versionId.success
    ) {
      throw validationError({
        documentId:
          documentId.success
            ? undefined
            : documentId.error.flatten(),

        versionId:
          versionId.success
            ? undefined
            : versionId.error.flatten(),
      });
    }

    try {
      const document =
        await this.service.confirmUpload(
          getTenant(res),
          documentId.data,
          versionId.data,
        );

      res.status(200).json({
        data: document,
      });
    } catch (error) {
      mapDocumentError(error);
    }
  };

  public listDocuments = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      documentListQuerySchema.safeParse(
        req.query,
      );

    if (!parsed.success) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    const result =
      await this.service.listDocuments(
        getTenant(res),
        parsed.data,
      );

    res.status(200).json(result);
  };

  public getDocument = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      uuidSchema.safeParse(
        req.params["documentId"],
      );

    if (!parsed.success) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    try {
      const document =
        await this.service.getDocument(
          getTenant(res),
          parsed.data,
        );

      res.status(200).json({
        data: document,
      });
    } catch (error) {
      mapDocumentError(error);
    }
  };

  public deleteDocument = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const parsed =
      uuidSchema.safeParse(
        req.params["documentId"],
      );

    if (!parsed.success) {
      throw validationError(
        parsed.error.flatten(),
      );
    }

    try {
      await this.service.deleteDocument(
        getTenant(res),
        parsed.data,
      );

      res.status(204).send();
    } catch (error) {
      mapDocumentError(error);
    }
  };
}

export const documentController =
  new DocumentController();