# Simulation Engine Kernel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the deterministic, headless TypeScript simulation kernel with commands, events, daily scheduling, RNG streams, invariants and atomic tick commits.

**Architecture:** A pure TypeScript domain package owns all authoritative state transitions. The engine is deterministic and independent of React, Zustand, Three.js, DOM, Web Workers, IndexedDB and Supabase. Worker and UI layers will adapt to its command/snapshot contracts.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

None. This is the first implementation plan and establishes the public engine contracts consumed by all later plans.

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

- Replaying the same command stream after reload must produce the same state hash.
- A failed phase must not leak partial state, event cursor or RNG changes.
- Duplicate idempotency keys must not apply commands twice.
- Stable iteration order must not depend on object insertion or locale.
- Large state snapshots must not be copied unnecessarily on every tick.

---

### Task 1: Domain types and fixed-point math

**Files:**
Create `src/simulation/domain/ids.ts`, `src/simulation/domain/world-state.ts`, `src/simulation/math/fixed-point.ts`, and `tests/unit/simulation/math/fixed-point.test.ts`.

**Interfaces:**
Export branded IDs and `WorldState`; implement `Fixed` as integer-backed scaled value with explicit scale and checked arithmetic.

- [x] Write first: fixed-point tests cover exact ratio arithmetic, signed 64-bit overflow, half rounding, division by zero, zero denominator and boundary values. RED was recorded in CI runs #7–#8 (`50902305781`, `50902543411`).

- [x] Verify expected RED before implementation.

Run: `npx vitest run tests/unit/simulation/math/fixed-point.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [x] Implement `Fixed` with `bigint`, scale 10,000, checked signed 64-bit results and ties-away-from-zero rounding; add branded IDs and typed campaign/entity indexes.

- [x] Run focused and full subsystem tests.

Run: `npx vitest run tests/unit/simulation/math/fixed-point.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [x] Run TypeScript strict, ESLint and production build.

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [x] Commit and verify GREEN: CI run #9 (`50902954734`), 12/12 tests, strict typecheck, ESLint and build all passed.

### Task 2: Seeded random streams

**Files:**
Create `src/simulation/core/rng.ts` and `tests/unit/simulation/core/rng.test.ts`.

**Interfaces:**
Export `createRng(seed: bigint): RngState`, `nextUint64(state): [bigint,RngState]`, and `forkRng(root, streamKey): RngState`.

- [x] Write tests for deterministic sequences, independent forks, non-mutating advancement, JSON-safe restoration and malformed state rejection. RED recorded in CI run #10 (`50903163297`).

- [x] Verify the missing RNG module fails while all 12 pre-existing tests pass.

Run: `npx vitest run tests/unit/simulation/core/rng.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [x] Implement versioned xoshiro256**, SplitMix64 v1 seed expansion and FNV-1a 64 v1 keyed forks; serialize four uint64 words as fixed-width hex strings.

- [x] Verify deterministic replay and JSON round-trip.

Run: `npx vitest run tests/unit/simulation/core/rng.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [x] Run strict typecheck, ESLint and production build.

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [x] Commit and verify GREEN: CI run #12 (`50904243582`), 16/16 tests, typecheck, ESLint and build passed.

### Task 3: Commands and event ledger

**Files:**
Create `src/simulation/core/commands.ts`, `src/simulation/core/events.ts`, and tests under `tests/unit/simulation/core/`.

**Interfaces:**
Define discriminated `GameCommand`, `CommandResult` and `GameEvent`; `applyCommand(state, command, commandLedger, eventLedger)` returns a staged application, while command IDs and idempotency keys are campaign-scoped.

- [x] Write tests for exactly-once idempotency, invalid rate rejection, immutable before/after event payload, stale revisions, command-ID reuse and idempotency-key reuse. RED recorded in CI run #13 (`50904695197`).

- [x] Verify `commands.ts`/`events.ts` are missing while all 16 previous tests remain green.

Run: `npx vitest run tests/unit/simulation/core`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [x] Implement a typed `SetTaxRate` command, stable rejection codes, campaign-scoped command receipts and append-only event ledger.

- [x] Verify original state is unchanged on rejection/replay; accepted commands update only the immutable country state copy and append one causality-linked event.

Run: `npx vitest run tests/unit/simulation/core`  
Expected: PASS with no skipped assertions or swallowed errors.

- [x] Run full unit suite, TypeScript strict, ESLint and production build.

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [x] Commit and verify GREEN: CI run #14 (`50905089663`), 21/21 tests, strict typecheck, ESLint and build passed.

**Implemented command scope:** `SetTaxRate` is the first live command. The rest of the command vocabulary from the architecture (policy, budgets, construction, production, conscription, mobilization, units, treaties, war, sanctions and trade) will be introduced with their owning domain models and validation rules; no success-shaped placeholder handlers are exposed.

Event records carry stable event ID/type, campaign, tick, sequence, source system, ruleset version, actor and target IDs, command or cause-event linkage, before/after payload values with units, visibility and severity. The event ledger enforces campaign ownership and strictly increasing sequences; corrections are compensating events, never edits to prior events.

### Task 4: Daily scheduler and atomic tick

**Files:**
Create `src/simulation/core/tick.ts`, `src/simulation/core/scheduler.ts`, `src/simulation/core/invariants.ts`, and integration tests.

**Interfaces:**
Export `advanceOneDay(state, context): TickResult`; systems declare phase/read/write sets; staged writes commit only after all invariants pass.

- [ ] **Step 1: Write failing tests** in `tests/integration/simulation/engine-kernel.test.ts` covering: `same_seed_same_commands_same_hash`, `failed_system_rolls_back_state_events_and_rng`, `systems_execute_in_declared_order`, `future_phase_output_is_not_visible_early`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/simulation/engine-kernel.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/simulation/engine-kernel.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Engine public API and headless harness

**Files:**
Create `src/simulation/index.ts`, `tests/simulation/headless-runner.ts`, and engine boundary tests.

**Interfaces:**
Export `createCampaign`, `submitCommand`, `advanceDays`, `getSnapshot`, `hashWorldState`; keep public API free of browser globals.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/engine-boundary.test.ts` covering: `runs_365_days_headlessly`, `rejects_stale_campaign_revision`, `engine_import_graph_has_no_ui_or_platform_dependencies`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/engine-boundary.test.ts && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/engine-boundary.test.ts && npm run typecheck`  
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
