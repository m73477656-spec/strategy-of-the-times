# World Model and Geographic Data Pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the validated 2025 country/territory/province registry, canonical geometry, topology, adjacency, transport nodes and reproducible map artifacts.

**Architecture:** Use immutable content manifests and a build-time GIS pipeline. ADM2 is the administrative spine with selective, reproducible game-province subdivisions; simulation identity is independent from source feature IDs and rendering order.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plan 01 for branded IDs, immutable definitions, invariants and engine-facing world contracts. The GIS ingest/build work can be prepared independently, but integration into the authoritative world waits for Plan 01.

## Global Constraints

- World Baseline epoch and initial Actor Knowledge as-of are each 2025-01-01 00:00 UTC, but remain separate data models; later-published retrospective sources may refine baseline truth only.
- Playable roster is exactly 196 only after explicit roster-manifest validation.
- Data categories are verified, estimate and gameplay; never conflate them.
- Every factual value and actor assessment has provenance, `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, confidence, licence, checksum, transformation and lineage.
- Province resolution uses hybrid ADM2 plus approved selective subdivision; count remains a benchmark decision.
- Engine imports no React, Zustand, Three.js, DOM, IndexedDB or Supabase.
- All game state mutation uses validated commands and atomic deterministic ticks.
- All random outcomes use explicit seeded PRNG streams; no Math.random or wall-clock game logic.
- Population, stockpiles, equipment, finance and territorial ownership must reconcile.
- Supabase is deferred; local single-player simulation and IndexedDB remain authoritative.
- TDD is mandatory: write test, run and observe failure, implement minimum change, rerun focused and integration tests, then commit.
- No branch merge, PR close, or change to the five legacy feature branches without owner approval.

## Review Focus

- The playable roster must contain exactly 196 explicitly approved records, not 196 arbitrary polygons.
- Disputed/dependent territories must not be silently promoted to sovereign states.
- Antimeridian, polar, holes, multipolygons and enclaves must remain valid.
- Every split child must reconcile geometry/population/economy to its parent.
- Missing/unclear licence blocks distributable ingestion; publication after the epoch blocks initial Actor Knowledge but does not automatically block a documented retrospective fact from World Baseline.

---

### Task 1: Country and territorial registries

**Files:**
Create `src/data/manifests/campaign-2025.json`, `src/data/manifests/country-roster.schema.json`, `src/simulation/domain/country-definition.ts`, and registry tests.

**Interfaces:**
Define `PlayableCountryDefinition`, `TerritorialEntityDefinition`, `RecognitionRecord`; roster entries have stable internal IDs, ISO cross-references, status evidence and source lineage.

- [ ] **Step 1: Write failing tests** in `tests/unit/data/country-registry.test.ts` covering: `roster_count_is_exactly_196`, `iso_code_is_not_primary_key`, `territory_without_playable_state_is_valid`, `recognition_is_directional`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/data/country-registry.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/data/country-registry.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Source manifest and license gate

**Files:**
Create `data/sources/manifest.json`, `src/data/provenance/source-record.ts`, `scripts/validate-source-manifest.ts`, and tests.

**Interfaces:**
Define source release/version, validAt, observationPeriod, publishedAt, actor-scoped knownAt, confidence, licence, checksum, publisher, retrieval time and transformation version. Permit documented later-published retrospective facts in World Baseline; exclude them from initial Actor Knowledge unless a pre-epoch actor access path is evidenced.

- [ ] **Step 1: Write failing tests** in `tests/unit/data/provenance.test.ts` covering: `allows_late_retrospective_world_baseline_but_excludes_initial_actor_knowledge`, `rejects_missing_license_or_checksum`, `separates_verified_estimate_gameplay`, `retains_source_lineage`, `requires_actor_scoped_knownAt_for_private_evidence`, `does_not_leak_actor_private_knowledge`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/data/provenance.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/data/provenance.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Boundary ingest and geometry validation

**Files:**
Create `scripts/ingest-boundaries.ts`, `src/map/geometry/validate-geometry.ts`, `src/map/geometry/normalize.ts`, and GIS fixture tests.

**Interfaces:**
Import only the approved archived geoBoundaries release and approved national corrections; normalize WGS84 and preserve source IDs/checksums.

- [ ] **Step 1: Write failing tests** in `tests/unit/map/geometry/geometry-validation.test.ts` covering: `detects_self_intersection`, `handles_dateline_and_polar_rings`, `preserves_holes_and_multipolygons`, `rejects_duplicate_or_orphan_ids`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/map/geometry`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/map/geometry`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Province identity and subdivision

**Files:**
Create `src/simulation/domain/province-definition.ts`, `scripts/subdivide-game-provinces.ts`, and province lineage tests.

**Interfaces:**
Export stable `ProvinceId`, parent source lineage and deterministic split recipe; each child partition is non-overlapping and reproducible.

- [ ] **Step 1: Write failing tests** in `tests/unit/data/province-subdivision.test.ts` covering: `child_area_reconciles_to_parent`, `population_allocation_reconciles_within_tolerance`, `same_recipe_same_child_ids`, `strategic_site_does_not_force_split`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/data/province-subdivision.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/data/province-subdivision.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Adjacency and transport graph

**Files:**
Create `src/map/topology/build-adjacency.ts`, `src/simulation/domain/transport-graph.ts`, and graph tests.

**Interfaces:**
Build typed edges for land, river crossing, bridge, road, rail, sea, strait, air and tunnel; store capacity, legal access, distance and time factors.

- [ ] **Step 1: Write failing tests** in `tests/unit/map/topology/adjacency.test.ts` covering: `shared_border_creates_land_edge`, `corner_touch_does_not_create_land_edge`, `sea_lane_requires_access_and_capacity`, `enclave_has_valid_transport_path_or_isolated_status`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/map/topology && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/map/topology && npm run typecheck`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 6: Build artifacts and audit report

