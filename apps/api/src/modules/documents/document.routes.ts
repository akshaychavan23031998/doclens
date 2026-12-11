import { Router } from "express";

import {
  mutationRateLimiter,
} from "../../middleware/rate-limit.js";
import {
  authMiddleware,
} from "../auth/auth.middleware.js";
import {
  documentController,
} from "./document.controller.js";

export const documentRouter =
  Router();

documentRouter.use(
  authMiddleware,
);

documentRouter.post(
  "/upload-requests",
  mutationRateLimiter,
  documentController
    .createUploadRequest,
);

documentRouter.get(
  "/",
  documentController
    .listDocuments,
);

documentRouter.get(
  "/:documentId",
  documentController
    .getDocument,
);

documentRouter.post(
  "/:documentId/versions/upload-requests",
  mutationRateLimiter,
  documentController
    .createReplacementUploadRequest,
);

documentRouter.post(
  "/:documentId/versions/:versionId/confirm-upload",
  mutationRateLimiter,
  documentController
    .confirmUpload,
);

documentRouter.delete(
  "/:documentId",
  mutationRateLimiter,
  documentController
    .deleteDocument,
);