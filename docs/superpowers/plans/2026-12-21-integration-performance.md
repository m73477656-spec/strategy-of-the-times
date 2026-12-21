# Global Integration, Performance and Release Validation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate all subsystems into the 2025 campaign, validate data and licenses, run long simulations, benchmark scale and harden release behavior.

**Architecture:** A reproducible scenario package and headless/browser test harness validate the whole causal simulation. Performance work is evidence-driven across province-count tiers and reference hardware.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01–09. It is the final cross-system gate; performance tuning may be measured earlier, but release acceptance requires all domain, UI and persistence paths.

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

- Synthetic fixtures must never enter the historical campaign package unnoticed.
- All 196 countries must have valid state records and source/confidence coverage.
- Population, stockpiles, finances and territorial ownership must reconcile after long runs.
- Performance reports must include reference hardware and workload, not just averages.
- A failed migration, nondeterministic replay or data-license issue blocks release.

---

### Task 1: Scenario manifest and data quality gate

**Files:**
Create `data/scenarios/campaign-2025/manifest.json`, `scripts/validate-campaign.ts`, and scenario validation tests.

**Interfaces:**
Bind World Baseline epoch, per-actor initial knowledge as-of, explicit country roster, boundary release candidate/approval status, ruleset, source manifest, actor-knowledge manifest and licence manifest.

- [ ] **Step 1: Write failing tests** in `tests/integration/campaign/scenario-manifest.test.ts` covering: `exactly_196_playable_countries`, `late_published_retrospective_source_enters_world_baseline_only`, `all_factual_fields_have_provenance`, `initial_actor_knowledge_has_knownAt_and_source_version`, `private_knowledge_is_actor_scoped`, `ai_read_model_cannot_access_world_baseline`, `all_territories_have_status_and_parentage`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run campaign:validate`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run campaign:validate`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Cross-system causal integration suite

**Files:**
Create `tests/integration/campaign/coupled-systems.test.ts` and fixtures.

**Interfaces:**
Run mobilization→labor→output→budget; production→stockpile→reinforcement; sanctions→trade→prices→production; supply→combat→occupation→diplomacy.

- [ ] **Step 1: Write failing tests** in `tests/integration/campaign/coupled-systems.test.ts` covering: `mobilization_reduces_factory_labor`, `unit_equipment_requires_production_and_delivery`, `sanctions_change_only_covered_flows`, `combat_changes_control_not_legal_owner`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/campaign`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/campaign`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Long-run simulation and determinism

**Files:**
Create `tests/simulation/campaign-10-year.test.ts`, `state-hash-regressions.json`, and replay harness.

**Interfaces:**
Run fixed-seed 1/5/10-year scenarios; compare state hashes and invariants; record all rule/data versions.

- [ ] **Step 1: Write failing tests** in `tests/simulation/campaign-10-year.test.ts` covering: `same_seed_same_hash`, `population_and_stockpile_conservation_hold`, `no_negative_inventory_or_nan`, `event_causality_is_complete`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run test:simulation -- tests/simulation/campaign-10-year.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run test:simulation -- tests/simulation/campaign-10-year.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Province-count and AI benchmark suite

**Files:**
Create `scripts/benchmark-simulation.ts`, `tests/performance/`, and benchmark report template.

**Interfaces:**
Benchmark 20k/50k/75k/100k provinces × 196 countries in peace, crisis, one-front and multi-front states; report p50/p95/p99 and allocations.

- [ ] **Step 1: Write failing tests** in `tests/performance/simulation-benchmark.test.ts` covering: `benchmark_records_reference_hardware`, `ai_budget_reported_by_tier`, `tick_latency_reported_by_phase`, `memory_drift_reported_over_30_minutes`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run benchmark:simulation`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run benchmark:simulation`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Map/render performance and browser matrix

**Files:**
Create `scripts/benchmark-map.ts`, `tests/performance/map/`, and Playwright performance specs.

**Interfaces:**
Measure globe/flat map frame time, draw calls, geometry memory, picking latency, resize and context recovery at each LOD.

- [ ] **Step 1: Write failing tests** in `tests/performance/map/map-benchmark.test.ts` covering: `lod_reduces_draw_cost`, `province_picking_within_budget`, `no_geometry_rebuild_each_frame`, `context_recovery_preserves_state`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run benchmark:map && npx playwright test tests/browser/performance`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run benchmark:map && npx playwright test tests/browser/performance`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 6: Release gate and provenance audit

**Files:**
Create `docs/quality/release-checklist.md`, `scripts/audit-provenance.ts`, and CI workflows.

**Interfaces:**
Require typecheck, lint, unit/integration/simulation/browser tests, data/license audit, migration tests and performance report artifact.

- [ ] **Step 1: Write failing tests** in `tests/integration/release/provenance-audit.test.ts` covering: `synthetic_data_is_flagged`, `all_source_licenses_approved`, `no_open_critical_invariant_failures`, `release_manifest_is_reproducible`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run verify:release`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run verify:release`  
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
