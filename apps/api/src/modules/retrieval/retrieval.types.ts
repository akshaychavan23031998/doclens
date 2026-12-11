export interface RetrievalTarget {
  conversationId: string;

  documentId: string;
  documentName: string;

  activeVersionId: string;
}

export interface RetrievalCandidate {
  chunkId: string;
  versionId: string;

  chunkIndex: number;
  pageNumber: number;

  content: string;
  tokenCount: number | null;

  score: number;
}

export interface RetrievalCandidateSets {
  target: RetrievalTarget;

  vectorCandidates:
    RetrievalCandidate[];

  textCandidates:
    RetrievalCandidate[];
}

export interface HybridRetrievalCandidate {
  chunkId: string;
  versionId: string;

  chunkIndex: number;
  pageNumber: number;

  content: string;
  tokenCount: number | null;

  vectorScore:
    | number
    | null;

  textScore:
    | number
    | null;

  vectorRank:
    | number
    | null;

  textRank:
    | number
    | null;

  hybridScore: number;
}

export interface SelectedEvidence {
  chunkId: string;
  versionId: string;

  chunkIndex: number;
  pageNumber: number;

  content: string;

  vectorScore:
    | number
    | null;

  textScore:
    | number
    | null;

  hybridScore: number;
}

export interface RetrievalEvidenceResult {
  target: RetrievalTarget;

  rankedCandidates:
    HybridRetrievalCandidate[];

  evidence:
    SelectedEvidence[];

  hasSufficientEvidence:
    boolean;
}