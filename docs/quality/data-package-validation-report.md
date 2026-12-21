# World Data Package Validation Report

**Package:** `campaign-world-2025`  
**Baseline epoch:** 2025-01-01 00:00:00 UTC  
**Status:** Candidate only — not approved for production  
**Scope:** Manifest integrity, provenance and licence gates, geometry readiness, province identity and topology contracts.

## 1. Current package inventory

| Layer | Current state | Count | Production use |
|---|---:|---:|---|
| Playable actor roster | Proposed candidate | 196 | Blocked pending owner approval |
| Territorial entities | Proposed candidate | 198 | Blocked pending territory/legal review |
| Source records | Candidate / blocked | 4 | 0 approved for ingestion |
| Geometry artefacts | Not imported | 0 | Blocked |
| Geometry features | Not imported | 0 | Blocked |
| Geometry vertices | Not imported | 0 | Blocked |

The 196 actor candidates follow the project roster proposal: 193 UN Member States plus Kosovo, the State of Palestine and Taiwan. This is a scenario roster proposal, not a sovereignty, recognition, ownership, controller or administration assertion. Kosovo's user-assigned `XKX` code is kept separate from ISO 3166-1 alpha-3.

The territorial registry is independent from playable actors. It includes the candidate-associated territories and separate special territorial entities. An entity's presence in this registry does not establish legal sovereignty or current administrative control.

## 2. Source and licence blockers

| Source candidate | Current decision | Missing release gate |
|---|---|---|
| geoBoundaries gbOpen gb70 | Blocked | Exact archived files, per-boundary licences, release metadata, coverage, SHA-256 and transformation lineage |
| Natural Earth Admin 0 | Blocked for ingestion | Exact pinned release, retrieval timestamp and file SHA-256; allowed only as overview / fallback / visual QA, not authoritative province geography |
| GADM | Blocked | Written permission covering the intended commercial use and redistribution |
| OpenStreetMap transport | Blocked | ODbL derivative-database and share-alike review, exact extract, timestamp and checksum |

The mutable geoBoundaries current endpoint is not used. No data are downloaded at runtime. No candidate source is treated as approved merely because a provider or licence family is named.

## 3. Reproducibility and checksum semantics

The candidate package binds the country roster, territorial registry and source manifest by manifest version and canonical-content fingerprints.

The `fnv1a64` fingerprints in this package are non-cryptographic checks for canonical manifest consistency only. They are **not** file-integrity proofs and must never be substituted for SHA-256.

Every imported raw source file and every normalized geometry artefact requires its own SHA-256, exact release ID, retrieval timestamp, licence decision, coverage declaration, transformation version and lineage record. Every province geometry feature must retain a stable source feature ID.

## 4. Geometry and topology gates

The geometry validation layer currently has synthetic-fixture coverage for:

- WGS84 longitude / latitude bounds and canonical longitude normalization.
- Antimeridian-crossing rings and polar rings.
- Polygon closure, minimum ring cardinality, spherical non-zero area and self-intersection.
- Polygon holes and MultiPolygon component preservation.
- Stable feature IDs, duplicate IDs and orphan parent references.
- Shared-boundary adjacency: positive-length common border creates a land edge; corner-only contact does not.
- Explicit transport edges with legal access, positive capacity, distance, travel-time factor and source lineage.
- Connectivity classification that distinguishes connected from isolated provinces without inventing sea or land routes.

These tests validate algorithms only. They do not validate or import any real-world national or subnational boundary set.

## 5. Province identity and subdivision

Province IDs are stable internal identifiers and are not derived from feature array order. A subdivision recipe records its parent ID, algorithm/version, stable child keys and evidence for the split.

Child area totals reconcile to the parent within an explicit tolerance. Integer population and monetary minor units use deterministic largest-remainder allocation, so totals are conserved without floating-point drift. A strategic site alone is not a reason to split a province.

The playable province count remains intentionally unset pending exact source audit, geometry validation and benchmarks at the approved 20k / 50k / 75k / 100k province scenarios.

## 6. Production activation checklist

Production activation remains blocked until all of the following hold:

1. The owner approves the exact 196-actor roster and its checksum.
2. Territorial entity definitions and special cases are reviewed separately from playable actor membership.
3. Every source record has a pinned source release and exact raw-file SHA-256.
4. Per-file licence and commercial redistribution rights are explicitly approved.
5. The source observation period and `validAt` cover the 2025 baseline; late-published retrospective data are not leaked into initial Actor Knowledge without actor-specific acquisition evidence.
6. Every geometry artefact is normalized, topology-checked, coverage-checked and traceable to its source file.
7. Province area/population/economic conservation and stable-ID checks pass.
8. The package fingerprint is recomputed from the exact artefacts and the owner approval record matches that fingerprint.

A candidate package may pass structural validation while remaining non-production-ready. That is the expected current state.

## 7. Validation entry points

- `src/data/world-package/validate-package.ts` — cross-manifest package gate.
- `scripts/validate-world-package.ts` — pure package validation entry point.
- `src/data/provenance/source-record.ts` — source, timing, licence and actor-access validation.
- `src/map/geometry/validate-geometry.ts` — canonical WGS84 normalization and topology checks.
- `src/map/topology/build-adjacency.ts` — geometric land adjacency.
- `src/simulation/domain/transport-graph.ts` — typed transport connectivity.
- `src/simulation/domain/province-definition.ts` — province identities and deterministic subdivision.
