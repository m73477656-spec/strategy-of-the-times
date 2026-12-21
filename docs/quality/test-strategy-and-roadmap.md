# Quality Strategy, Acceptance Gates and Development Roadmap

**Status:** Version 1.0 design baseline for owner approval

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
- Provenance for every factual field, including separate World Baseline and actor-scoped Actor Knowledge metadata.
- License/attribution manifest for each external dataset.

GeoJSON feature count is not equal to playable state count. Dependencies, overseas territories, disputed areas and special features require explicit classification.

## 4. Subsystem quality gate

A subsystem is accepted only when domain contract/units are documented; positive, negative, empty and boundary tests exist; invariants pass; deterministic replay passes; no silent fallback remains; diagnostics expose causal inputs; UI explains invalid actions; performance budget is measured.

A playable slice is not accepted merely because the globe renders.

## 5. Phased roadmap

### Phase 0 — Design and data governance
Maintain the approved GDD and architecture; close the political roster, commercial source/licence audit, source coverage, and 20k/50k/75k/100k benchmark-methodology gates. Gate: owner explicitly approves the roster/source/count decisions; World Baseline and Actor Knowledge contracts and no-leak tests are accepted.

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


## 9. Approved dependency DAG and ten implementation plans — v1.0

Implementation order is a dependency graph, not a calendar promise:

```mermaid
flowchart TD
  P1[01 Engine Kernel] --> P2[02 World and Geography]
  P1 --> P3[03 Population and Economy]
  P2 --> P3
  P3 --> P4[04 Production and Manpower]
  P2 --> P5[05 Military and Logistics]
  P3 --> P5
  P4 --> P5
  P1 --> P6[06 Diplomacy and Politics]
  P2 --> P6
  P3 --> P6
  P5 --> P6
  P3 --> P7[07 Country AI]
  P4 --> P7
  P5 --> P7
  P6 --> P7
  P1 --> P8[08 Campaign UI and Map]
  P2 --> P8
  P1 --> P9[09 Persistence and Saves]
  P7 --> P10[10 Integration and Performance]
  P8 --> P10
  P9 --> P10
```

The ten executable plans are:
1. [Engine Kernel](../superpowers/plans/2026-12-21-engine-kernel.md)
2. [World and Geography](../superpowers/plans/2026-12-21-world-geography.md)
3. [Population and Economy](../superpowers/plans/2026-12-21-population-economy.md)
4. [Production and Manpower](../superpowers/plans/2026-12-21-production-manpower.md)
5. [Military, Logistics and War](../superpowers/plans/2026-12-21-military-logistics-war.md)
6. [Diplomacy and Politics](../superpowers/plans/2026-12-21-diplomacy-politics.md)
7. [Country AI](../superpowers/plans/2026-12-21-country-ai.md)
8. [Campaign UI and Map](../superpowers/plans/2026-12-21-campaign-ui-map.md)
9. [Persistence and Saves](../superpowers/plans/2026-12-21-persistence-save.md)
10. [Integration and Performance](../superpowers/plans/2026-12-21-integration-performance.md)

A plan is executable only after its upstream dependency gates pass. Each task follows red→green TDD, typecheck, diff review and one coherent commit. Plans are not authorization to begin implementation before owner approval.

## 10. Final project-level acceptance gates — v1.0

- [ ] The exact 196-country playable roster and disputed-status policy are approved.
- [ ] The pre-2025 boundary release, per-file licenses and checksums are archived.
- [ ] Hybrid province split rules are reproducible; final province count is benchmarked.
- [ ] World Baseline and actor-scoped Actor Knowledge are separate, with retrospective late-published facts permitted only for baseline truth unless an earlier actor access path is proven.
- [ ] Every fact/estimate/gameplay value has the correct category and provenance.
- [ ] Population, money, resource, equipment, movement, control and ownership invariants pass.
- [ ] Daily/weekly/monthly/quarterly cadence is implemented without skipped mandatory systems.
- [ ] Benchmarks include 20k/50k/75k/100k provinces and all 196 country actors, with measured results separated from workload projections.
- [ ] Browser QA covers globe and flat map, selection, overlays, context loss, keyboard and reduced motion.
- [ ] Save/load and replay preserve deterministic state hash and RNG/event cursors.
- [ ] All source licenses permit the intended redistribution and commercial use.
- [ ] No critical test, provenance, migration, determinism or performance blocker is waived silently.


## 11. Temporal-information test gate

Before the country AI, intelligence, economy and diplomacy are accepted, the test suite must prove:
- late-published historical evidence can improve World Baseline when it describes the 2025 epoch, while remaining absent from initial Actor Knowledge;
- public release timing gates each actor's knowledge;
- private intelligence is visible only to the acquiring actor or explicit recipients;
- AI receives an actor-scoped read model and has no access to omniscient WorldBaseline/WorldState interfaces;
- a secret treaty, hidden deployment or private stockpile can exist in truth without being visible to every country;
- stale/unknown reports remain distinct from true zero values;
- save/reload and seeded replay preserve per-actor knowledge, source lineage and acquisition events.

## 12. Supporting content and gate documents

- Political proposal: [196-country roster](../game-design/country-roster-196.md).
- Boundary rights review: [geodata source and licence audit](../game-design/geodata-source-license-audit.md).
- Benchmark design: [province-scale benchmark methodology](province-scale-benchmark-methodology.md).
- Temporal source contract: [World Baseline and Actor Knowledge](../game-design/2025-world-data-and-province-resolution.md).
