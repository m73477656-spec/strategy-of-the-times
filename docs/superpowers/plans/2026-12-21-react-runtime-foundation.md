# React Runtime Foundation Implementation Plan

> **For agentic workers:** Follow the approved Strategy of the Times design baseline and implement each task test-first. Steps use checkbox syntax.

**Goal:** Establish a reproducible React 19 + TypeScript strict + Vite + Zustand + R3F runtime that is ready to host the independent simulation engine without pretending unimplemented systems already exist.

**Architecture:** The first commit establishes tooling and executable acceptance tests. The next commit implements a small accessible application shell and UI-only Zustand state. The simulation engine remains independent and is introduced through the existing engine-kernel plan.

**Tech Stack:** React 19, TypeScript 5.9 strict, Vite 8, Zustand 5, Three.js 0.187, React Three Fiber 9, Vitest 5, React Testing Library, Playwright, ESLint 10.

**Spec:** `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md` and `docs/game-design/architecture.md`.

## Global Constraints

- Engine/domain code must not import React, Zustand, Three.js, DOM, Web Workers, IndexedDB or Supabase.
- The UI Zustand store owns presentation state only; it is not authoritative campaign state.
- The initial World Baseline epoch is 2025-01-01 00:00 UTC; scenario date remains configurable.
- Unknown factual values remain unknown; no made-up country, population, GDP, resource or military data.
- No runtime network ingestion of authoritative world data.
- A map is not marked loaded until source release, checksums, licence and normalized artifacts pass validation.
- Supabase is deferred; IndexedDB and deterministic local simulation are the single-player authority.
- Every behavior change follows RED → GREEN → REFACTOR and is verified by fresh command output.

## Review Focus

- A missing scenario must not be shown as an active or zero-valued campaign.
- Missing world data must be explicitly unknown rather than rendered as a blank/fictional political map.
- Navigation state must not leak into or mutate campaign state.
- The app must remain usable with keyboard navigation and a narrow viewport.
- The development shell must not import browser-only rendering packages into the simulation domain.

---

### Task 1: Toolchain and acceptance tests

**Files:**
- Create: `package.json`, `index.html`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `playwright.config.ts`
- Create: `.github/workflows/quality.yml`
- Create: `src/test/setup.ts`, `src/App.test.tsx`, `e2e/app-shell.spec.ts`

**Interfaces:**
- `npm run dev`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test:run`, `npm run e2e`.
- Tests define the initial shell contract before an App implementation exists.

- [x] Add pinned package/tooling configuration and acceptance tests before application implementation.
- [x] Run the shell tests and confirm they fail because `src/App.tsx` is missing (GitHub Actions run 50899359803, Vitest failed to resolve `./App` from `src/App.test.tsx`).
- [x] Add the application implementation in Task 2.
- [x] Diagnose and fix test isolation: Zustand's module-level store persisted navigation between tests; setup resets `activeView` in `beforeEach`.
- [x] Pin npm dependency graph in `package-lock.json` using CI and verify clean `npm ci`.

### Task 2: Accessible shell and presentation state

**Files:**
- Create: `src/main.tsx`, `src/App.tsx`, `src/app/state/ui-store.ts`
- Create: `src/app/components/AppShell.tsx`, `src/app/components/StatusCard.tsx`
- Create: `src/app/styles/tokens.css`, `src/app/styles/app.css`

**Interfaces:**
- `App` renders the application shell.
- `useUiStore` owns `activeView: "overview" | "development"` and `setActiveView(view)`.
- The shell renders truthful setup state only; it contains no fabricated campaign statistics.

- [x] Implement the shell to satisfy unit and browser acceptance tests.
- [x] Add desktop/narrow viewport navigation tests; 390px mobile test passes in Chromium (run 50900211577).
- [x] Detect missing stylesheet imports with a computed-style regression test (run 50901290790: expected #0b1117, received transparent).
- [x] Import the design token and application styles from `src/main.tsx`.
- [x] Verify post-fix quality CI run #6 (`50902140116`) and Chromium browser run (`50902140160`); both completed successfully.
- [x] Keep browser smoke tests in a separate path-filtered workflow so engine-only commits avoid browser provisioning.

## Completion gate

- [x] Three UI unit tests and three Chromium smoke tests pass; no skipped assertions or swallowed exceptions.
- [x] TypeScript strict check, ESLint and production build pass in quality CI run #6.
- [x] Playwright smoke tests pass in Chromium after the stylesheet fix (browser run `50902140160`).
- [x] The UI clearly communicates that campaign and world data are not yet initialized.
- [x] No changes are made to main, docs/game-design-architecture, or PR #1–#5.
