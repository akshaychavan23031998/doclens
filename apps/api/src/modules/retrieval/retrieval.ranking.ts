import type {
  HybridRetrievalCandidate,
  RetrievalCandidate,
  SelectedEvidence,
} from "./retrieval.types.js";

const RECIPROCAL_RANK_K =
  60;

const VECTOR_WEIGHT =
  1;

const TEXT_WEIGHT =
  1.15;

const MIN_VECTOR_SIMILARITY =
  0.25;

const DEFAULT_MAX_EVIDENCE_CHUNKS =
  6;

const DEFAULT_MAX_EVIDENCE_CHARACTERS =
  9_000;

interface MutableHybridCandidate {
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

function reciprocalRank(
  rank: number,
  weight: number,
): number {
  return (
    weight /
    (
      RECIPROCAL_RANK_K +
      rank
    )
  );
}

function getOrCreateCandidate(
  candidates:
    Map<
      string,
      MutableHybridCandidate
    >,

  candidate:
    RetrievalCandidate,
): MutableHybridCandidate {
  const existing =
    candidates.get(
      candidate.chunkId,
    );

  if (existing) {
    return existing;
  }

  const created:
    MutableHybridCandidate = {
      chunkId:
        candidate.chunkId,

      versionId:
        candidate.versionId,

      chunkIndex:
        candidate.chunkIndex,

      pageNumber:
        candidate.pageNumber,

      content:
        candidate.content,

      tokenCount:
        candidate.tokenCount,

      vectorScore:
        null,

      textScore:
        null,

      vectorRank:
        null,

      textRank:
        null,

      hybridScore:
        0,
    };

  candidates.set(
    candidate.chunkId,
    created,
  );

  return created;
}

export function rankHybridCandidates(
  vectorCandidates:
    RetrievalCandidate[],

  textCandidates:
    RetrievalCandidate[],
): HybridRetrievalCandidate[] {
  const candidates =
    new Map<
      string,
      MutableHybridCandidate
    >();

  vectorCandidates.forEach(
    (
      candidate,
      index,
    ) => {
      const item =
        getOrCreateCandidate(
          candidates,
          candidate,
        );

      const rank =
        index + 1;

      item.vectorScore =
        candidate.score;

      item.vectorRank =
        rank;

      item.hybridScore +=
        reciprocalRank(
          rank,
          VECTOR_WEIGHT,
        );
    },
  );

  textCandidates.forEach(
    (
      candidate,
      index,
    ) => {
      const item =
        getOrCreateCandidate(
          candidates,
          candidate,
        );

      const rank =
        index + 1;

      item.textScore =
        candidate.score;

      item.textRank =
        rank;

      item.hybridScore +=
        reciprocalRank(
          rank,
          TEXT_WEIGHT,
        );
    },
  );

  return [
    ...candidates.values(),
  ].sort(
    (
      left,
      right,
    ) => {
      const scoreDifference =
        right.hybridScore -
        left.hybridScore;

      if (
        scoreDifference !==
        0
      ) {
        return scoreDifference;
      }

      const leftSignals =
        Number(
          left.vectorRank !==
            null,
        ) +
        Number(
          left.textRank !==
            null,
        );

      const rightSignals =
        Number(
          right.vectorRank !==
            null,
        ) +
        Number(
          right.textRank !==
            null,
        );

      if (
        leftSignals !==
        rightSignals
      ) {
        return (
          rightSignals -
          leftSignals
        );
      }

      return (
        left.chunkIndex -
        right.chunkIndex
      );
    },
  );
}

function isEvidenceCandidate(
  candidate:
    HybridRetrievalCandidate,
): boolean {
  /*
   * A lexical FTS match is already evidence that
   * the query terms occur in the persisted source.
   */
  if (
    candidate.textRank !==
    null
  ) {
    return true;
  }

  /*
   * Vector-only evidence must pass a modest
   * semantic-similarity floor.
   *
   * This is intentionally conservative and can
   * later be tuned with Phase 3 evaluation.
   */
  return (
    candidate.vectorScore !==
      null &&
    Number.isFinite(
      candidate.vectorScore,
    ) &&
    candidate.vectorScore >=
      MIN_VECTOR_SIMILARITY
  );
}

export interface SelectEvidenceOptions {
  maxChunks?: number;
  maxCharacters?: number;
}

export function selectEvidence(
  candidates:
    HybridRetrievalCandidate[],

  options:
    SelectEvidenceOptions = {},
): SelectedEvidence[] {
  const maxChunks =
    options.maxChunks ??
    DEFAULT_MAX_EVIDENCE_CHUNKS;

  const maxCharacters =
    options.maxCharacters ??
    DEFAULT_MAX_EVIDENCE_CHARACTERS;

  const selected:
    SelectedEvidence[] = [];

  let usedCharacters =
    0;

  for (
    const candidate of candidates
  ) {
    if (
      selected.length >=
      maxChunks
    ) {
      break;
    }

    if (
      !isEvidenceCandidate(
        candidate,
      )
    ) {
      continue;
    }

    const contentLength =
      candidate.content.length;

    if (
      selected.length >
        0 &&
      usedCharacters +
        contentLength >
        maxCharacters
    ) {
      continue;
    }

    selected.push({
      chunkId:
        candidate.chunkId,

      versionId:
        candidate.versionId,

      chunkIndex:
        candidate.chunkIndex,

      pageNumber:
        candidate.pageNumber,

      content:
        candidate.content,

      vectorScore:
        candidate.vectorScore,

      textScore:
        candidate.textScore,

      hybridScore:
        candidate.hybridScore,
    });

    usedCharacters +=
      contentLength;
  }

  return selected;
}