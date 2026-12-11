import type {
  RagEvaluationSummary,
} from "./rag-evaluator.js";

function percentage(
  value: number,
): string {
  return `${(
    value *
    100
  ).toFixed(
    1,
  )}%`;
}

function formatNullableMetric(
  value:
    number | null,
): string {
  if (
    value ===
    null
  ) {
    return "N/A";
  }

  return percentage(
    value,
  );
}

export function createRagEvaluationReport(
  summary:
    RagEvaluationSummary,
  k = 5,
): string {
  const caseRows =
    summary.cases
      .map(
        (
          result,
        ) =>
          [
            `| ${result.id}`,
            formatNullableMetric(
              result.recallAtK,
            ),
            formatNullableMetric(
              result.reciprocalRank,
            ),
            formatNullableMetric(
              result.citationAccuracy,
            ),
            result.abstentionCorrect
              ? "PASS"
              : "FAIL",
            formatNullableMetric(
              result.answerCorrectness,
            ),
            `${formatNullableMetric(
              result.faithfulness,
            )} |`,
          ].join(
            " | ",
          ),
      )
      .join(
        "\n",
      );

  return [
    "# DocLens RAG Evaluation Report",
    "",
    "This report is generated from deterministic offline fixtures.",
    "",
    "No Gemini or other external model is called while producing these metrics.",
    "",
    "## Dataset",
    "",
    `- Total cases: ${summary.caseCount}`,
    `- Answerable cases: ${summary.answerableCaseCount}`,
    `- Expected abstention cases: ${summary.abstentionCaseCount}`,
    "",
    "## Aggregate Metrics",
    "",
    `- Recall@${k}: ${percentage(summary.recallAtK)}`,
    `- MRR: ${percentage(summary.mrr)}`,
    `- Citation accuracy: ${percentage(summary.citationAccuracy)}`,
    `- Abstention accuracy: ${percentage(summary.abstentionAccuracy)}`,
    `- Deterministic answer correctness: ${percentage(summary.answerCorrectness)}`,
    `- Deterministic faithfulness: ${percentage(summary.faithfulness)}`,
    "",
    "## Per-case Results",
    "",
    `| Case | Recall@${k} | RR | Citation accuracy | Abstention | Correctness | Faithfulness |`,
    "| --- | ---: | ---: | ---: | --- | ---: | ---: |",
    caseRows,
    "",
    "## Metric Definitions",
    "",
    `- **Recall@${k}**: fraction of gold relevant chunks found in the first ${k} retrieved chunks.`,
    "- **MRR**: reciprocal rank of the first gold relevant chunk, averaged across answerable retrieval cases.",
    "- **Citation accuracy**: fraction of cited chunk IDs that belong to the gold relevant set for answerable cases.",
    "- **Abstention accuracy**: whether the system answered or abstained exactly when the fixture expected it to.",
    "- **Deterministic answer correctness**: fraction of expected answer facts whose required phrase is present in the answer.",
    "- **Deterministic faithfulness**: fraction of answer facts mentioned by the response that are backed by a cited trusted chunk containing the expected evidence phrase.",
    "",
    "## Important Limitation",
    "",
    "These correctness and faithfulness metrics are deterministic regression checks, not semantic LLM judges.",
    "",
    "They deliberately trade semantic flexibility for repeatability, zero external cost, and stable CI behavior.",
    "",
    "The final Phase 3 live validation complements these offline metrics with a small controlled real-model test.",
  ].join(
    "\n",
  );
}