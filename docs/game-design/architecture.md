# Application and Simulation Architecture

**Status:** Version 1.0 design baseline for owner approval

## 1. Runtime boundaries

1. **Presentation runtime:** React 19, Zustand, React Three Fiber v9, UI routing, accessibility and rendering.
2. **Simulation runtime:** pure TypeScript engine in a Web Worker; command validation, tick scheduler, AI and snapshots.
3. **Persistence runtime:** IndexedDB repositories in main thread; serialized snapshots/events cross worker boundary.
4. **Build/content pipeline:** validation and compilation of world data, map geometry, localization and ruleset manifests.

The engine must run in Vitest and a headless harness without a browser. Worker orchestration is an adapter, not domain logic.

## 2. Dependency direction

React UI → Application client → Worker protocol → Engine.  
React UI → Map renderer → R3F/Three.js.  
Application client → Save repository → IndexedDB.

The engine imports only domain types, deterministic utilities and system modules. It must not import UI, worker globals, IndexedDB, Supabase or rendering libraries.

## 3. Proposed directory tree

```text
src/
  app/                 # App shell, providers, routing, layout
  features/
    world-map/          # Layers, picking, map interactions
    country-overview/
    province-inspector/
    economy-dashboard/
    diplomacy/
    military/
    production/
    politics/
    notifications/
  client/               # Game session, commands, snapshots, worker client
  simulation/
    engine/             # World creation, tick, scheduler, RNG, snapshots
    domain/              # IDs, world, country, province, population, units
    systems/
      diplomacy/ trade/ economy/ production/ construction/
      population/ recruitment/ logistics/ movement/ combat/
      occupation/ politics/ ai/
    math/                # Fixed point, curves, probability, units
  map/
    geometry/ topology/ projection/ picking/ materials/
  data/
    manifests/ countries/ provinces/ resources/ equipment/ scenarios/
  persistence/
    indexeddb/ migrations/ save-format/
  workers/              # Simulation worker and message protocol
  shared/               # Validation, serialization, errors, telemetry
tests/
  unit/ integration/ simulation/ browser/ fixtures/
scripts/
  validate-world-data.ts
  build-topology.ts
  validate-ruleset.ts
```

## 4. Core contracts

WorldState contains authoritative campaign metadata (day, ruleset, data version, seed), actual country/province/unit/war/treaty/market state, event cursor and RNG state. WorldBaseline is the immutable, versioned factual initial-world package. ActorKnowledge is a separate actor-scoped information store with acquisition history, confidence, estimates, unknowns and expiry. Static definitions are loaded separately and referenced by immutable content IDs. AI and ordinary player decision-support interfaces never receive the unfiltered WorldBaseline or WorldState.

Commands are discriminated unions: SetPolicy, SetTaxRate, SetBudgetAllocation, QueueConstruction, SetProductionLine, SetConscriptionLaw, Mobilize, RecruitUnit, AssignEquipment, MoveUnit, SetFrontOrder, ProposeTreaty, AcceptTreaty, DeclareWar, ImposeSanction, SetTradeContract and GrantTransitAccess. Each returns Accepted with effective tick or Rejected with stable reason code.

Snapshots carry campaign ID, monotonically increasing tick and revision. The client discards stale snapshots and rejects mismatched campaigns.

## 5. Deterministic execution

Use a documented PRNG (e.g. xoshiro256** with explicit 64-bit state) and independent streams keyed by subsystem/entity. Avoid Math.random, wall-clock time, locale-dependent sorting and nondeterministic reduction order.

Use domain-specific integer representations: population is whole persons; money is integer minor units of the declared accounting currency; physical inventories use declared smallest practical commodity units; normalized ratios/probabilities use fixed-point scale 10,000 (0–10,000 represents 0–1); percentages/rates use basis points where appropriate. Conversions are explicit and tested; no implicit floating-point rounding enters authoritative state. Geometry and visual interpolation may use IEEE floating point because they do not affect outcomes. Probability sampling uses deterministic integer thresholds.

