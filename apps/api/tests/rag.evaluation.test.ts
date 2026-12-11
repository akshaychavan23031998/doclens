import {
  describe,
  expect,
  it,
} from "vitest";

import {
  calculateAnswerCorrectness,
  calculateCitationAccuracy,
  calculateFaithfulness,
  calculateRecallAtK,
  calculateReciprocalRank,
  evaluateRagFixtures,
} from "../src/modules/evaluation/rag-evaluator.js";

import {
  createRagEvaluationReport,
} from "../src/modules/evaluation/rag-evaluation-report.js";

import {
  ragEvaluationFixtures,
} from "./fixtures/rag-evaluation.fixtures.js";

describe(
  "RAG evaluation harness",
  () => {
    it(
      "calculates Recall@K deterministically",
      () => {
        expect(
          calculateRecallAtK(
            [
              "a",
              "b",
            ],
            [
              "x",
              "a",
              "y",
              "b",
            ],
            3,
          ),
        ).toBe(
          0.5,
        );

        expect(
          calculateRecallAtK(
            [
              "a",
              "b",
            ],
            [
              "x",
              "a",
              "y",
              "b",
            ],
            4,
          ),
        ).toBe(
          1,
        );
      },
    );

    it(
      "calculates reciprocal rank from the first relevant result",
      () => {
        expect(
          calculateReciprocalRank(
            [
              "relevant",
            ],
            [
              "noise-1",
              "noise-2",
              "relevant",
            ],
          ),
        ).toBeCloseTo(
          1 /
          3,
        );

        expect(
          calculateReciprocalRank(
            [
              "missing",
            ],
            [
              "a",
              "b",
            ],
          ),
        ).toBe(
          0,
        );
      },
    );

    it(
      "scores fabricated citations as inaccurate",
      () => {
        const fixture =
          ragEvaluationFixtures[0]!;

        expect(
          calculateCitationAccuracy({
            ...fixture,

            citedChunkIds: [
              "99999999-9999-4999-8999-999999999999",
            ],
          }),
        ).toBe(
          0,
        );
      },
    );

    it(
      "scores partially complete answers below perfect correctness",
      () => {
        const fixture =
          ragEvaluationFixtures.find(
            (
              candidate,
            ) =>
              candidate.id ===
              "multi-fact-performance",
          )!;

        expect(
          calculateAnswerCorrectness({
            ...fixture,

            actualAnswer:
              "Revenue was 120 million.",
          }),
        ).toBe(
          0.5,
        );
      },
    );

    it(
      "scores a cited but unsupported fact as unfaithful",
      () => {
        const fixture =
          ragEvaluationFixtures[0]!;

        expect(
          calculateFaithfulness({
            ...fixture,

            citedChunkIds: [
              "55555555-5555-4555-8555-555555555555",
            ],

            actualAnswer:
              "Total revenue was 120 million.",
          }),
        ).toBe(
          0,
        );
      },
    );

    it(
      "produces perfect citation and grounding scores for the golden fixtures",
      () => {
        const summary =
          evaluateRagFixtures(
            ragEvaluationFixtures,
            5,
          );

        expect(
          summary.caseCount,
        ).toBe(
          6,
        );

        expect(
          summary.answerableCaseCount,
        ).toBe(
          4,
        );

        expect(
          summary.abstentionCaseCount,
        ).toBe(
          2,
        );

        expect(
          summary.recallAtK,
        ).toBe(
          1,
        );

        /*
         * One fixture intentionally puts the
         * relevant revenue chunk at rank 2.
         *
         * MRR therefore should be below 1 even
         * though Recall@5 remains perfect.
         */
        expect(
          summary.mrr,
        ).toBeGreaterThan(
          0.8,
        );

        expect(
          summary.mrr,
        ).toBeLessThan(
          1,
        );

        expect(
          summary.citationAccuracy,
        ).toBe(
          1,
        );

        expect(
          summary.abstentionAccuracy,
        ).toBe(
          1,
        );

        expect(
          summary.answerCorrectness,
        ).toBe(
          1,
        );

        expect(
          summary.faithfulness,
        ).toBe(
          1,
        );
      },
    );

    it(
      "creates a readable markdown evaluation report",
      () => {
        const summary =
          evaluateRagFixtures(
            ragEvaluationFixtures,
            5,
          );

        const report =
          createRagEvaluationReport(
            summary,
            5,
          );

        expect(
          report,
        ).toContain(
          "# DocLens RAG Evaluation Report",
        );

        expect(
          report,
        ).toContain(
          "Recall@5: 100.0%",
        );

        expect(
          report,
        ).toContain(
          "Citation accuracy: 100.0%",
        );

        expect(
          report,
        ).toContain(
          "Abstention accuracy: 100.0%",
        );

        expect(
          report,
        ).toContain(
          "Deterministic answer correctness: 100.0%",
        );

        expect(
          report,
        ).toContain(
          "Deterministic faithfulness: 100.0%",
        );

        expect(
          report,
        ).toContain(
          "table-india-revenue",
        );

        expect(
          report,
        ).toContain(
          "unsupported-founder-food",
        );
      },
    );
  },
);