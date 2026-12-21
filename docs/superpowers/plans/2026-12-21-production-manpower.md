# Recruitment, Training, Equipment and Defense Industry — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement conscription laws, voluntary recruitment, mobilization, training, reserves, equipment definitions, production queues, stockpiles, maintenance and arms trade.

**Architecture:** Manpower and equipment are conserved ledgers. Factories produce into stockpiles; formations receive equipment only through reservations, depots and transport.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01–03: it consumes deterministic commands/events, validated province/country state, cohort totals, labor allocation, budget and economic production constraints.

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

- Personnel cannot be counted simultaneously as civilian workers and active military.
- Training capacity and training duration constrain intake.
- Equipment produced is not instantly assigned to a unit.
- Exports and reinforcement cannot reserve the same stock twice.
- Unknown operational readiness must remain an estimate/range.

---

### Task 1: Recruitment eligibility and law model

**Files:**
Create `src/simulation/systems/recruitment/eligibility.ts`, `laws.ts`, and tests.

**Interfaces:**
Export `calculateEligibleManpower(cohorts, law, exemptions)` and `calculateRecruitmentCap`; parameters include age, health, citizenship, exemptions and willingness.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/recruitment/eligibility.test.ts` covering: `eligible_count_matches_cohort_formula`, `zero_eligible_pool_blocks_intake`, `law_cap_and_monthly_cap_are_enforced`, `willingness_is_bounded`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/recruitment/eligibility.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/recruitment/eligibility.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Mobilization and training pipeline

**Files:**
Create `src/simulation/systems/recruitment/mobilization.ts`, `training.ts`, and tests.

**Interfaces:**
Export `mobilize(state, target, deadline)` and `advanceTraining(pools, capacity, resources)`; training cohorts are unavailable to combat before graduation.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/recruitment/mobilization.test.ts` covering: `mobilization_is_idempotent`, `intake_never_exceeds_training_capacity`, `training_consumes_budget_food_equipment_and_instructor_capacity`, `graduation_moves_people_to_reserve_or_active_once`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/recruitment`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/recruitment`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Equipment catalog and production recipes

**Files:**
Create `src/simulation/domain/equipment-definition.ts`, `src/simulation/systems/production/recipes.ts`, and tests.

**Interfaces:**
Define equipment model ID, category, variant, recipe, capacity-days, resource use, service dates, maintenance, compatibility and normalized combat fields.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/equipment/catalog.test.ts` covering: `model_requires_stable_id_and_variant`, `recipe_units_are_explicit`, `unknown_count_is_not_zero`, `gameplay_stats_are_not_historical_claims`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/equipment/catalog.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/equipment/catalog.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Production queues and stockpile ledger

**Files:**
Create `src/simulation/systems/production/lines.ts`, `stockpile.ts`, and tests.

**Interfaces:**
Export `advanceProductionLine`, `reserveStock`, `shipStock`, `receiveShipment`; physical location/status tracked independently from reservations.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/production/stockpile.test.ts` covering: `production_consumes_recipe_inputs`, `output_enters_stockpile_only_on_completion`, `reserved_stock_is_not_double_allocated`, `shipment_loss_is_explicit`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/production`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/production`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Equipment assignment, repair and arms trade

**Files:**
Create `src/simulation/systems/military/equipment-allocation.ts`, `maintenance.ts`, `arms-trade.ts`, and integration tests.

**Interfaces:**
Export `allocateEquipmentToFormation`, `advanceRepair`, `executeArmsDelivery`; unit equipment ratio counts operational delivered items only.

- [ ] **Step 1: Write failing tests** in `tests/integration/simulation/equipment-pipeline.test.ts` covering: `unit_never_receives_unavailable_equipment`, `repair_consumes_parts_workshop_and_time`, `foreign_model_requires_compatible_spares_or_conversion`, `export_reduces_available_domestic_stock`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/simulation/equipment-pipeline.test.ts && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/simulation/equipment-pipeline.test.ts && npm run typecheck`  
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
