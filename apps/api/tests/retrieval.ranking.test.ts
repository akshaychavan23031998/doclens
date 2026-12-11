import {
  describe,
  expect,
  it,
} from "vitest";

import {
  rankHybridCandidates,
  selectEvidence,
} from "../src/modules/retrieval/retrieval.ranking.js";

import type {
  RetrievalCandidate,
} from "../src/modules/retrieval/retrieval.types.js";

function candidate(
  input: {
    chunkId: string;
    chunkIndex: number;
    pageNumber: number;
    content: string;
    score: number;
  },
): RetrievalCandidate {
  return {
    chunkId:
      input.chunkId,

    versionId:
      "11111111-1111-4111-8111-111111111111",

    chunkIndex:
      input.chunkIndex,

    pageNumber:
      input.pageNumber,

    content:
      input.content,

    tokenCount:
      20,

    score:
      input.score,
  };
}

describe(
  "hybrid retrieval ranking",
  () => {
    it(
      "boosts a chunk that appears in both vector and text results",
      () => {
        const shared =
          "22222222-2222-4222-8222-222222222222";

        const vectorOnly =
          "33333333-3333-4333-8333-333333333333";

        const textOnly =
          "44444444-4444-4444-8444-444444444444";

        const ranked =
          rankHybridCandidates(
            [
              candidate({
                chunkId:
                  vectorOnly,

                chunkIndex:
                  0,

                pageNumber:
                  1,

                content:
                  "Semantic-only evidence",

                score:
                  0.91,
              }),

              candidate({
                chunkId:
                  shared,

                chunkIndex:
                  1,

                pageNumber:
                  2,

                content:
                  "Shared evidence",

                score:
                  0.82,
              }),
            ],

            [
              candidate({
                chunkId:
                  shared,

                chunkIndex:
                  1,

                pageNumber:
                  2,

                content:
                  "Shared evidence",

                score:
                  0.4,
              }),

              candidate({
                chunkId:
                  textOnly,

                chunkIndex:
                  2,

                pageNumber:
                  3,

                content:
                  "Lexical-only evidence",

                score:
                  0.3,
              }),
            ],
          );

        expect(
          ranked,
        ).toHaveLength(
          3,
        );

        expect(
          ranked[0]
            ?.chunkId,
        ).toBe(
          shared,
        );

        expect(
          ranked[0]
            ?.vectorRank,
        ).toBe(
          2,
        );

        expect(
          ranked[0]
            ?.textRank,
        ).toBe(
          1,
        );
      },
    );

    it(
      "deduplicates the same chunk across retrieval channels",
      () => {
        const id =
          "22222222-2222-4222-8222-222222222222";

        const ranked =
          rankHybridCandidates(
            [
              candidate({
                chunkId:
                  id,

                chunkIndex:
                  0,

                pageNumber:
                  5,

                content:
                  "Revenue was 120 million.",

                score:
                  0.8,
              }),
            ],

            [
              candidate({
                chunkId:
                  id,

                chunkIndex:
                  0,

                pageNumber:
                  5,

                content:
                  "Revenue was 120 million.",

                score:
                  0.5,
              }),
            ],
          );

        expect(
          ranked,
        ).toHaveLength(
          1,
        );

        expect(
          ranked[0]
            ?.vectorScore,
        ).toBe(
          0.8,
        );

        expect(
          ranked[0]
            ?.textScore,
        ).toBe(
          0.5,
        );
      },
    );

    it(
      "rejects weak vector-only evidence",
      () => {
        const ranked =
          rankHybridCandidates(
            [
              candidate({
                chunkId:
                  "22222222-2222-4222-8222-222222222222",

                chunkIndex:
                  0,

                pageNumber:
                  1,

                content:
                  "Weak semantic candidate",

                score:
                  0.1,
              }),
            ],
            [],
          );

        const evidence =
          selectEvidence(
            ranked,
          );

        expect(
          evidence,
        ).toEqual(
          [],
        );
      },
    );

    it(
      "accepts lexical evidence even when semantic similarity is weak",
      () => {
        const id =
          "22222222-2222-4222-8222-222222222222";

        const ranked =
          rankHybridCandidates(
            [
              candidate({
                chunkId:
                  id,

                chunkIndex:
                  0,

                pageNumber:
                  8,

                content:
                  "Operating margin was 18 percent.",

                score:
                  0.1,
              }),
            ],

            [
              candidate({
                chunkId:
                  id,

                chunkIndex:
                  0,

                pageNumber:
                  8,

                content:
                  "Operating margin was 18 percent.",

                score:
                  0.45,
              }),
            ],
          );

        const evidence =
          selectEvidence(
            ranked,
          );

        expect(
          evidence,
        ).toHaveLength(
          1,
        );

        expect(
          evidence[0]
            ?.pageNumber,
        ).toBe(
          8,
        );
      },
    );

    it(
      "respects evidence count and character budgets",
      () => {
        const ranked =
          rankHybridCandidates(
            [],
            [
              candidate({
                chunkId:
                  "22222222-2222-4222-8222-222222222222",

                chunkIndex:
                  0,

                pageNumber:
                  1,

                content:
                  "A".repeat(
                    100,
                  ),

                score:
                  0.5,
              }),

              candidate({
                chunkId:
                  "33333333-3333-4333-8333-333333333333",

                chunkIndex:
                  1,

                pageNumber:
                  2,

                content:
                  "B".repeat(
                    100,
                  ),

                score:
                  0.4,
              }),

              candidate({
                chunkId:
                  "44444444-4444-4444-8444-444444444444",

                chunkIndex:
                  2,

                pageNumber:
                  3,

                content:
                  "C".repeat(
                    100,
                  ),

                score:
                  0.3,
              }),
            ],
          );

        const evidence =
          selectEvidence(
            ranked,
            {
              maxChunks:
                2,

              maxCharacters:
                200,
            },
          );

        expect(
          evidence,
        ).toHaveLength(
          2,
        );
      },
    );
  },
);