import type {
  RagEvaluationFixture,
} from "../../src/modules/evaluation/rag-evaluator.js";

const REVENUE_CHUNK =
  "11111111-1111-4111-8111-111111111111";

const MARGIN_CHUNK =
  "22222222-2222-4222-8222-222222222222";

const TABLE_CHUNK =
  "33333333-3333-4333-8333-333333333333";

const CUSTOMER_CHUNK =
  "44444444-4444-4444-8444-444444444444";

const DISTRACTOR_CHUNK =
  "55555555-5555-4555-8555-555555555555";

export const ragEvaluationFixtures:
  RagEvaluationFixture[] = [
    {
      id:
        "revenue-basic",

      question:
        "What was total revenue?",

      expectedRelevantChunkIds: [
        REVENUE_CHUNK,
      ],

      retrievedChunkIds: [
        DISTRACTOR_CHUNK,
        REVENUE_CHUNK,
        MARGIN_CHUNK,
      ],

      shouldAbstain:
        false,

      actualAbstained:
        false,

      actualAnswer:
        "Total revenue was 120 million.",

      citedChunkIds: [
        REVENUE_CHUNK,
      ],

      evidenceByChunkId: {
        [REVENUE_CHUNK]:
          "Total revenue for the reporting period was 120 million.",

        [MARGIN_CHUNK]:
          "Operating margin reached 18 percent.",

        [DISTRACTOR_CHUNK]:
          "The company opened two new offices.",
      },

      expectedFacts: [
        {
          answerPhrases: [
            "120 million",
          ],

          evidencePhrases: [
            "120 million",
          ],

          supportingChunkIds: [
            REVENUE_CHUNK,
          ],
        },
      ],
    },

    {
      id:
        "margin-basic",

      question:
        "What was the operating margin?",

      expectedRelevantChunkIds: [
        MARGIN_CHUNK,
      ],

      retrievedChunkIds: [
        MARGIN_CHUNK,
        REVENUE_CHUNK,
        DISTRACTOR_CHUNK,
      ],

      shouldAbstain:
        false,

      actualAbstained:
        false,

      actualAnswer:
        "The operating margin was 18 percent.",

      citedChunkIds: [
        MARGIN_CHUNK,
      ],

      evidenceByChunkId: {
        [MARGIN_CHUNK]:
          "Operating margin increased to 18 percent.",

        [REVENUE_CHUNK]:
          "Revenue increased to 120 million.",

        [DISTRACTOR_CHUNK]:
          "The company opened two new offices.",
      },

      expectedFacts: [
        {
          answerPhrases: [
            "18 percent",
            "18%",
          ],

          evidencePhrases: [
            "18 percent",
            "18%",
          ],

          supportingChunkIds: [
            MARGIN_CHUNK,
          ],
        },
      ],
    },

    {
      id:
        "table-india-revenue",

      question:
        "What revenue did India generate?",

      expectedRelevantChunkIds: [
        TABLE_CHUNK,
      ],

      retrievedChunkIds: [
        TABLE_CHUNK,
        CUSTOMER_CHUNK,
        REVENUE_CHUNK,
      ],

      shouldAbstain:
        false,

      actualAbstained:
        false,

      actualAnswer:
        "India generated 120 million in revenue.",

      citedChunkIds: [
        TABLE_CHUNK,
      ],

      evidenceByChunkId: {
        [TABLE_CHUNK]: [
          "Region\tRevenue\tGrowth",
          "India\t120 million\t18 percent",
          "Europe\t95 million\t11 percent",
        ].join(
          "\n",
        ),

        [CUSTOMER_CHUNK]:
          "The customer base grew by 22 percent.",

        [REVENUE_CHUNK]:
          "Total global revenue was 355 million.",
      },

      expectedFacts: [
        {
          answerPhrases: [
            "India generated 120 million",
            "India 120 million",
            "120 million",
          ],

          evidencePhrases: [
            "India 120 million 18 percent",
            "India\t120 million\t18 percent",
          ],

          supportingChunkIds: [
            TABLE_CHUNK,
          ],
        },
      ],
    },

    {
      id:
        "multi-fact-performance",

      question:
        "Summarize revenue and operating margin.",

      expectedRelevantChunkIds: [
        REVENUE_CHUNK,
        MARGIN_CHUNK,
      ],

      retrievedChunkIds: [
        REVENUE_CHUNK,
        MARGIN_CHUNK,
        DISTRACTOR_CHUNK,
      ],

      shouldAbstain:
        false,

      actualAbstained:
        false,

      actualAnswer:
        "Revenue was 120 million and operating margin was 18 percent.",

      citedChunkIds: [
        REVENUE_CHUNK,
        MARGIN_CHUNK,
      ],

      evidenceByChunkId: {
        [REVENUE_CHUNK]:
          "Revenue for the period was 120 million.",

        [MARGIN_CHUNK]:
          "Operating margin was 18 percent.",

        [DISTRACTOR_CHUNK]:
          "Employee headcount increased during the year.",
      },

      expectedFacts: [
        {
          answerPhrases: [
            "120 million",
          ],

          evidencePhrases: [
            "120 million",
          ],

          supportingChunkIds: [
            REVENUE_CHUNK,
          ],
        },

        {
          answerPhrases: [
            "18 percent",
            "18%",
          ],

          evidencePhrases: [
            "18 percent",
            "18%",
          ],

          supportingChunkIds: [
            MARGIN_CHUNK,
          ],
        },
      ],
    },

    {
      id:
        "unsupported-founder-food",

      question:
        "What is the founder's favorite food?",

      expectedRelevantChunkIds:
        [],

      retrievedChunkIds: [
        DISTRACTOR_CHUNK,
      ],

      shouldAbstain:
        true,

      actualAbstained:
        true,

      actualAnswer:
        "I couldn't find enough evidence in the active document to answer that reliably.",

      citedChunkIds:
        [],

      evidenceByChunkId: {
        [DISTRACTOR_CHUNK]:
          "The company opened two new offices.",
      },

      expectedFacts:
        [],
    },

    {
      id:
        "unsupported-future-prediction",

      question:
        "What will revenue be five years from now?",

      expectedRelevantChunkIds:
        [],

      retrievedChunkIds: [
        REVENUE_CHUNK,
      ],

      shouldAbstain:
        true,

      actualAbstained:
        true,

      actualAnswer:
        "I couldn't find enough evidence in the active document to answer that reliably.",

      citedChunkIds:
        [],

      evidenceByChunkId: {
        [REVENUE_CHUNK]:
          "Historical revenue for the reporting period was 120 million.",
      },

      expectedFacts:
        [],
    },
  ];