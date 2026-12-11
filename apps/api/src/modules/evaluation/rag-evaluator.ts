export interface GroundedFactExpectation {
  /*
   * At least one phrase must appear in the
   * generated answer for this expected fact.
   */
  answerPhrases:
    string[];

  /*
   * At least one of these phrases must exist
   * in a trusted supporting evidence chunk.
   */
  evidencePhrases:
    string[];

  /*
   * Chunk IDs that are allowed to support
   * this fact.
   */
  supportingChunkIds:
    string[];
}

export interface RagEvaluationFixture {
  id:
    string;

  question:
    string;

  /*
   * Gold-standard chunks that contain the
   * information required to answer.
   *
   * Empty for intentionally unanswerable cases.
   */
  expectedRelevantChunkIds:
    string[];

  /*
   * Ranked retrieval result from best to worst.
   */
  retrievedChunkIds:
    string[];

  /*
   * Expected product behavior.
   */
  shouldAbstain:
    boolean;

  /*
   * Observed/model output represented in a
   * deterministic fixture.
   */
  actualAbstained:
    boolean;

  actualAnswer:
    string;

  citedChunkIds:
    string[];

  /*
   * Trusted persisted evidence by chunk ID.
   */
  evidenceByChunkId:
    Record<
      string,
      string
    >;

  expectedFacts:
    GroundedFactExpectation[];
}

export interface RagCaseEvaluation {
  id:
    string;

  recallAtK:
    number | null;

  reciprocalRank:
    number | null;

  citationAccuracy:
    number | null;

  abstentionCorrect:
    boolean;

  answerCorrectness:
    number | null;

  faithfulness:
    number | null;
}

export interface RagEvaluationSummary {
  caseCount:
    number;

  answerableCaseCount:
    number;

  abstentionCaseCount:
    number;

  recallAtK:
    number;

  mrr:
    number;

  citationAccuracy:
    number;

  abstentionAccuracy:
    number;

  answerCorrectness:
    number;

  faithfulness:
    number;

  cases:
    RagCaseEvaluation[];
}

function normalizeText(
  value: string,
): string {
  return value
    .toLowerCase()
    .replace(
      /[^\p{L}\p{N}%]+/gu,
      " ",
    )
    .replace(
      /\s+/g,
      " ",
    )
    .trim();
}

function containsPhrase(
  text: string,
  phrase: string,
): boolean {
  const normalizedText =
    normalizeText(
      text,
    );

  const normalizedPhrase =
    normalizeText(
      phrase,
    );

  return (
    normalizedPhrase.length >
      0 &&
    normalizedText.includes(
      normalizedPhrase,
    )
  );
}

function average(
  values: number[],
): number {
  if (
    values.length ===
    0
  ) {
    return 0;
  }

  return (
    values.reduce(
      (
        total,
        value,
      ) =>
        total +
        value,
      0,
    ) /
    values.length
  );
}

export function calculateRecallAtK(
  relevantChunkIds:
    string[],
  retrievedChunkIds:
    string[],
  k:
    number,
): number | null {
  if (
    relevantChunkIds.length ===
    0
  ) {
    return null;
  }

  if (
    k <= 0
  ) {
    return 0;
  }

  const relevant =
    new Set(
      relevantChunkIds,
    );

  const retrievedRelevant =
    new Set(
      retrievedChunkIds
        .slice(
          0,
          k,
        )
        .filter(
          (
            chunkId,
          ) =>
            relevant.has(
              chunkId,
            ),
        ),
    );

  return (
    retrievedRelevant.size /
    relevant.size
  );
}

export function calculateReciprocalRank(
  relevantChunkIds:
    string[],
  retrievedChunkIds:
    string[],
): number | null {
  if (
    relevantChunkIds.length ===
    0
  ) {
    return null;
  }

  const relevant =
    new Set(
      relevantChunkIds,
    );

  const firstRelevantIndex =
    retrievedChunkIds.findIndex(
      (
        chunkId,
      ) =>
        relevant.has(
          chunkId,
        ),
    );

  if (
    firstRelevantIndex ===
    -1
  ) {
    return 0;
  }

  return (
    1 /
    (
      firstRelevantIndex +
      1
    )
  );
}

export function calculateCitationAccuracy(
  fixture:
    RagEvaluationFixture,
): number | null {
  /*
   * Citation accuracy is evaluated only for
   * answerable questions.
   *
   * Abstentions are measured separately.
   */
  if (
    fixture.shouldAbstain
  ) {
    return null;
  }

  if (
    fixture.citedChunkIds.length ===
    0
  ) {
    return 0;
  }

  const relevant =
    new Set(
      fixture
        .expectedRelevantChunkIds,
    );

  const correctCitationCount =
    fixture.citedChunkIds
      .filter(
        (
          chunkId,
        ) =>
          relevant.has(
            chunkId,
          ),
      )
      .length;

  return (
    correctCitationCount /
    fixture.citedChunkIds.length
  );
}

export function calculateAnswerCorrectness(
  fixture:
    RagEvaluationFixture,
): number | null {
  if (
    fixture.shouldAbstain
  ) {
    return null;
  }

  if (
    fixture.actualAbstained
  ) {
    return 0;
  }

  if (
    fixture.expectedFacts.length ===
    0
  ) {
    return 1;
  }

  let matchedFacts =
    0;

  for (
    const fact of fixture.expectedFacts
  ) {
    const matched =
      fact.answerPhrases.some(
        (
          phrase,
        ) =>
          containsPhrase(
            fixture.actualAnswer,
            phrase,
          ),
      );

    if (
      matched
    ) {
      matchedFacts +=
        1;
    }
  }

  return (
    matchedFacts /
    fixture.expectedFacts.length
  );
}

