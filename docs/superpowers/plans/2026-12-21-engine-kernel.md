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
- Normal player/AI APIs never expose raw WorldState or WorldBaseline truth.

---

## Task 1 — Domain IDs, WorldState and fixed-point math

- [x] Test-first fixed-point cases: exact arithmetic, signed 64-bit overflow, half rounding, division by zero, zero denominator and boundary values.
- [x] Test-first stable branded IDs, including malformed and overlong identifiers.
- [x] Implement `Fixed` using `bigint`, scale 10,000, checked signed 64-bit results and ties-away-from-zero rounding.
- [x] Implement branded IDs and typed campaign/entity indexes.
- [x] Verify GREEN in CI run #9 (`50902954734`), 12/12 tests, typecheck, lint and build.

## Task 2 — Seeded random streams

- [x] Test-first deterministic sequence, isolated forks, non-mutating advancement, JSON-safe restoration and malformed-state rejection.
- [x] Implement versioned xoshiro256**, SplitMix64 v1 and FNV-1a 64 v1 forks.
- [x] Fix strict typing in seed expansion without weakening types.
- [x] Verify GREEN in CI run #12 (`50904243582`), 16/16 tests, typecheck, lint and build.

## Task 3 — Commands and event ledger

- [x] Test-first idempotency, invalid input, immutable before/after events, stale revisions and duplicate IDs/keys.
- [x] Implement `SetTaxRate` as first live command with campaign-scoped receipts and append-only causality-aware event ledger.
- [x] Verify GREEN in CI run #14 (`50905089663`), 21/21 tests, typecheck, lint and build.

**Implemented command scope:** `SetTaxRate` is the first live command. Other command vocabulary will be added with the relevant domain models and validation rules; no success-shaped placeholders are exposed.

## Task 4 — Daily scheduler and atomic tick

**Interfaces:** `advanceOneDay(state, eventLedger, systems): TickResult`. Systems declare phase, cadence, priority, read/write sets, dependencies and optional isolated RNG stream key. Earlier phase outputs become visible only to later systems; each tick commits state, event cursor and RNG atomically.

- [x] Add test-first integration cases for deterministic state hash, full rollback, stable system order, phase isolation and monthly cadence. RED recorded in CI run #16 (`50906395550`): missing state-hash module, 24 preceding tests passed.
- [x] Add deterministic phase ordering with stable priorities and dependency validation.
- [x] Add daily, weekly, monthly, quarterly and major-event cadence gates using the Gregorian baseline calendar.
- [x] Add staged writes for country/province/unit/war/treaty state and append-only event ledger.
- [x] Enforce declared RNG reads/writes and preserve independent, versioned streams in WorldState.
- [x] Enforce declared state read sets through a deep read-only view; nested entities, arrays, maps and sets cannot be mutated outside the staged writer.
- [x] Add O(1) campaign/ledger invariants at tick start and commit; leave high-cardinality conservation checks to changed-entity validators.
- [x] Verify atomic tick and rollback with CI run #23 (`50908196296`) and subsequent integration gate #31 (`50909428250`): 43/43 tests, TypeScript strict, ESLint and production build passed.

## Task 5 — Public engine API and headless harness

- [x] Test-first public API contracts for 365-day headless execution, stale revisions, actor isolation, event visibility and dependency boundary. RED recorded in CI run #28 (`50908526332`): engine entrypoint intentionally absent; pre-existing suites passed.
- [x] Export `createCampaign`, `submitCommand`, `advanceDays`, `getSnapshot` and `hashWorldState` from `src/simulation/index.ts`.
- [x] Implement an opaque `CampaignSession` whose authoritative WorldState, command ledger and event ledger stay inside a WeakMap.
- [x] Add cloned/frozen campaign initialization so external references cannot mutate engine-owned state.
- [x] Implement actor-scoped `ActorKnowledgeReadModel` with `knownAtDay`, public-release/acquisition validation, confidence, source version, licence, checksum, transformation version, uncertainty and lineage.
- [x] Preserve `unknown` as a status without substituting zero; future knowledge is excluded and expired assessments become `stale`.
- [x] Filter snapshot events by public/actor/internal visibility; never expose raw WorldState/WorldBaseline in normal snapshots.
- [x] Run a 365-day headless scenario and reject stale command revisions.
- [x] Assert the simulation source graph contains no React, Zustand, Three.js, DOM, IndexedDB or Supabase dependencies.
- [x] Verify GREEN in CI run #31 (`50909428250`): 43/43 tests, TypeScript strict, ESLint and production build passed.

## Completion gates

- [x] Tasks 1–5 have recorded RED → GREEN evidence.
- [x] Public interfaces match the consuming architecture contracts.
- [x] Deterministic daily replay and tick rollback tests pass.
- [ ] High-cardinality domain conservation invariants remain to be implemented with the owning country/economy/military systems.
- [ ] Performance is measured against a documented reference machine and representative province counts.
- [ ] No unresolved high-severity review finding remains after full engine integration.
- [ ] Final report lists exact commands, outputs, commits and known limitations.

## Mandatory World Baseline / Actor Knowledge contract

World Baseline is actual world state at 2025-01-01 00:00 UTC. Actor Knowledge is a separate actor-scoped model of what each government/player could access by that instant. Retrospective sources published later may refine baseline truth if they describe the epoch and pass provenance/licence review, but cannot seed initial Actor Knowledge without an evidenced acquisition path.

Facts retain `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, confidence, data class, source, licence, transformation version, uncertainty and lineage. AI and player decision-support receives only `ActorKnowledgeReadModel(actorId, asOfTick)`; never expose unfiltered WorldBaseline/WorldState truth or another actor's private knowledge. Unknown information stays unknown, not zero.
