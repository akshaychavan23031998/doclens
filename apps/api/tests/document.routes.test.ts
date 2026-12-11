import express from "express";
import request from "supertest";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  errorHandler,
} from "../src/middleware/error-handler.js";
import {
  requestIdMiddleware,
} from "../src/middleware/request-id.js";
import {
  DocumentController,
} from "../src/modules/documents/document.controller.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

function createTestApp() {
  const service = {
    createUploadRequest: vi.fn(),
    createReplacementUploadRequest:
      vi.fn(),
    confirmUpload: vi.fn(),
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
    deleteDocument: vi.fn(),
  };

  const controller =
    new DocumentController(
      service as never,
    );

  const app = express();

  app.use(express.json());
  app.use(requestIdMiddleware);

  app.use((_req, res, next) => {
    res.locals["tenant"] = tenant;
    next();
  });

  app.post(
    "/documents/upload-requests",
    controller.createUploadRequest,
  );

  app.get(
    "/documents/:documentId",
    controller.getDocument,
  );

  app.use(errorHandler);

  return {
    app,
    service,
  };
}

describe("document routes", () => {
  it(
    "rejects non-PDF upload metadata",
    async () => {
      const { app, service } =
        createTestApp();

      const response =
        await request(app)
          .post(
            "/documents/upload-requests",
          )
          .send({
            name: "Notes",
            originalName: "notes.txt",
            mimeType: "text/plain",
            sizeBytes: 100,
            checksumSha256:
              "a".repeat(64),
          });

      expect(response.status).toBe(400);

      expect(response.body).toMatchObject({
        error: {
          code: "VALIDATION_ERROR",
        },
      });

      expect(
        service.createUploadRequest,
      ).not.toHaveBeenCalled();
    },
  );

  it(
    "rejects files above the configured maximum",
    async () => {
      const { app } =
        createTestApp();

      const response =
        await request(app)
          .post(
            "/documents/upload-requests",
          )
          .send({
            name: "Huge PDF",
            originalName: "huge.pdf",
            mimeType:
              "application/pdf",
            sizeBytes:
              26 * 1024 * 1024,
            checksumSha256:
              "a".repeat(64),
          });

      expect(response.status).toBe(400);
    },
  );

  it(
    "rejects malformed document IDs",
    async () => {
      const { app, service } =
        createTestApp();

      const response =
        await request(app).get(
          "/documents/not-a-uuid",
        );

      expect(response.status).toBe(400);

      expect(
        service.getDocument,
      ).not.toHaveBeenCalled();
    },
  );
});