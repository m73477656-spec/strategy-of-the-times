# Application and Simulation Architecture

**Status:** Design proposal v0.1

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

WorldState contains campaign metadata (day, ruleset, data version, seed), countries, provinces, units, wars, treaties, markets, event cursor and RNG state. Static definitions (geometry, equipment base stats, country metadata) are loaded separately from mutable state and referenced by immutable content IDs.

Commands are discriminated unions: SetPolicy, SetTaxRate, SetBudgetAllocation, QueueConstruction, SetProductionLine, SetConscriptionLaw, Mobilize, RecruitUnit, AssignEquipment, MoveUnit, SetFrontOrder, ProposeTreaty, AcceptTreaty, DeclareWar, ImposeSanction, SetTradeContract and GrantTransitAccess. Each returns Accepted with effective tick or Rejected with stable reason code.

Snapshots carry campaign ID, monotonically increasing tick and revision. The client discards stale snapshots and rejects mismatched campaigns.

## 5. Deterministic execution

Use a documented PRNG (e.g. xoshiro256** with explicit 64-bit state) and independent streams keyed by subsystem/entity. Avoid Math.random, wall-clock time, locale-dependent sorting and nondeterministic reduction order.

Use integer minor units or fixed-point arithmetic (scale 1,000 or 10,000) for money, inventories and population fractions where practical. Geometry and visual interpolation may use IEEE floating point because they do not affect outcomes. Probability sampling uses deterministic integer thresholds.

Each tick runs against a working copy or staged write set. Validate invariants before commit. If a system fails, the tick is discarded and prior state/RNG remain valid.

## 6. System contracts

Each system declares ID, version, phase, read set, write set, run(context,state), emitted events, RNG streams and performance budget. A dependency graph validates producer/consumer order. Systems do not mutate shared objects in place.

## 7. Worker protocol

Requests: INIT_CAMPAIGN, SUBMIT_COMMAND, ADVANCE_TICKS, PAUSE, GET_SNAPSHOT, EXPORT_SAVE, IMPORT_SAVE. Responses: READY, COMMAND_RESULT, TICK_PROGRESS, SNAPSHOT, SAVE_DATA, ENGINE_ERROR.

Worker messages are processed serially. A stale expected revision is rejected or explicitly rebased by a documented policy, never silently applied to a different world.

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
