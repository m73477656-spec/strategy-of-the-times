# Military, Logistics, Combat and Territorial Control — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement formation organization, legal movement, dynamic fronts, supply networks, combat resolution, casualties, occupation, liberation, capitulation and armistice.

**Architecture:** Military operations run over the canonical province/transport graph. Logistics, movement, combat and control are separate but coupled systems; combat never directly changes legal ownership.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01–04: it consumes world topology, transport graph, economic resources, manpower pools, equipment definitions, stockpiles and reinforcement contracts.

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

- No unit can move through a closed border or neutral territory without access.
- Supply cannot exceed source stock or edge capacity.
- Encirclement must emerge from graph connectivity, not a visual heuristic.
- Combat results must be deterministic and losses capped by committed strength.
- Occupation/control must not imply annexation or legal ownership transfer.

---

### Task 1: Formation hierarchy and orders

**Files:**
Create `src/simulation/domain/formation.ts`, `src/simulation/systems/military/orders.ts`, and tests.

**Interfaces:**
Define service/theater/army group/army/corps/division/brigade references; `issueOrder` validates command, location, status and expiry.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/military/formation.test.ts` covering: `formation_parent_graph_is_acyclic`, `invalid_order_returns_reason`, `subordinate_strength_reconciles_to_parent`, `stale_order_expires`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/military/formation.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/military/formation.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Pathfinding and movement

**Files:**
Create `src/simulation/systems/military/pathfinding.ts`, `movement.ts`, and graph tests.

**Interfaces:**
Export `findLegalRoute(graph, from, to, accessContext)` and `advanceMovement(formation, route, dailyBudget)`; time factors multiply travel time, not speed.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/military/movement.test.ts` covering: `closed_border_blocks_route`, `corner_touch_is_not_land_adjacency`, `supply_below_one_increases_travel_time`, `movement_consumes_transport_capacity`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/military/movement.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/military/movement.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Supply network allocation

**Files:**
Create `src/simulation/systems/logistics/supply.ts`, `flow-allocation.ts`, and tests.

**Interfaces:**
Export `allocateSupply(network, depots, demands): SupplyAllocation`; implement deterministic capacity-constrained flow and stable priority/tie-break rules.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/logistics/supply.test.ts` covering: `delivered_never_exceeds_source_or_edge_capacity`, `cut_route_reduces_delivery`, `priority_order_is_deterministic`, `unit_held_stock_survives_route_cut`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/logistics`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/logistics`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Fronts and combat

**Files:**
Create `src/simulation/systems/military/fronts.ts`, `combat.ts`, and battle fixtures.

**Interfaces:**
Export `rebuildFronts`, `resolveBattle`; combat power uses strength/equipment/readiness/organization/morale/supply/doctrine/command/terrain; loss fractions identify the receiving side.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/military/combat.test.ts` covering: `same_seed_same_battle_same_result`, `supply_and_entrenchment_change_outcome_direction`, `losses_cannot_exceed_committed_strength`, `battle_updates_control_pressure_not_owner`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/military/combat.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/military/combat.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Occupation, resistance and war termination

**Files:**
Create `src/simulation/systems/occupation/control.ts`, `resistance.ts`, `capitulation.ts`, `armistice.ts`, and integration tests.

**Interfaces:**
Export `advanceControlProgressByCandidate`, `resolveOccupation`, `evaluateCapitulation`, `signArmistice`; ownership changes only through treaty/transfer commands.

- [ ] **Step 1: Write failing tests** in `tests/integration/simulation/occupation-war.test.ts` covering: `two_competing_occupiers_have_separate_progress`, `no_presence_cannot_capture`, `armistice_stops_combat_but_keeps_occupation`, `control_change_never_changes_owner`, `liberation_is_explicit`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/simulation/occupation-war.test.ts && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/simulation/occupation-war.test.ts && npm run typecheck`  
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
