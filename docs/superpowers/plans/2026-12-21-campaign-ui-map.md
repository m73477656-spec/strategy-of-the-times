# Campaign UI, Interactive Globe and Political Map — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the React 19 campaign shell, synchronized 3D globe/flat map, province/country picking, strategic overlays and actionable inspection panels.

**Architecture:** React owns presentation and interaction state; Zustand stores client-side UI/session state, not authoritative simulation data. R3F renders immutable snapshots and submits validated commands through the worker client.

**Tech Stack:** React 19, TypeScript strict, Vite, Zustand, Three.js, React Three Fiber v9, Web Workers, IndexedDB, Vitest, React Testing Library, Playwright. Domain logic is framework-independent.

**Spec:** `docs/game-design/GAME_DESIGN_DOCUMENT.md`, `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`, `docs/game-design/architecture.md`, and the subsystem document named by this plan.

## Dependencies

Depends on Plans 01–02 for worker/session protocol, stable entity IDs, geometry, topology and snapshot shape. Domain-specific dashboards bind as their corresponding system plans complete.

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

- Map selection must resolve stable IDs across LOD and data reordering.
- Owner, controller, administrator and claim layers must remain distinct.
- UI must never report success before a command result.
- WebGL context loss or resize must not reset simulation.
- Keyboard, focus, reduced-motion and mobile layout must be tested.

---

### Task 1: React app shell and client session

**Files:**
Create `src/app/App.tsx`, `src/app/providers.tsx`, `src/client/game-session.ts`, `src/client/worker-client.ts`, and RTL tests.

**Interfaces:**
Export typed session hooks for campaign status, command submission and immutable snapshot subscription; Zustand stores UI/session view state only.

- [ ] **Step 1: Write failing tests** in `tests/ui/app-shell.test.tsx` covering: `loading_error_and_ready_states_render`, `stale_snapshot_is_ignored`, `rejected_command_is_visible`, `engine_state_is_not_mutated_by_ui_store`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/ui/app-shell.test.tsx`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/ui/app-shell.test.tsx`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 2: Globe renderer and LOD

**Files:**
Create `src/features/world-map/GlobeCanvas.tsx`, `src/map/render/globe-scene.tsx`, `src/map/render/lod-controller.ts`, and component tests.

**Interfaces:**
R3F scene consumes canonical geometry and read-only map snapshot; LOD depends on camera distance and selected region.

- [ ] **Step 1: Write failing tests** in `tests/ui/world-map/globe.test.tsx` covering: `selected_province_remains_stable_across_lod`, `geometry_is_shared_not_rebuilt_per_frame`, `webgl_context_recovery_preserves_selection_and_session`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/ui/world-map/globe.test.tsx`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/ui/world-map/globe.test.tsx`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 3: Flat political map and synchronized selection

**Files:**
Create `src/features/world-map/FlatMap.tsx`, `src/map/projection/flat-projection.ts`, and projection tests.

**Interfaces:**
Flat map uses the same canonical province IDs/geometry and a separate projection adapter; globe and flat map share selection state.

- [ ] **Step 1: Write failing tests** in `tests/unit/map/projection/flat-projection.test.ts` covering: `same_province_selected_in_both_views`, `dateline_geometry_projects_without_world_spanning_sliver`, `projection_does_not_change_province_identity`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/map/projection tests/ui/world-map/flat-map.test.tsx`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/map/projection tests/ui/world-map/flat-map.test.tsx`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 4: Picking and strategic overlays

**Files:**
Create `src/map/picking/spatial-index.ts`, `src/features/world-map/layers/`, and tests.

**Interfaces:**
Picking uses spatial index or ID buffer and returns stable ProvinceId; overlays read owner/controller/claims/terrain/population/economy/supply/front snapshots.

- [ ] **Step 1: Write failing tests** in `tests/unit/map/picking/spatial-index.test.ts` covering: `ocean_click_returns_no_province`, `holes_do_not_pick_polygon`, `owner_and_controller_layers_differ_during_occupation`, `layer_data_matches_snapshot_revision`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/unit/map/picking tests/ui/world-map/layers.test.tsx`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/unit/map/picking tests/ui/world-map/layers.test.tsx`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 5: Country/province inspectors and command panels

**Files:**
Create `src/features/country-overview/`, `src/features/province-inspector/`, `src/features/military/`, `src/features/economy-dashboard/`, and RTL tests.

**Interfaces:**
Inspector fields include units, reference period, provenance class and modifiers; command panels explain disabled conditions and await worker results.

- [ ] **Step 1: Write failing tests** in `tests/ui/province-inspector.test.tsx` covering: `province_inspector_shows_owner_controller_admin`, `unknown_value_not_displayed_as_zero`, `disabled_command_has_reason`, `command_success_only_after_engine_acceptance`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx vitest run tests/ui && npm run typecheck`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx vitest run tests/ui && npm run typecheck`  
Expected: PASS with no skipped assertions or swallowed errors.

- [ ] **Step 5: Run typecheck and inspect the diff.**

Run: `npm run typecheck`  
Expected: exit code 0; no unrelated files changed.

- [ ] **Step 6: Commit this task as one coherent change.**

### Task 6: Browser visual/accessibility verification

**Files:**
Create Playwright specs in `tests/browser/campaign-map.spec.ts` and screenshot fixtures.

**Interfaces:**
Test full campaign route at desktop/mobile sizes, keyboard selection, resize, WebGL context loss, reduced motion and overlays.

- [ ] **Step 1: Write failing tests** in `tests/browser/campaign-map.spec.ts` covering: `select_country_then_province`, `switch_globe_and_flat_map_preserves_selection`, `keyboard_focus_visible`, `reduced_motion_disables_camera_spin`, `context_loss_does_not_reset_game`.

- [ ] **Step 2: Run the focused tests and verify the expected failure.**

Run: `npx playwright test tests/browser/campaign-map.spec.ts`  
Expected: FAIL because the target behavior is not implemented. Record the observed failure before proceeding.

- [ ] **Step 3: Implement the minimum production code** in the exact files listed above. Keep the public interface stable and preserve the global constraints.

- [ ] **Step 4: Run focused tests and the relevant subsystem suite.**

Run: `npx playwright test tests/browser/campaign-map.spec.ts`  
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
