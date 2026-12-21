# Simulation Engine Kernel — Implementation Plan

> Implementation is executed test-first on `feat/engine-kernel`. Each checkbox is updated only after the corresponding CI evidence is available.

**Goal:** Build the deterministic, headless TypeScript simulation kernel with commands, events, daily scheduling, RNG streams, invariants and atomic tick commits.

**Architecture:** A pure TypeScript domain package owns authoritative state transitions. The engine is independent of React, Zustand, Three.js, DOM, Web Workers, IndexedDB and Supabase. Worker and UI layers adapt to engine contracts.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB and Vitest. Domain logic is framework-independent.

## Global constraints

- World Baseline epoch and initial Actor Knowledge as-of are each 2025-01-01 00:00 UTC, but they are separate models.
- Playable roster is exactly 196 only after explicit roster-manifest validation.
- Verified, estimate and gameplay data classes must never be conflated.
- Facts and actor assessments retain temporal validity, provenance, source version, confidence, licence, transformation and lineage.
- Province resolution uses hybrid ADM2 plus approved selective subdivision; count remains a benchmark decision.
- Engine imports no React, Zustand, Three.js, DOM, IndexedDB or Supabase.
- All mutation uses validated commands and atomic deterministic ticks.
- All random outcomes use explicit seeded PRNG streams; no `Math.random` or wall-clock game logic.
- Population, stocks, equipment, finance and territorial ownership must reconcile.
- Supabase is deferred; local single-player simulation and IndexedDB remain authoritative.
- TDD: record RED, implement minimum change, run focused and full checks, inspect diff.
- Existing PRs #1–#5, `main`, and the approved documentation branch are not modified.

## Review focus

- Replay of the same seed/scenario/commands yields the same state hash.
- Failed phases do not leak partial state, event cursor or RNG changes.
- Duplicate idempotency keys cannot apply twice.
- Stable ordering does not depend on object insertion order or locale.
- Large state snapshots are not copied unnecessarily on every tick.

---

## Task 1 — Domain IDs, WorldState and fixed-point math

**Files:** `src/simulation/domain/ids.ts`, `src/simulation/domain/world-state.ts`, `src/simulation/math/fixed-point.ts`, fixed-point and ID unit tests.

- [x] Add test-first fixed-point cases for exact arithmetic, signed 64-bit overflow, half rounding, division by zero and range boundaries. RED recorded in CI run #7 (`50902305781`).
- [x] Add test-first stable branded ID cases, including malformed and overlong identifiers. RED recorded in CI run #8 (`50902543411`).
- [x] Implement `Fixed` using `bigint`, scale 10,000, checked signed 64-bit results and ties-away-from-zero rounding.
- [x] Implement branded ID types and runtime ASCII ID validation (1–128 characters).
- [x] Define typed campaign metadata and independent entity indexes in `WorldState`.
- [x] Verify GREEN: CI run #9 (`50902954734`), 12/12 unit tests, TypeScript strict, ESLint and Vite production build all passed.

## Task 2 — Seeded random streams

**Files:** `src/simulation/core/rng.ts`, `src/simulation/domain/world-state.ts`, `tests/unit/simulation/core/rng.test.ts`.

- [x] Add tests for same-seed sequence stability, independent forks, non-mutating advancement and JSON-safe restore. RED recorded in CI run #10 (`50903163297`): expected missing RNG module; the prior 12 tests passed.
- [x] Implement xoshiro256** with four unsigned 64-bit `bigint` words.
- [x] Version seed expansion as SplitMix64 v1 and deterministic child stream derivation as FNV-1a 64 v1.
- [x] Include algorithm versions in each RNG state and preserve them in JSON-safe serialization.
- [ ] Verify focused and full CI after implementation; do not mark complete until green.

## Task 3 — Commands and event ledger

**Files:** `src/simulation/core/commands.ts`, `src/simulation/core/events.ts`, tests under `tests/unit/simulation/core/`.

Define discriminated `GameCommand`, `CommandResult`, `GameEvent`; `applyCommand(state, command)`; unique campaign command IDs and idempotency keys.

- [ ] Test duplicate idempotency key no-op, stable rejection codes for invalid input, and event before/after/cause records.
- [ ] Implement command validation and append-only causality-aware event ledger.
- [ ] Verify deterministic replay and full quality gates.

## Task 4 — Daily scheduler and atomic tick

**Files:** `src/simulation/core/tick.ts`, `src/simulation/core/scheduler.ts`, `src/simulation/core/invariants.ts`, integration tests.

- [ ] Test same-seed same-commands hash, phase order, future-output isolation and full rollback of state/events/RNG on failure.
- [ ] Implement staged writes and explicit phase read/write contracts.
- [ ] Commit only after all invariants pass; failed ticks preserve prior state, event cursor and RNG.
- [ ] Verify integration tests and quality gates.

## Task 5 — Public engine API and headless harness

**Files:** `src/simulation/index.ts`, `tests/simulation/headless-runner.ts`, engine-boundary tests.

- [ ] Export `createCampaign`, `submitCommand`, `advanceDays`, `getSnapshot`, `hashWorldState`.
- [ ] Run 365-day headless scenario and reject stale revisions.
- [ ] Assert engine import graph contains no UI or platform dependencies.
- [ ] Verify deterministic replay, serialization and quality gates.

## Plan completion gate

- [ ] All tasks have recorded RED → GREEN evidence.
- [ ] All public interfaces match consuming plans.
- [ ] Deterministic replay and conservation invariants pass.
- [ ] No unresolved high-severity review finding remains.
- [ ] Performance is measured where this subsystem owns a budget.
- [ ] Final report lists exact commands, outputs, commits and known limitations.

## Mandatory contract — World Baseline and Actor Knowledge

The World Baseline is actual world state at 2025-01-01 00:00 UTC. Actor Knowledge is a separate, actor-scoped model of what each government/player could access by that instant. A retrospective source published later can refine baseline truth if it describes the epoch and passes provenance/licence review, but cannot seed initial Actor Knowledge without an evidenced acquisition path.

Every fact carries, where applicable, `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, confidence, data class, source, licence, transformation version, uncertainty and lineage. AI and player decision-support receives only `ActorKnowledgeReadModel(actorId, asOfTick)`; never expose unfiltered WorldBaseline/WorldState truth or another actor's private knowledge. Unknown information stays unknown, not zero.

References: [World Baseline and Province Resolution](../../game-design/2025-world-data-and-province-resolution.md), [Cross-System Contracts](../../game-design/system-contracts-and-examples.md), [AI and Mathematical Models](../../game-design/ai-and-mathematical-models.md), [country roster proposal](../../game-design/country-roster-196.md), [geodata licence audit](../../game-design/geodata-source-license-audit.md), [province-scale benchmark methodology](../../quality/province-scale-benchmark-methodology.md).