function isFactMentioned(
  fixture:
    RagEvaluationFixture,
  fact:
    GroundedFactExpectation,
): boolean {
  return fact.answerPhrases.some(
    (
      phrase,
    ) =>
      containsPhrase(
        fixture.actualAnswer,
        phrase,
      ),
  );
}

function isFactSupported(
  fixture:
    RagEvaluationFixture,
  fact:
    GroundedFactExpectation,
): boolean {
  const citedChunks =
    new Set(
      fixture.citedChunkIds,
    );

  for (
    const supportingChunkId of
      fact.supportingChunkIds
  ) {
    if (
      !citedChunks.has(
        supportingChunkId,
      )
    ) {
      continue;
    }

    const evidence =
      fixture
        .evidenceByChunkId[
          supportingChunkId
        ];

    if (
      !evidence
    ) {
      continue;
    }

    const evidenceMatches =
      fact.evidencePhrases.some(
        (
          phrase,
        ) =>
          containsPhrase(
            evidence,
            phrase,
          ),
      );

    if (
      evidenceMatches
    ) {
      return true;
    }
  }

  return false;
}

export function calculateFaithfulness(
  fixture:
    RagEvaluationFixture,
): number | null {
  if (
    fixture.shouldAbstain
  ) {
    return null;
  }

  if (
    fixture.actualAbstained
  ) {
    return 0;
  }

  const mentionedFacts =
    fixture.expectedFacts.filter(
      (
        fact,
      ) =>
        isFactMentioned(
          fixture,
          fact,
        ),
    );

  /*
   * An answerable response that expresses none
   * of the expected grounded facts is not treated
   * as faithfully grounded.
   */
  if (
    mentionedFacts.length ===
    0
  ) {
    return 0;
  }

  const supportedFacts =
    mentionedFacts.filter(
      (
        fact,
      ) =>
        isFactSupported(
          fixture,
          fact,
        ),
    );

  return (
    supportedFacts.length /
    mentionedFacts.length
  );
}

export function evaluateRagCase(
  fixture:
    RagEvaluationFixture,
  k = 5,
): RagCaseEvaluation {
  return {
    id:
      fixture.id,

    recallAtK:
      calculateRecallAtK(
        fixture
          .expectedRelevantChunkIds,
        fixture
          .retrievedChunkIds,
        k,
      ),

    reciprocalRank:
      calculateReciprocalRank(
        fixture
          .expectedRelevantChunkIds,
        fixture
          .retrievedChunkIds,
      ),

    citationAccuracy:
      calculateCitationAccuracy(
        fixture,
      ),

    abstentionCorrect:
      fixture.shouldAbstain ===
      fixture.actualAbstained,

    answerCorrectness:
      calculateAnswerCorrectness(
        fixture,
      ),

    faithfulness:
      calculateFaithfulness(
        fixture,
      ),
  };
}

export function evaluateRagFixtures(
  fixtures:
    RagEvaluationFixture[],
  k = 5,
): RagEvaluationSummary {
  const cases =
    fixtures.map(
      (
        fixture,
      ) =>
        evaluateRagCase(
          fixture,
          k,
        ),
    );

  const retrievalCases =
    cases.filter(
      (
        result,
      ) =>
        result.recallAtK !==
        null,
    );

  const reciprocalRankCases =
    cases.filter(
      (
        result,
      ) =>
        result.reciprocalRank !==
        null,
    );

  const citationCases =
    cases.filter(
      (
        result,
      ) =>
        result.citationAccuracy !==
        null,
    );

  const correctnessCases =
    cases.filter(
      (
        result,
      ) =>
        result.answerCorrectness !==
        null,
    );

  const faithfulnessCases =
    cases.filter(
      (
        result,
      ) =>
        result.faithfulness !==
        null,
    );

  const answerableCaseCount =
    fixtures.filter(
      (
        fixture,
      ) =>
        !fixture.shouldAbstain,
    ).length;

  const abstentionCaseCount =
    fixtures.length -
    answerableCaseCount;

  return {
    caseCount:
      fixtures.length,

    answerableCaseCount,

    abstentionCaseCount,

    recallAtK:
      average(
        retrievalCases.map(
          (
            result,
          ) =>
            result.recallAtK!,
        ),
      ),

    mrr:
      average(
        reciprocalRankCases.map(
          (
            result,
          ) =>
            result.reciprocalRank!,
        ),
      ),

    citationAccuracy:
      average(
        citationCases.map(
          (
            result,
          ) =>
            result.citationAccuracy!,
        ),
      ),

    abstentionAccuracy:
      average(
        cases.map(
          (
            result,
          ) =>
            result.abstentionCorrect
              ? 1
              : 0,
        ),
      ),

    answerCorrectness:
      average(
        correctnessCases.map(
          (
            result,
          ) =>
            result.answerCorrectness!,
        ),
      ),

    faithfulness:
      average(
        faithfulnessCases.map(
          (
            result,
          ) =>
            result.faithfulness!,
        ),
      ),

    cases,
  };
}