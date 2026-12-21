# Country Artificial Intelligence — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement deterministic strategic, operational and tactical AI for all 196 countries using the same command validators and simulation constraints as the player.

**Architecture:** AI reads versioned strategic projections and proposes bounded command sets. Strategic, operational and tactical planning run at different cadences; mandatory world simulation continues for every country.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 03–06: AI decision candidates require economy, manpower, military/logistics, diplomacy, domestic politics and their command validators.

## Global Constraints

- Campaign start and initial knowledge cutoff are 2025-01-01 00:00 UTC.
- Playable roster is exactly 196 only after explicit roster-manifest validation.
- Data categories are verified, estimate and gameplay; never conflate them.
- Every factual value has provenance, publication/reference dates, license, checksum and lineage.
- Province resolution uses hybrid ADM2 plus approved selective subdivision; count remains a benchmark decision.
- Engine imports no React, Zustand, Three.js, DOM, IndexedDB or Supabase.
- All game state mutation uses validated commands and atomic deterministic ticks.
- All random outcomes use explicit seeded PRNG streams; no Math.random or wall-clock game logic.
- Population, stockpiles, equipment, finance and territorial ownership must reconcile.
- Supabase is deferred; local single-player simulation and IndexedDB remain authoritative.
- TDD is mandatory: write test, run and observe failure, implement minimum change, rerun focused and integration tests, then commit.
- No branch merge, PR close, or change to the five legacy feature branches without owner approval.

## Review Focus

- AI must never mutate world state directly.
- Identical seed, state and command history must reproduce decisions.
- Dormant strategic planning must not freeze country simulation.
- Planning budgets must be measurable and bounded.
- AI must respect economy, manpower, stockpile, supply, treaty and movement constraints.

---

### Task 1: AI state and utility framework

**Files:**
Create `src/simulation/systems/ai/ai-state.ts`, `utility.ts`, and tests.

**Interfaces:**
Define `CountryAIState`, `StrategicGoal`, `CandidateAction`; export `scoreAction(action, context, weights): UtilityBreakdown`.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/ai/utility.test.ts` covering: `utility_components_are_explainable`, `weights_and_scores_are_bounded`, `same_inputs_same_score`, `invalid_action_is_filtered`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/ai/utility.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/ai/utility.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Strategic planner

**Files:**
Create `src/simulation/systems/ai/strategic-planner.ts` and scenario tests.

**Interfaces:**
Export `planStrategicActions(countryId, readModel, budget, rng): GameCommand[]`; schedule every 30 days or major event.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/ai/strategic-planner.test.ts` covering: `chooses_feasible_budget_policy`, `does_not_spend_reserved_cash`, `stable_tie_break_by_seed_and_actor_id`, `no_plan_when_no_valid_candidate`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/ai/strategic-planner.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/ai/strategic-planner.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Operational planner

**Files:**
Create `src/simulation/systems/ai/operational-planner.ts`, `threat-map.ts`, and tests.

**Interfaces:**
Export `planOperationalOrders(countryId, theater, readModel, budget, rng)`; weekly and daily for active theaters; cache by dependency versions.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/ai/operational-planner.test.ts` covering: `does_not_order_unreachable_front`, `supply_deficit_changes_operational_plan`, `uses_treaty_access_and_transport_capacity`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/ai/operational-planner.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/ai/operational-planner.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Tactical planner and command execution

**Files:**
Create `src/simulation/systems/ai/tactical-planner.ts`, `command-emitter.ts`, and tests.

**Interfaces:**
Export `planTacticalOrders(activeFormations, context, budget, rng)`; outputs pass through normal command validation and become effective next tick.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/ai/tactical-planner.test.ts` covering: `ai_command_uses_player_validator`, `cannot_create_units_or_equipment`, `cannot_bypass_border_or_supply_rules`, `over_budget_reduces_optional_search_only`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/ai/tactical-planner.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/ai/tactical-planner.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: 196-country benchmark and multi-year behavior

**Files:**
Create `tests/simulation/ai-world-benchmark.test.ts` and deterministic scenario fixtures.

**Interfaces:**
Benchmark all 196 actors under peace, crisis and multi-front war; report strategic/operational/tactical CPU separately.

- [ ] **Step 1: Write failing tests** in `tests/simulation/ai-world-benchmark.test.ts` covering: `all_196_countries_continue_simulating`, `planner_budget_is_reported`, `10_year_seeded_run_has_no_invariant_failures`, `same_seed_replay_hash_matches`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npm run test:simulation -- tests/simulation/ai-world-benchmark.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npm run test:simulation -- tests/simulation/ai-world-benchmark.test.ts`  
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

