# Population, Labor and National Economy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement population cohorts, labor allocation, sector output, market prices, trade flows, fiscal accounts, debt, inflation and infrastructure construction.

**Architecture:** Aggregate province-sector models with country consolidation. Demographic and economic systems run on declared daily/weekly/monthly cadences and reconcile through explicit ledgers.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01 and 02: it consumes the canonical WorldState, country/province IDs, province hierarchy and validated population/resource geography.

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

- Population totals must conserve except births, deaths and net migration.
- Mobilization must remove workers from civilian sectors only once.
- Production cannot consume unavailable materials, energy or transport.
- Budget surplus/deficit must reconcile to cash, reserves and debt.
- Unknown statistical fields must not be interpreted as zero.

---

### Task 1: Population cohorts and demography

**Files:**
Create `src/simulation/systems/population/cohorts.ts`, `demography.ts`, and unit/property tests.

**Interfaces:**
Export `PopulationCohorts`, `ageCohorts`, `applyBirthsDeathsMigration`; use age/sex where supported, employment and residence aggregates.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/population/cohorts.test.ts` covering: `population_identity_holds`, `cohort_aging_preserves_total_except_birth_death_migration`, `zero_population_province_is_valid`, `migration_debits_source_and_credits_destination`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/population`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/population`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Labor allocation and mobilization interface

**Files:**
Create `src/simulation/systems/economy/labor-allocation.ts` and tests.

**Interfaces:**
Export `allocateLabor(cohorts, sectorDemand, militaryDemand, policy): LaborAllocation`; return worker counts, unemployment and shortages by sector.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/economy/labor-allocation.test.ts` covering: `military_intake_reduces_available_labor_once`, `critical_worker_exemption_is_applied`, `labor_never_exceeds_available_population`, `sector_shortage_is_visible`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/economy/labor-allocation.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/economy/labor-allocation.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Sector production and resources

**Files:**
Create `src/simulation/systems/economy/production.ts`, `resources.ts`, and tests.

**Interfaces:**
Export `calculatePotentialOutput(inputs, parameters)` and `constrainOutputByCoverage(potential, coverage)`; use explicit units and recipe requirements.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/economy/production.test.ts` covering: `zero_essential_input_stops_output`, `output_is_monotonic_in_productivity_and_labor`, `output_never_exceeds_capacity_or_input_limits`, `no_double_counting_of_material_coverage`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/economy/production.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/economy/production.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Markets and trade allocation

**Files:**
Create `src/simulation/systems/economy/markets.ts`, `trade.ts`, and graph integration tests.

**Interfaces:**
Export `updateCommodityPrice`, `allocateImports`, `resolveTradeRoute`; constraints include supplier stock, route capacity, sanctions, access and FX.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/economy/markets.test.ts` covering: `zero_supply_uses_scarcity_ceiling`, `zero_demand_zero_supply_keeps_price`, `route_closure_reduces_only_affected_trade`, `imports_respect_capacity_and_contract`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/economy/markets.test.ts tests/integration/simulation/trade-flow.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/economy/markets.test.ts tests/integration/simulation/trade-flow.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Fiscal accounts, inflation and construction

**Files:**
Create `src/simulation/systems/economy/budget.ts`, `inflation.ts`, `construction.ts`, and tests.

**Interfaces:**
Export `closeFiscalPeriod`, `calculateInflationPressure`, `advanceConstruction`; maintain separate cash, reserve, debt and ledger balances.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/economy/budget.test.ts` covering: `surplus_reduces_debt_then_increases_reserves`, `deficit_draws_reserves_then_borrows`, `budget_identity_reconciles`, `construction_requires_reserved_inputs_and_completes_at_100_percent`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/economy/budget.test.ts tests/integration/simulation/economy-coupling.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/economy/budget.test.ts tests/integration/simulation/economy-coupling.test.ts`  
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
