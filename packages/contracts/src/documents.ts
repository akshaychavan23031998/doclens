import { z } from "zod";

import {
  isoDateTimeSchema,
  paginationQuerySchema,
  uuidSchema,
} from "./common.js";

export const MAX_DOCUMENT_SIZE_BYTES =
  25 * 1024 * 1024;

export const documentStatusSchema = z.enum([
  "PENDING_UPLOAD",
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
  "DELETING",
  "DELETED",
]);

export const documentVersionStatusSchema = z.enum([
  "PENDING_UPLOAD",
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
  "SUPERSEDED",
  "DELETING",
  "DELETED",
]);

export const sha256Schema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{64}$/,
    "checksumSha256 must be a 64-character SHA-256 hex string",
  )
  .transform((value) => value.toLowerCase());

export const createDocumentUploadRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120),

    originalName: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .refine(
        (value) =>
          value.toLowerCase().endsWith(".pdf"),
        "Only PDF files are supported",
      ),

    mimeType: z.literal("application/pdf"),

    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(MAX_DOCUMENT_SIZE_BYTES),

    checksumSha256: sha256Schema,
  })
  .strict();

export const replaceDocumentUploadRequestSchema =
  createDocumentUploadRequestSchema.omit({
    name: true,
  });

export const documentVersionSchema = z
  .object({
    id: uuidSchema,
    versionNumber: z.number().int().positive(),
    originalName: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    checksumSha256: z.string(),
    status: documentVersionStatusSchema,
    pageCount: z.number().int().positive().nullable(),
    createdAt: isoDateTimeSchema,
    activatedAt: isoDateTimeSchema.nullable(),
  })
  .strict();

export const documentSchema = z
  .object({
    id: uuidSchema,
    name: z.string(),
    status: documentStatusSchema,
    activeVersionId: uuidSchema.nullable(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    versions: z.array(documentVersionSchema),
  })
  .strict();

export const signedUploadSchema = z
  .object({
    bucket: z.string(),
    path: z.string(),
    token: z.string(),
    signedUrl: z.string().url(),
    expiresInSeconds: z.number().int().positive(),
  })
  .strict();

export const createDocumentUploadResponseSchema =
  z
    .object({
      data: z.object({
        document: documentSchema,
        upload: signedUploadSchema,
      }),
    })
    .strict();

export const documentResponseSchema = z
  .object({
    data: documentSchema,
  })
  .strict();

export const documentListQuerySchema =
  paginationQuerySchema;

export const documentListResponseSchema = z
  .object({
    data: z.array(documentSchema),

    pagination: z
      .object({
        page: z.number().int().positive(),
        limit: z.number().int().positive(),
        total: z.number().int().nonnegative(),
        totalPages: z.number().int().nonnegative(),
      })
      .strict(),
  })
  .strict();

export type CreateDocumentUploadRequest =
  z.infer<
    typeof createDocumentUploadRequestSchema
  >;

export type ReplaceDocumentUploadRequest =
  z.infer<
    typeof replaceDocumentUploadRequestSchema
  >;

export type DocumentDto =
  z.infer<typeof documentSchema>;

export type DocumentVersionDto =
  z.infer<typeof documentVersionSchema>;

export type SignedUpload =
  z.infer<typeof signedUploadSchema>;

export type DocumentListQuery =
  z.infer<typeof documentListQuerySchema>;