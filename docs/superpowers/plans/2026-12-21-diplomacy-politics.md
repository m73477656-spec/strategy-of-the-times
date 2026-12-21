# Diplomacy, Treaties, Sanctions and Domestic Politics — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement bilateral relations, trust/tension, recognition, treaties, alliances, guarantees, sanctions, negotiations, domestic legitimacy and political crises.

**Architecture:** Diplomatic records are directional and time-aware. Treaties and guarantees are explicit state machines; sanctions alter concrete trade/finance/technology flows and create costs for all sides.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01–03 and Plan 05: it consumes state identity, economic/trade exposure, war participants, occupation/control events and command/event contracts.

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

- Opinion, trust, threat and recognition must not collapse into one relation score.
- Treaty signature, ratification and entry into force are distinct.
- Defensive guarantees must not auto-trigger for unrelated offensive wars.
- Sanctions must target covered flows and impose reciprocal costs.
- Political instability must not cause arbitrary automatic regime collapse.

---

### Task 1: Bilateral relation model

**Files:**
Create `src/simulation/domain/diplomacy.ts`, `src/simulation/systems/diplomacy/relations.ts`, and tests.

**Interfaces:**
Export `updateBilateralRelation(a,b,events,tick)`; each directional record stores opinion, trust, threat, tension, dependence, compliance, recognition and expiring modifiers.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/diplomacy/relations.test.ts` covering: `opinion_and_trust_change_independently`, `modifier_expires_at_exact_tick`, `A_to_B_differs_from_B_to_A`, `unknown_recognition_is_not_recognized`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/diplomacy/relations.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/diplomacy/relations.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Treaties, blocs and guarantees

**Files:**
Create `src/simulation/systems/diplomacy/treaties.ts`, `alliances.ts`, `guarantees.ts`, and tests.

**Interfaces:**
Export `proposeTreaty`, `ratifyTreaty`, `evaluateTreatyObligations`, `evaluateGuaranteeTrigger`; each treaty article has effective dates and trigger scope.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/diplomacy/treaties.test.ts` covering: `signed_but_unratified_treaty_not_active`, `defensive_clause_requires_matching_trigger`, `state_succession_uses_explicit_rule`, `breach_emits_causal_event`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/diplomacy/treaties.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/diplomacy/treaties.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Sanctions and strategic dependence

**Files:**
Create `src/simulation/systems/diplomacy/sanctions.ts`, `dependence.ts`, and economy integration tests.

**Interfaces:**
Export `applySanctionToFlows`, `calculateStrategicLeverage`; scope includes goods, routes, finance, technology, arms and entities; include leakage/substitution/enforcement.

- [ ] **Step 1: Write failing tests** in `tests/integration/simulation/sanctions-trade.test.ts` covering: `only_covered_flows_are_blocked`, `alternative_supplier_capacity_is_respected`, `sanctioning_state_pays_export_and_price_cost`, `humanitarian_exemption_is_scoped`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/simulation/sanctions-trade.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/simulation/sanctions-trade.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Negotiation and peace offers

**Files:**
Create `src/simulation/systems/diplomacy/negotiation.ts`, `peace-offers.ts`, and tests.

**Interfaces:**
Export `scoreNegotiationOffer(side, offer, context)` with utility breakdown and deterministic acceptance draw; territory transfer delegates to atomic world command.

- [ ] **Step 1: Write failing tests** in `tests/unit/simulation/diplomacy/negotiation.test.ts` covering: `same_seed_same_offer_same_decision`, `offer_cannot_transfer_unowned_province`, `domestic_cost_affects_acceptance`, `accepted_offer_applies_atomically`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/simulation/diplomacy/negotiation.test.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/simulation/diplomacy/negotiation.test.ts`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Domestic politics and crisis

**Files:**
Create `src/simulation/systems/politics/legitimacy.ts`, `stability.ts`, `interest-groups.ts`, and tests.

**Interfaces:**
Export `updateLegitimacy`, `updateStability`, `evaluatePoliticalCrisis`; regime institutions and group mobilization gate outcomes.

- [ ] **Step 1: Write failing tests** in `tests/integration/simulation/politics-coupling.test.ts` covering: `economic_shock_changes_support_with_lag`, `low_stability_increases_crisis_risk_not_certain_collapse`, `group_power_and_policy_disutility_are_bounded`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/integration/simulation/politics-coupling.test.ts && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/integration/simulation/politics-coupling.test.ts && npm run typecheck`  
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
