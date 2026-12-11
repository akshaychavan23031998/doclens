import type {
  TenantContext,
} from "../../lib/tenant-context.js";

import {
  embedQuery,
} from "../../infrastructure/gemini/embedding.client.js";

import {
  InvalidRetrievalQueryError,
} from "./retrieval.errors.js";

import {
  rankHybridCandidates,
  selectEvidence,
} from "./retrieval.ranking.js";

import * as repository from "./retrieval.repository.js";

import type {
  RetrievalCandidateSets,
  RetrievalEvidenceResult,
} from "./retrieval.types.js";

const DEFAULT_VECTOR_LIMIT =
  12;

const DEFAULT_TEXT_LIMIT =
  12;

export interface RetrievalServiceDependencies {
  embedQuery(
    query: string,
  ): Promise<number[]>;

  repository:
    typeof repository;
}

const defaultDependencies:
  RetrievalServiceDependencies = {
    embedQuery,

    repository,
  };

export class RetrievalService {
  public constructor(
    private readonly dependencies:
      RetrievalServiceDependencies =
        defaultDependencies,
  ) {}

  public async retrieveCandidates(
    tenant: TenantContext,
    conversationId: string,
    query: string,
  ): Promise<RetrievalCandidateSets> {
    const normalized =
      query.trim();

    if (!normalized) {
      throw new InvalidRetrievalQueryError(
        "Retrieval query cannot be empty",
      );
    }

    /*
     * SECURITY + QUOTA:
     *
     * Resolve authorization and the active document
     * version before calling Gemini.
     */
    const target =
      await this.dependencies.repository
        .resolveRetrievalTarget(
          tenant,
          conversationId,
        );

    const queryEmbedding =
      await this.dependencies.embedQuery(
        normalized,
      );

    const [
      vectorCandidates,
      textCandidates,
    ] =
      await Promise.all([
        this.dependencies.repository
          .searchVectorCandidates(
            tenant,
            target,
            queryEmbedding,
            DEFAULT_VECTOR_LIMIT,
          ),

        this.dependencies.repository
          .searchTextCandidates(
            tenant,
            target,
            normalized,
            DEFAULT_TEXT_LIMIT,
          ),
      ]);

    return {
      target,
      vectorCandidates,
      textCandidates,
    };
  }

  public async retrieveEvidence(
    tenant: TenantContext,
    conversationId: string,
    query: string,
  ): Promise<RetrievalEvidenceResult> {
    const candidateSets =
      await this.retrieveCandidates(
        tenant,
        conversationId,
        query,
      );

    const rankedCandidates =
      rankHybridCandidates(
        candidateSets.vectorCandidates,
        candidateSets.textCandidates,
      );

    const evidence =
      selectEvidence(
        rankedCandidates,
      );

    return {
      target:
        candidateSets.target,

      rankedCandidates,

      evidence,

      hasSufficientEvidence:
        evidence.length >
        0,
    };
  }
}

export const retrievalService =
  new RetrievalService();