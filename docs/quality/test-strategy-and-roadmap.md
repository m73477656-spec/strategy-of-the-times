# Quality Strategy, Acceptance Gates and Development Roadmap

**Status:** Design proposal v0.1

## 1. Test pyramid

**Unit:** pure functions for fixed-point arithmetic, province control, recruitment caps, prices, supply, combat, treaty triggers and AI utility.

**Property-based:** population/resource/equipment conservation, no negative stockpiles, ownership uniqueness, graph/path legality and deterministic replay.

**Integration:** complete daily tick with synthetic fixtures explicitly marked as synthetic. Verify causal chains such as mobilization → labor → output → budget and factory production → stockpile → unit reinforcement.

**Simulation:** multi-year headless campaigns, fixed-seed scenario runs, regression hashes, parameter sweeps and AI performance.

**UI:** React Testing Library for command affordances, validation errors and accessibility. Playwright for start campaign, select country/province, issue command, advance day, inspect changed values, save, reload and verify state hash.

**Browser/visual:** globe load, country picking, political layer updates, flat projection, resize, WebGL context loss/recovery, keyboard navigation and reduced motion. Screenshots supplement but do not replace functional assertions.

## 2. TDD rule

Every behavior change: add smallest desired-behavior test; run and verify expected failure; implement minimum change; run focused test and subsystem suite; run relevant integration/property tests; run typecheck/lint/build; for UI run browser verification; review diff/contracts; commit one coherent task.

Do not begin an independent task while prior checks fail. Unexpected failure requires root-cause analysis before changing implementation.

## 3. Data validation gates

- Exactly 196 playable sovereign state IDs in launch roster.
- Unique internal IDs and declared ISO references.
- No duplicate country membership for a province.
- Valid geometry and non-empty geometry for map-enabled provinces.
- Valid region/country references and adjacency endpoints.
- No impossible self-adjacency unless explicitly tagged.
- Valid resource/population units and date coverage.
- Provenance for every factual field.
- License/attribution manifest for each external dataset.

GeoJSON feature count is not equal to playable state count. Dependencies, overseas territories, disputed areas and special features require explicit classification.

## 4. Subsystem quality gate

A subsystem is accepted only when domain contract/units are documented; positive, negative, empty and boundary tests exist; invariants pass; deterministic replay passes; no silent fallback remains; diagnostics expose causal inputs; UI explains invalid actions; performance budget is measured.

A playable slice is not accepted merely because the globe renders.

## 5. Phased roadmap

### Phase 0 — Design and data governance
Deliver approved GDD, architecture, units, launch roster policy, source/license registry, province-resolution decision and benchmark definition. Gate: owner approves design; data audit documents source coverage and gaps.

### Phase 1 — Engine kernel
Deliver strict TypeScript engine package, fixed-point utilities, seeded PRNG, command/event contracts, deterministic scheduler, state hash and atomic tick. Gate: replay equality and failed-tick rollback tests.

### Phase 2 — Canonical world and geography
Deliver 196-country registry, region/province schema, validated geometry, topology graph, country/province selection and owner/controller layers. Gate: data validation, topology and browser picking tests.

### Phase 3 — Population and economy
Deliver cohorts, labor allocation, sector production, markets, trade routes, budget, debt and construction. Gate: conservation and mobilization/economy coupling fixtures over multi-year runs.

### Phase 4 — Production and personnel
Deliver conscription laws, training, equipment catalog, production lines, stockpiles, maintenance and reinforcement. Gate: no unit receives unproduced/unavailable equipment; labor/budget consequences reconcile.

### Phase 5 — Military logistics and combat
Deliver unit hierarchy, movement, fronts, supply, combat, casualties, occupation and liberation. Gate: deterministic battles, route legality, supply conservation and ownership distinction.

### Phase 6 — Diplomacy, war and peace
Deliver relations, trust, treaties, alliances, guarantees, sanctions, war declarations, capitulation and peace settlements. Gate: treaty triggers, sanctions, war entry and atomic peace transfer tests.

### Phase 7 — Country AI and domestic politics
Deliver AI utility planner, strategic/operational/tactical layers, government stability, interest groups and crisis response. Gate: AI orders validated; 196-state benchmark within budget; stable multi-year runs.

### Phase 8 — Campaign UX and content
Deliver country dashboards, political/economic/military map modes, event log, tutorial, scenario setup, save/load and accessibility. Gate: end-to-end browser campaign flow passes; UI data traces to snapshots.

### Phase 9 — Calibration and release hardening
Deliver balance, performance optimization, save migrations, recovery, provenance and release pipeline. Gate: long-run simulations, browser matrix, migration suite and release checklist pass.

## 6. First vertical slice

Not a decorative globe. It must load validated real country/province metadata; select a country and inspect ownership; issue one real budget or construction command; advance one deterministic day; display a measurable state change; save/reload with identical state hash. This proves architecture/state flow before military complexity.

## 7. Benchmarks and release blockers

Benchmark on documented reference hardware: province count/vertex count, average/p95 tick, AI time by tier, snapshot size/serialization, map frame time at three zoom levels, memory after 30 minutes and 10 reloads, 10-year simulation invariant failures.

Release blockers: nondeterministic replay; state/stockpile/population/financial conservation failure; save/load mutation; UI reporting rejected command as accepted; worker divergence; wrong map selection; synthetic data presented as factual.

## 8. Change control

Each subsystem plan references design sections, interfaces, tests and acceptance. Balance parameters are versioned. Changes to tick order, fixed-point scale, province identity or ownership semantics require decision record and migration/replay compatibility review.
