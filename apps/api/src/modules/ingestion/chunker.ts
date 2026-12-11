import type {
  ExtractedPdfDocument,
} from "../../infrastructure/pdf/pdf-extractor.js";

import type {
  DocumentChunkDraft,
} from "./ingestion.types.js";

const DEFAULT_MAX_CHARS =
  1_800;

const DEFAULT_OVERLAP_CHARS =
  250;

function normalizeWhitespace(
  value: string,
): string {
  return value
    .replace(
      /[ \f\v]+/g,
      " ",
    )
    .replace(
      /\t+/g,
      "\t",
    )
    .replace(
      / *\n */g,
      "\n",
    )
    .replace(
      /\n{3,}/g,
      "\n\n",
    )
    .trim();
}

function estimateTokenCount(
  value: string,
): number {
  return Math.max(
    1,
    Math.ceil(
      value.length /
        4,
    ),
  );
}

function splitOversizedSegment(
  segment: string,
  maxCharacters: number,
): string[] {
  if (
    segment.length <=
    maxCharacters
  ) {
    return [
      segment,
    ];
  }

  const words =
    segment.split(
      /\s+/,
    );

  const parts:
    string[] = [];

  let current = "";

  for (
    const word of words
  ) {
    if (!word) {
      continue;
    }

    const candidate =
      current
        ? `${current} ${word}`
        : word;

    if (
      candidate.length <=
      maxCharacters
    ) {
      current =
        candidate;

      continue;
    }

    if (current) {
      parts.push(
        current,
      );
    }

    if (
      word.length <=
      maxCharacters
    ) {
      current =
        word;

      continue;
    }

    for (
      let offset = 0;
      offset <
      word.length;
      offset +=
        maxCharacters
    ) {
      parts.push(
        word.slice(
          offset,
          offset +
            maxCharacters,
        ),
      );
    }

    current = "";
  }

  if (current) {
    parts.push(
      current,
    );
  }

  return parts;
}

function trailingOverlap(
  value: string,
  overlapCharacters: number,
): string {
  if (
    overlapCharacters <=
      0 ||
    value.length <=
      overlapCharacters
  ) {
    return (
      value.length <=
      overlapCharacters
        ? value
        : ""
    );
  }

  const raw =
    value.slice(
      -overlapCharacters,
    );

  const firstSpace =
    raw.search(
      /\s/,
    );

  if (
    firstSpace ===
    -1
  ) {
    return raw;
  }

  return raw
    .slice(
      firstSpace + 1,
    )
    .trim();
}

function chunkPage(
  pageNumber: number,
  pageText: string,
  startingChunkIndex: number,
  maxCharacters: number,
  overlapCharacters: number,
): DocumentChunkDraft[] {
  const normalized =
    normalizeWhitespace(
      pageText,
    );

  if (!normalized) {
    return [];
  }

  const rawSegments =
    normalized
      .split(
        /\n{2,}/,
      )
      .map(
        (segment) =>
          segment.trim(),
      )
      .filter(Boolean);

  const segments =
    rawSegments.flatMap(
      (segment) =>
        splitOversizedSegment(
          segment,
          maxCharacters,
        ),
    );

  const chunks:
    DocumentChunkDraft[] =
      [];

  let current = "";
  let inheritedOverlap = 0;

  const emit =
    (): void => {
      const content =
        current.trim();

      if (!content) {
        return;
      }

      chunks.push({
        chunkIndex:
          startingChunkIndex +
          chunks.length,

        pageNumber,

        content,

        tokenCount:
          estimateTokenCount(
            content,
          ),

        metadata: {
          source: "pdf",
          pageNumber,
          overlapCharacters:
            inheritedOverlap,
        },
      });

      const overlap =
        trailingOverlap(
          content,
          overlapCharacters,
        );

      current =
        overlap;

      inheritedOverlap =
        overlap.length;
    };

  for (
    const segment of segments
  ) {
    const candidate =
      current
        ? `${current}\n\n${segment}`
        : segment;

    if (
      candidate.length <=
      maxCharacters
    ) {
      current =
        candidate;

      continue;
    }

    emit();

    const afterEmit =
      current
        ? `${current}\n\n${segment}`
        : segment;

    if (
      afterEmit.length <=
      maxCharacters
    ) {
      current =
        afterEmit;

      continue;
    }

    current =
      segment;

    inheritedOverlap =
      0;
  }

  if (current.trim()) {
    chunks.push({
      chunkIndex:
        startingChunkIndex +
        chunks.length,

      pageNumber,

      content:
        current.trim(),

      tokenCount:
        estimateTokenCount(
          current,
        ),

      metadata: {
        source: "pdf",
        pageNumber,
        overlapCharacters:
          inheritedOverlap,
      },
    });
  }

  return chunks;
}

export interface ChunkDocumentOptions {
  maxCharacters?: number;
  overlapCharacters?: number;
}

export function chunkDocument(
  document:
    ExtractedPdfDocument,
  options:
    ChunkDocumentOptions = {},
): DocumentChunkDraft[] {
  const maxCharacters =
    options.maxCharacters ??
    DEFAULT_MAX_CHARS;

  const overlapCharacters =
    options.overlapCharacters ??
    DEFAULT_OVERLAP_CHARS;

  if (
    maxCharacters <
    200
  ) {
    throw new Error(
      "maxCharacters must be at least 200",
    );
  }

  if (
    overlapCharacters <
      0 ||
    overlapCharacters >=
      maxCharacters
  ) {
    throw new Error(
      "overlapCharacters must be non-negative and smaller than maxCharacters",
    );
  }

  const chunks:
    DocumentChunkDraft[] =
      [];

  for (
    const page of document.pages
  ) {
    const pageChunks =
      chunkPage(
        page.pageNumber,
        page.text,
        chunks.length,
        maxCharacters,
        overlapCharacters,
      );

    chunks.push(
      ...pageChunks,
    );
  }

  return chunks;
}