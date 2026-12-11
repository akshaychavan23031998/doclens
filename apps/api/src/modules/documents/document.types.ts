import type {
  CreateDocumentUploadRequest,
  ReplaceDocumentUploadRequest,
} from "@doclens/contracts";

export interface CreateInitialDocumentInput
  extends CreateDocumentUploadRequest {
  documentId: string;
  versionId: string;
  storageKey: string;
}

export interface CreateReplacementVersionInput
  extends ReplaceDocumentUploadRequest {
  versionId: string;
  storageKey: string;
}

export interface StorageObjectInfo {
  sizeBytes: number;
  contentType: string | null;
}

export interface SignedStorageUpload {
  path: string;
  token: string;
  signedUrl: string;
}