# Local Persistence, Save Format and Recovery — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement robust IndexedDB saves, snapshots, event segments, command history, migrations, import/export and deterministic recovery.

**Architecture:** IndexedDB is the local source of truth for single-player saves. Persistence runs outside the tick-critical section and stores versioned immutable content references plus state/RNG/event metadata.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plan 01 for serializable state, event, command, RNG and snapshot contracts. It may proceed in parallel with domain plans after those interfaces stabilize.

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

- A failed save must never be shown as successful.
- A corrupt/unsupported save must not overwrite the last valid save.
- Round-trip must preserve deterministic state hash and RNG state.
- Migrations must be pure, ordered and testable.
- Concurrent saves must use revision checks and create conflict copies rather than overwrite newer data.

---

### Task 1: Save schema and serialization

**Files:**
Create `src/persistence/save-format/schema.ts`, `serialize.ts`, `deserialize.ts`, and tests.

**Interfaces:**
Define `CampaignSaveV1` with schema/engine/ruleset/data versions, snapshot, event cursor, command log, RNG state and content manifest refs.

- [ ] **Step 1: Write failing tests** in `tests/unit/persistence/serialization.test.ts` covering: `round_trip_preserves_state_hash`, `rejects_unknown_major_version`, `rejects_missing_content_manifest`, `serialized_payload_has_no_runtime_objects`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/persistence/serialization.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/persistence/serialization.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: IndexedDB repository

**Files:**
Create `src/persistence/indexeddb/database.ts`, `campaign-repository.ts`, and fake-indexeddb tests.

**Interfaces:**
Export `saveCampaign`, `loadCampaign`, `listCampaigns`, `deleteCampaign`; use transactions and atomic revision updates.

- [ ] **Step 1: Write failing tests** in `tests/unit/persistence/indexeddb.test.ts` covering: `save_then_load_returns_same_revision`, `transaction_failure_keeps_previous_save`, `concurrent_revision_conflict_creates_copy`, `delete_is_scoped_to_campaign`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/persistence/indexeddb.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/persistence/indexeddb.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Snapshots and event segments

**Files:**
Create `src/persistence/snapshot-store.ts`, `event-store.ts`, `compression.ts`, and tests.

**Interfaces:**
Store periodic compressed snapshots plus append-only event/command segments; maintain sequence and checksum.

- [ ] **Step 1: Write failing tests** in `tests/unit/persistence/snapshot-store.test.ts` covering: `event_sequence_is_monotonic`, `checksum_detects_corruption`, `snapshot_plus_events_reconstructs_hash`, `compression_round_trip_is_lossless`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/persistence/snapshot-store.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/persistence/snapshot-store.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Migration framework

**Files:**
Create `src/persistence/migrations/registry.ts`, versioned migration modules and migration tests.

**Interfaces:**
Export `migrateSave(save, targetVersion)` as pure function; each migration has pre/post schema and deterministic transform.

- [ ] **Step 1: Write failing tests** in `tests/unit/persistence/migrations/migrations.test.ts` covering: `migration_chain_is_ordered`, `migration_does_not_mutate_input`, `unsupported_future_version_is_read_only`, `migrated_save_round_trip_hash_matches_expected_fixture`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/persistence/migrations`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/persistence/migrations`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Recovery and import/export

**Files:**
Create `src/persistence/recovery.ts`, `src/persistence/import-export.ts`, and browser tests.

**Interfaces:**
Recover from last committed snapshot after worker crash; import validates schema/content compatibility; export is portable and checksum-protected. Persist each actor's ActorKnowledge state, acquisition events, confidence, knownAt, source lineage and expiry independently from WorldBaseline/WorldState.

- [ ] **Step 1: Write failing tests** in `tests/integration/persistence/recovery.test.ts` covering: `worker_restart_restores_rng_and_event_cursor`, `corrupt_import_does_not_replace_existing_campaign`, `save_failure_shows_unsaved_state`, `export_import_preserves_state_hash`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/persistence && npx playwright test tests/browser/save-load.spec.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/persistence && npx playwright test tests/browser/save-load.spec.ts`  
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
