import {
  evaluateWorldBaselineEligibility,
  type SourceRecord
} from "../src/data/provenance/source-record";

export interface BoundaryIngestionRequest {
  readonly requestedSourceIds: readonly string[];
  readonly sourceRecords: readonly SourceRecord[];
  readonly baselineEpoch: string;
}

export interface BoundaryIngestionDecision {
  readonly acceptedSourceIds: readonly string[];
  readonly rejected: readonly {
    readonly sourceId: string;
    readonly reasons: readonly string[];
  }[];
}

/**
 * Release gate for future GIS adapters. This module deliberately performs no
 * network download: build tooling may only consume exact archived local
 * artefacts with verified file checksums and approved commercial rights.
 */
export function assertBoundaryIngestionAllowed(
  request: BoundaryIngestionRequest
): BoundaryIngestionDecision {
  const records = new Map(
    request.sourceRecords.map((record) => [record.sourceId, record] as const)
  );

  const acceptedSourceIds: string[] = [];
  const rejected: {
    sourceId: string;
    reasons: readonly string[];
  }[] = [];

  for (const sourceId of request.requestedSourceIds) {
    const source = records.get(sourceId);
    if (!source) {
      rejected.push({
        sourceId,
        reasons: Object.freeze(["source-id-not-in-manifest"])
      });
      continue;
    }

    const eligibility = evaluateWorldBaselineEligibility(
      source,
      request.baselineEpoch
    );

    if (
      source.ingestionStatus !== "approved" ||
      !eligibility.eligible ||
      source.dataClass !== "verified"
    ) {
      rejected.push({
        sourceId,
        reasons: Object.freeze([
          ...(source.ingestionStatus !== "approved"
            ? ["source-ingestion-not-approved"]
            : []),
          ...eligibility.reasons
        ])
      });
      continue;
    }

    acceptedSourceIds.push(sourceId);
  }

  if (
    rejected.length > 0 ||
    acceptedSourceIds.length !== request.requestedSourceIds.length
  ) {
    throw new Error(
      `Boundary ingestion blocked: ${rejected
        .map((item) => item.sourceId)
        .join(", ")}`
    );
  }

  return Object.freeze({
    acceptedSourceIds: Object.freeze(acceptedSourceIds),
    rejected: Object.freeze(rejected)
  });
}
