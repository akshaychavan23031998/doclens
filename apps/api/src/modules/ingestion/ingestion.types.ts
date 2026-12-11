export interface DocumentChunkDraft {
  chunkIndex: number;
  pageNumber: number;
  content: string;
  tokenCount: number;

  metadata: {
    source: "pdf";
    pageNumber: number;
    overlapCharacters: number;
  };
}

export interface EmbeddedDocumentChunk
  extends DocumentChunkDraft {
  embedding: number[];
}

export interface IngestionTarget {
  documentId: string;
  versionId: string;

  documentName: string;
  originalName: string;

  storageKey: string;
  checksumSha256: string;

  processingToken: string;
}