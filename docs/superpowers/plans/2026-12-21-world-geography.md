# World Geography and Data Package — Implementation Plan

**Branch:** `feat/world-data-foundation`  
**Design baseline:** `docs/game-design/architecture.md`, `2025-world-data-and-province-resolution.md`, `country-roster-196.md`, `geodata-source-license-audit.md`.

## Global constraints

- Baseline epoch is 2025-01-01 00:00 UTC.
- World Baseline and actor-specific Actor Knowledge remain separate.
- A roster record does not imply sovereignty, recognition, ownership, controller or administration.
- External data ingestion requires exact release, retrieval timestamp, per-file licence, SHA-256, coverage, transformation version and lineage.
- No runtime network ingestion and no mutable-current boundary endpoint.
- Province count remains a benchmark decision, not a hard-coded target.
- All geometry tests use synthetic fixtures until a real source package passes audit.
- Candidate data are never silently presented as production-ready.

## Task 1 — Country and territorial registry

- [x] Add the 196-entry proposed candidate roster from the approved design document.
- [x] Keep the internal stable CountryId primary; ISO alpha-3 is a cross-reference.
- [x] Store Kosovo's XKX as a user-assigned cross-reference, not ISO alpha-3.
- [x] Keep territorial entities separate from playable actors.
- [x] Model bilateral recognition directionally.
- [x] Block production activation until owner approval matches roster manifest version and checksum.

## Task 2 — Provenance and licence gate

- [x] Define source records with release/version, publication, retrieval, valid time and observation period.
- [x] Keep verified, estimate and gameplay classes distinct.
- [x] Validate SHA-256, licences, redistribution rights, transformation version and lineage for approved ingestion.
- [x] Separate World Baseline retrospective eligibility from actor-specific access by campaign day.
- [x] Keep geoBoundaries gb70, Natural Earth, GADM and OSM as explicit candidates/blockers; no source is approved for geometry ingestion.

## Task 3 — Geometry validation and ingestion gate

- [x] Normalize canonical WGS84 Polygon and MultiPolygon geometry.
- [x] Validate ring closure, distinct points, spherical area and self-intersections.
- [x] Test antimeridian and polar rings.
- [x] Preserve holes and multipolygon components.
- [x] Validate stable feature IDs and parent references.
- [x] Add a release gate that rejects geometry when source licence, checksum or provenance is not approved.
- [x] Keep all real geometry artefacts absent until the source audit passes.

## Task 4 — Province identity and selective subdivision

- [x] Add stable source-derived ProvinceIds and deterministic child IDs from recipe identity.
- [x] Record source feature and transformation lineage.
- [x] Require explicit split reason and evidence reference.
- [x] Reconcile child area to parent within a declared tolerance.
- [x] Allocate integer population with deterministic largest remainders.
- [x] Allocate economic minor units with deterministic bigint largest remainders.
- [x] Do not split solely because a strategic site exists.

## Task 5 — Adjacency and transport graph

- [x] Build deterministic land adjacency from positive-length shared boundaries.
- [x] Exclude corner-only polygon contact.
- [x] Store typed transport edges with capacity, legal access, distance, travel-time modifier and source lineage.
- [x] Classify connectivity using only explicitly legal and positive-capacity paths.
- [x] Represent disconnected / island provinces as isolated when no explicit legal path exists.
- [ ] Benchmark adjacency construction on representative audited province packages and optimize with a spatial index before high-cardinality ingestion.

## Task 6 — Reproducible world package

- [x] Bind country, territorial and source manifests by exact paths, versions and canonical-content checksums.
- [x] Record geometry artefact count, feature count and vertex count explicitly.
- [x] Require source record and raw-file SHA-256 for each imported geometry artefact.
- [x] Add owner-approval fingerprint gate for production activation.
- [x] Produce the candidate validation report at `docs/quality/data-package-validation-report.md`.
- [ ] Verify the final package validator in the latest CI run.
- [ ] Import a real boundary artefact only after owner-approved source/licence audit.
- [ ] Benchmark 20k / 50k / 75k / 100k province scenarios on documented reference hardware.

## Current release boundary

The current package is structurally a candidate only: 196 proposed playable actors, 198 territorial definitions, four source candidates, zero approved sources and zero imported geometry artefacts. The current absence of authoritative geometry is intentional, not a rendering fallback or a completed world map.