Each tick runs against a working copy or staged write set. Validate invariants before commit. If a system fails, the tick is discarded and prior state/RNG remain valid.

## 6. System contracts

Each system declares ID, version, phase, read set, write set, run(context,state), emitted events, RNG streams and performance budget. A dependency graph validates producer/consumer order. Systems do not mutate shared objects in place.

## 7. Worker protocol

Requests: INIT_CAMPAIGN, SUBMIT_COMMAND, ADVANCE_TICKS, PAUSE, GET_SNAPSHOT, EXPORT_SAVE, IMPORT_SAVE. Responses: READY, COMMAND_RESULT, TICK_PROGRESS, SNAPSHOT, SAVE_DATA, ENGINE_ERROR. In release mode, GET_SNAPSHOT is an actor-scoped view request carrying actorId/asOfTick; it returns only that actor's permitted ActorKnowledgeReadModel projection and visible events. It must not serialize or expose raw WorldBaseline/WorldState truth to the player. Full authoritative state is available only inside the worker and through local save serialization, never through ordinary UI/AI query APIs.

Worker messages are processed serially. A stale expected revision is rejected or explicitly rebased by a documented policy, never silently applied to a different world. Snapshot filters, map overlays, country/province inspectors and event logs all use the same actor visibility policy; filtering only the AI planner while leaking hidden state through the UI is not acceptable.

## 8. Rendering

Use one geographic coordinate convention: longitude/latitude degrees, longitude normalized to [-180,180), latitude validated against source data. Projection to sphere coordinates is a dedicated adapter. Province picking resolves stable province IDs from mesh metadata or ID-buffer; never infer identity from feature order.

The flat map uses a separate projection adapter over canonical geometry. Political layers read owner/controller/claims from snapshots. Geometry is static/shared; material buffers update only for changed entities.

WebGL context loss, tab suspension and resize are normal lifecycle events. Recreating the renderer must not reset simulation state.

## 9. Persistence and Supabase boundary

IndexedDB stores campaign metadata, compressed snapshots, event segments, command history, content manifest references and migration journal. Saves include schema and engine/ruleset compatibility range. Migration is pure and tested. Corrupt or unsupported saves are not overwritten automatically.

Supabase, if enabled later, stores user identity, cloud-save metadata and uploaded save blobs. It is not queried on every tick. RLS binds saves to owners. Uploads use optimistic revisions and conflict copies; cloud sync never silently overwrites a newer local campaign.

## 10. Initial performance targets

Targets to measure on documented reference hardware:
- 196 country AI agents: average daily planning under 50 ms total.
- Daily tick median under 100 ms and p95 under 250 ms for initial province target.
- 60 FPS map target on mid-range desktop at normal zoom.
- Static geometry shared; no per-frame province-wide allocations.
- Snapshot serialization outside tick-critical section.

These are targets, not claims about current performance. Province count and reference hardware must be fixed before benchmarking.

## 11. Failure recovery

A failed worker restarts from last committed snapshot and RNG state. Failed tick is not partially persisted. If worker/client revisions diverge, request a fresh snapshot and disable commands until synchronized. If IndexedDB write fails, report unsaved progress and offer export; never show a successful save indicator.

## 12. Architecture acceptance tests

- Engine imports are free of React, DOM, Three.js, Zustand, IndexedDB and Supabase.
- Identical seed/scenario/command stream produces identical state hashes.
- Failed tick leaves state hash and RNG unchanged.
- Out-of-order worker messages cannot regress displayed revision.
- WebGL context recovery does not change simulation state.
- Save/load round-trip preserves state hash and pending command semantics.
- Every system write is covered by invariants and integration tests.
- Release worker snapshots and event streams enforce actor-scoped visibility; debug omniscience is inaccessible from player and AI interfaces.

## 13. Scale architecture and subsystem cadence — v1.0

