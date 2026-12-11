import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  RetrievalUnavailableError,
} from "../src/modules/retrieval/retrieval.errors.js";

import type {
  RetrievalServiceDependencies,
} from "../src/modules/retrieval/retrieval.service.js";

import {
  RetrievalService,
} from "../src/modules/retrieval/retrieval.service.js";

const tenant = {
  ownerId:
    "11111111-1111-4111-8111-111111111111",
};

const conversationId =
  "22222222-2222-4222-8222-222222222222";

const documentId =
  "33333333-3333-4333-8333-333333333333";

const versionId =
  "44444444-4444-4444-8444-444444444444";

function createDependencies() {
  return {
    embedQuery:
      vi.fn(),

    repository: {
      resolveRetrievalTarget:
        vi.fn(),

      searchVectorCandidates:
        vi.fn(),

      searchTextCandidates:
        vi.fn(),
    },
  };
}

function queryEmbedding():
  number[] {
  return Array.from(
    {
      length:
        768,
    },
    () => 0.01,
  );
}

describe(
  "RetrievalService",
  () => {
    let dependencies:
      ReturnType<
        typeof createDependencies
      >;

    beforeEach(
      () => {
        dependencies =
          createDependencies();
      },
    );

    it(
      "resolves authorization before creating a query embedding",
      async () => {
        dependencies.repository
          .resolveRetrievalTarget
          .mockRejectedValue(
            new RetrievalUnavailableError(),
          );

        const service =
          new RetrievalService(
            dependencies as unknown as
              RetrievalServiceDependencies,
          );

        await expect(
          service.retrieveEvidence(
            tenant,
            conversationId,
            "What was revenue?",
          ),
        ).rejects.toBeInstanceOf(
          RetrievalUnavailableError,
        );

        expect(
          dependencies
            .embedQuery,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .searchVectorCandidates,
        ).not.toHaveBeenCalled();

        expect(
          dependencies.repository
            .searchTextCandidates,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "runs vector and text retrieval and selects hybrid evidence",
      async () => {
        const target = {
          conversationId,

          documentId,

          documentName:
            "Annual Report",

          activeVersionId:
            versionId,
        };

        dependencies.repository
          .resolveRetrievalTarget
          .mockResolvedValue(
            target,
          );

        dependencies
          .embedQuery
          .mockResolvedValue(
            queryEmbedding(),
          );

        dependencies.repository
          .searchVectorCandidates
          .mockResolvedValue([
            {
              chunkId:
                "55555555-5555-4555-8555-555555555555",

              versionId,

              chunkIndex:
                0,

              pageNumber:
                4,

              content:
                "Revenue increased to 120 million.",

              tokenCount:
                10,

              score:
                0.82,
            },
          ]);

        dependencies.repository
          .searchTextCandidates
          .mockResolvedValue([
            {
              chunkId:
                "55555555-5555-4555-8555-555555555555",

              versionId,

              chunkIndex:
                0,

              pageNumber:
                4,

              content:
                "Revenue increased to 120 million.",

              tokenCount:
                10,

              score:
                0.5,
            },
          ]);

        const service =
          new RetrievalService(
            dependencies as unknown as
              RetrievalServiceDependencies,
          );

        const result =
          await service.retrieveEvidence(
            tenant,
            conversationId,
            "What was revenue?",
          );

        expect(
          dependencies
            .embedQuery,
        ).toHaveBeenCalledWith(
          "What was revenue?",
        );

        expect(
          dependencies.repository
            .searchVectorCandidates,
        ).toHaveBeenCalledOnce();

        expect(
          dependencies.repository
            .searchTextCandidates,
        ).toHaveBeenCalledOnce();

        expect(
          result.evidence,
        ).toHaveLength(
          1,
        );

        expect(
          result
            .hasSufficientEvidence,
        ).toBe(
          true,
        );

        expect(
          result.evidence[0]
            ?.pageNumber,
        ).toBe(
          4,
        );
      },
    );

    it(
      "reports insufficient evidence when retrieval returns nothing useful",
      async () => {
        dependencies.repository
          .resolveRetrievalTarget
          .mockResolvedValue({
            conversationId,

            documentId,

            documentName:
              "Annual Report",

            activeVersionId:
              versionId,
          });

        dependencies
          .embedQuery
          .mockResolvedValue(
            queryEmbedding(),
          );

        dependencies.repository
          .searchVectorCandidates
          .mockResolvedValue([
            {
              chunkId:
                "55555555-5555-4555-8555-555555555555",

              versionId,

              chunkIndex:
                0,

              pageNumber:
                1,

              content:
                "Unrelated weak semantic match.",

              tokenCount:
                8,

              score:
                0.1,
            },
          ]);

        dependencies.repository
          .searchTextCandidates
          .mockResolvedValue(
            [],
          );

        const service =
          new RetrievalService(
            dependencies as unknown as
              RetrievalServiceDependencies,
          );

        const result =
          await service.retrieveEvidence(
            tenant,
            conversationId,
            "Completely unrelated question",
          );

        expect(
          result.evidence,
        ).toEqual(
          [],
        );

        expect(
          result
            .hasSufficientEvidence,
        ).toBe(
          false,
        );
      },
    );
  },
);