**Files:**
Create `scripts/build-world-data.ts`, `scripts/audit-world-data.ts`, `data/build/manifest.json`, and report tests.

**Interfaces:**
Produce canonical geometry, LODs, spatial index, adjacency and ID crosswalks; output feature counts, vertex counts, missing data and license findings.

- [ ] **Step 1: Write failing tests** in `tests/integration/data/world-data-build.test.ts` covering: `build_is_reproducible`, `no_factual_field_without_provenance`, `country_province_totals_reconcile`, `audit_reports_unresolved_disputes`, `late_published_fact_never_enters_initial_actor_knowledge`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run data:validate && npm run test -- tests/integration/data`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run data:validate && npm run test -- tests/integration/data`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

## Plan completion gate

- [ ] All task tests have a recorded red→green cycle.
- [ ] All public interfaces match the consuming plans.
- [ ] Deterministic replay and relevant conservation invariants pass.
- [ ] No unresolved high-severity review finding remains.
- [ ] Performance is measured where this subsystem owns a budget.
- [ ] The implementation report lists exact commands, outputs, commits and known limitations.



## Mandatory contract — World Baseline and Actor Knowledge

This plan inherits the approved temporal data amendment. The World Baseline is the actual state at 2025-01-01 00:00 UTC; Actor Knowledge is a separate, actor-scoped model of what each government/player could access by that instant. They must never be treated as one dataset or one publication cutoff.

Every fact carries, where applicable, `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, categorical `confidence`, data class, source, licence, transformation method/version, uncertainty and lineage. Later-published retrospective evidence may refine World Baseline if it genuinely describes the epoch and passes provenance/licence review. It cannot seed initial Actor Knowledge unless the acquiring actor's earlier access is documented.

Any AI or decision-planning interface in this plan receives only `ActorKnowledgeReadModel(actorId, asOfTick)`; it must not expose unfiltered WorldBaseline/WorldState truth or another actor's private knowledge. Unknown information stays unknown, not zero. Tests must cover retrospective baseline evidence without initial knowledge leakage, actor-to-actor access isolation, and deterministic persistence/replay of actor knowledge.

References: [World Baseline and Province Resolution](../../game-design/2025-world-data-and-province-resolution.md), [Cross-System Contracts](../../game-design/system-contracts-and-examples.md), [AI and Mathematical Models](../../game-design/ai-and-mathematical-models.md), [country roster proposal](../../game-design/country-roster-196.md), [geodata licence audit](../../game-design/geodata-source-license-audit.md), [province-scale benchmark methodology](../../quality/province-scale-benchmark-methodology.md).