The World Baseline epoch is 2025-01-01 00:00 UTC. Initial Actor Knowledge is separately evaluated as-of 2025-01-01 00:00 UTC for each actor. Retrospective sources published later may refine WorldBaseline if they describe the epoch and pass provenance/licence review, but cannot seed initial ActorKnowledge without an evidenced actor-specific acquisition path. Both datasets are frozen in versioned manifests; runtime network requests cannot mutate baseline truth.

The 196-state roster is a curated scenario registry, separate from map features, territorial entities and recognition records. Province count is not fixed until the archived boundary release and benchmark are audited. Current design benchmark scenarios are 20k, 50k, 75k and 100k provinces.

Use a structure-of-arrays layout for frequently updated numeric province fields (owner/controller indexes, control progress, population aggregates, infrastructure, unrest, local stock/production). Keep stable string IDs and rich metadata in immutable definition tables. Do not copy all province objects every tick. Use staged writes/deltas and a commit barrier; state rollback must include event cursor and RNG streams.

The campaign clock is daily, but system cadence is not uniformly daily:
- Daily: commands, diplomacy triggers, unit movement, active-front combat, active occupation/security, critical logistics, stockout/price response, event expiry.
- Weekly: non-active logistics recalculation, operational AI planning, selected market and labor reconciliation.
- Monthly: full fiscal close, sector accounts, wages, price-index reconciliation, recruitment law review, demographic cohort aging/migration settlement.
- Quarterly: slow demographic/health/education and infrastructure productivity recalibration.
- Every 30 days or on major event: strategic AI planning.
Every subsystem declares its cadence and the exact event that forces an early update. A cadence change is a ruleset change.

The engine must maintain incremental country/region aggregates and invalidate only affected dependencies. A daily tick must not allocate or traverse full render geometry. Geometry, adjacency, transport topology and source metadata are immutable campaign content.

## 14. Benchmark protocol and performance gates — v1.0

Reference hardware must be specified before accepting numerical targets: CPU model/core count, RAM, GPU, browser/version, viewport and power mode. Benchmark peace, economic shock, mobilization, one active front, multiple active fronts and mass mobilization scenarios at 20k/50k/75k/100k provinces.

Record p50/p95/p99 tick time, per-system CPU, AI CPU, allocations, heap high-water mark, garbage-collection pauses, snapshot bytes, worker message transfer, path cache hit rate, province hit-test latency, draw calls, GPU frame time and 30-minute memory drift.

The existing 100 ms median / 250 ms p95 daily-tick and 50 ms aggregate AI targets remain aspirational. They become acceptance limits only after a reference machine and a representative scenario are fixed. If a target is missed, optimize algorithm/cadence/caching first; do not silently skip systems or lower simulation fidelity.

## 15. Static data, provenance and licensing boundary — v1.0

Every campaign content package includes manifest version, exact source version/release, retrieval timestamp, checksum, licence/attribution, geographic coverage, transformation version, observation period, validAt, publishedAt, confidence, data class and provenance lineage. Actor knowledge records additionally store actorId, knownAt, acquisition source/event, expiry and assessment confidence. No global publishedAt cutoff governs WorldBaseline ingestion: later-published historical observations may describe the 2025 epoch. Such records are excluded from initial ActorKnowledge unless the actor's access by 2025-01-01 is documented.

The engine receives normalized immutable WorldBaseline definitions, mutable WorldState and separate ActorKnowledge stores; it does not fetch external datasets. AI planner interfaces accept only actor-scoped read models, never raw authoritative truth. A missing optional field is explicit unknown, not zero. Every estimate includes a range/method. Every gameplay coefficient is stored in a versioned ruleset.

## 16. Supabase boundary — v1.0

Supabase is not required for the single-player engine or local save system. No Supabase project, schema or migration is created as part of this design phase. If cloud identity/backup is approved later, Supabase stores account metadata and save blobs only; local IndexedDB and deterministic engine remain authoritative. Never send daily province state updates through Realtime/Postgres Changes.
