import { Router } from "express";

import { authMiddleware } from "../auth/auth.middleware.js";
import {
  documentController,
} from "./document.controller.js";

export const documentRouter = Router();

documentRouter.use(authMiddleware);

documentRouter.post(
  "/upload-requests",
  documentController.createUploadRequest,
);

documentRouter.get(
  "/",
  documentController.listDocuments,
);

documentRouter.get(
  "/:documentId",
  documentController.getDocument,
);

documentRouter.post(
  "/:documentId/versions/upload-requests",
  documentController
    .createReplacementUploadRequest,
);

documentRouter.post(
  "/:documentId/versions/:versionId/confirm-upload",
  documentController.confirmUpload,
);

documentRouter.delete(
  "/:documentId",
  documentController.deleteDocument,
);