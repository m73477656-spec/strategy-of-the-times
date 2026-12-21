# Strategy of the Times — Master Design Specification

**Status:** Version 1.0 — proposed final architecture/GDD baseline for owner approval  
**Version:** GDD / Architecture 1.0  
**Date:** 2026-12-21  
**Implementation status:** Design only; no game code is authorized.

## 1. Intent and experience

Build a systemic, deterministic global grand-strategy simulation in which the player governs one state in a world of 196 playable sovereign states. The world is represented by a politically selectable 3D globe and flat political map. The game simulates territory, population, state capacity, economy, production, logistics, diplomacy, military operations, domestic politics and AI countries as one coupled system.

This is not a map with decorative statistics. Decisions must have causal consequences: mobilization removes workers from the civilian economy; industrial expansion competes for capital, energy and materials; military operations consume stockpiles and transport capacity; occupation changes extraction, resistance and legitimacy; sanctions alter trade routes and production inputs; diplomatic commitments constrain future choices.

The simulation targets long campaigns and inspectable causality. Players must be able to answer why an outcome occurred by inspecting modifiers, flows, orders, events and history.

## 2. Goals

- Support exactly 196 playable sovereign-state records in the canonical launch roster.
- Model a hierarchy of sovereign states, administrative regions, game provinces, map geometry and transport graph.
- Distinguish legal sovereignty, administration, military control and claims.
- Provide deterministic daily simulation, meaningful player orders and AI decisions.
- Couple economy, population, production, diplomacy, military logistics and politics.
- Support war declaration, fronts, movement, supply, combat, capitulation, armistice, occupation and peace settlement.
- Make production, stockpiles, equipment quality, manpower and maintenance constrain military capability.
- Support save/load, event history, replayable command sequences and data migrations.
- Keep simulation independent from rendering, UI, browser storage and Supabase.

## 3. Non-goals for the first playable campaign

Multiplayer, real-time PvP, user-generated scripting, mod marketplace, mobile-native client, tactical soldier-level combat, per-building city simulation and exact reproduction of every historical leader or weapon variant are excluded until the systemic campaign is stable. Live external data ingestion during a campaign is also excluded: start-date datasets are versioned and frozen per save.

## 4. Approved technology and architecture constraints

- TypeScript strict, React 19, Vite, Zustand.
- Three.js with React Three Fiber v9.
- Web Worker for simulation execution.
- Vitest, React Testing Library and Playwright.
- IndexedDB for local saves and campaign snapshots.
- Supabase is optional later for identity and cloud backup metadata, never authoritative for an active tick.

The engine imports no React, Zustand, Three.js, DOM or Supabase modules. Commands are the only supported way to mutate player-controlled state. Systems execute in a documented deterministic order. Rendering is a projection of read-only snapshots. Map geometry is not the authoritative source of ownership, adjacency or movement cost. All random decisions use explicit seeded PRNG streams. Saves include schema, engine, ruleset, content-data versions and RNG state.

## 5. Approaches considered

### A. Continue browser globe MVP
Reuse the Vanilla JS Three.js implementation as application foundation. Rejected because imperative DOM and map lifecycle are incompatible with the approved React/R3F architecture and would let the globe dictate the rest of the design.

### B. Clean architecture on main, selective reuse — selected
Create a new React/TypeScript architecture from main. Port only verified geography assets, algorithms and test cases after review. This preserves useful work while avoiding incompatible structure and branch coupling.

### C. Extend TypeScript/Supabase foundation
Rejected as application foundation because it is not a React client and its auth/persistence concerns are not the core simulation. Its typed Supabase patterns may be reviewed later; no PR is merged as a shortcut.

## 6. Core gameplay loop

1. Inspect national dashboards and world map.
2. Set domestic policy: taxes, spending, laws, mobilization, industrial priorities and diplomatic posture.
3. Issue commands: construction, production, trade, research, recruitment, movement, diplomacy and military plans.
4. Advance simulation time.
5. Resolve scheduled daily systems in deterministic order.
6. Review alerts, events, changed indicators, fronts, market changes and AI actions.
7. Adjust policy and orders.

The calendar advances in daily ticks. A tick is atomic: either all system updates and the resulting snapshot commit, or the tick is discarded and the prior state remains valid.

## 7. Canonical world model

The 196 playable states use stable internal IDs, not display names or map feature order. ISO-3166 alpha-3 is a cross-reference, not a primary key. Historical names and boundary changes use dated records.

A province has stable ID, parent region, geometry reference, centroid, legal owner, controller, administrator, population cohorts, workforce, development, terrain, climate, strategic tags, resource deposits, infrastructure, transport links, claims and occupation state.

Definitions:
- **Owner:** state holding scenario-defined legal sovereignty.
- **Controller:** actor exercising effective military control.
- **Administrator:** authority operating civil administration.
- **Claimant:** state with an active territorial claim.
- **Occupier:** foreign belligerent exercising hostile occupation.

Military occupation alone never changes legal ownership. Ownership changes only through validated treaty, annexation, decolonization, dissolution or explicit scenario event.

## 8. Simulation model and tick order

The simulation is discrete-time, deterministic and aggregate. Daily phases:

1. Validate and apply queued commands.
2. Resolve diplomacy, treaties, declarations and embargo changes.
3. Update market access, trade routes and resource allocation.
4. Resolve production, construction, maintenance and stockpiles.
5. Resolve recruitment, training, demobilization and manpower.
6. Resolve strategic movement, transport and supply.
7. Resolve combat and control progress.
8. Resolve occupation, resistance and territorial administration.
9. Update population, health, migration and labor allocation.
10. Update budget, debt, inflation and public services.
11. Update domestic politics, legitimacy and stability.
12. Run AI planning for orders effective next tick.
13. Emit events, update history, compute derived values and publish snapshot.

System order is versioned. A system cannot read a later-phase output unless the dependency is explicitly staged or uses prior committed state.

## 9. Commands, events and atomic transitions

Every command has ID, idempotency key, issuer, target, issue tick, optional expiry, preconditions, reserved costs and deterministic result. Invalid commands return stable rejection codes.

Every consequential transition emits an event with before/after values and causal references. Examples: ProvinceControllerChanged, ProvinceOwnerTransferred, WarDeclared, TreatySigned, UnitMoved, BattleResolved, FactoryCompleted, EquipmentProduced and RecruitPoolChanged.

Snapshots are primary for load speed; event history is retained for audit and replay.

## 10. Coupling requirements

- Population → labor → production capacity → tax base → budget.
- Conscription → recruits and active manpower → civilian labor loss → output and revenue.
- Industry → resource/energy demand → imports → strategic vulnerability.
- Production → equipment stockpiles → formation equipment ratio → combat and maintenance.
- Infrastructure → logistics throughput → supply fulfillment → organization recovery and combat.
- War → casualties, spending, trade disruption, sanctions, inflation, debt and stability.
- Occupation → resistance, compliance, extraction, infrastructure damage and legitimacy.
- Diplomacy → access, sanctions, trade terms, alliance obligations and war entry.
- AI priorities → validated policy and orders; AI cannot bypass commands.

## 11. Units and initial balance conventions

Population: whole persons. Money: real 2020-equivalent international dollars (I$) for initial ruleset, stored as integer minor units. Resources: metric tonnes or declared commodity units with explicit smallest units. Energy: MWh. Distance: km. Time: UTC campaign day. Normalized ratios/probabilities: fixed-point scale 10,000. Combat: normalized formation strength and equipment points.

Every dataset records price base year, exchange-rate methodology and conversion tables. Nominal currency is a national display/accounting layer over real purchasing-power accounting.

All numeric coefficients in companion docs are initial game-balance parameters, not claims of historical truth. They require calibration and sensitivity analysis before being locked.

## 12. Data provenance

Every factual field records publisher, source URL, release, source record ID, retrieval time, license, checksum, valid/reference period, publishedAt, unit, geographic scope, transformation version, uncertainty interval, confidence and lineage.

Three categories are non-interchangeable:
- Verified historical/statistical data: directly traceable to an official/primary statistical or institutional source.
- Documented estimate: source estimate, imputation, spatial disaggregation, carry-forward or reconciliation.
- Gameplay parameter: balance coefficient, normalized abstraction or synthetic test fixture.

A derived value retains all input lineage and inherits the least factual category of its inputs. Any gameplay coefficient makes the result gameplay-derived. A field without provenance cannot be displayed as historical fact.

## 13. UI requirements

Map layers: political owner, controller, claims, terrain, population, output, resources, infrastructure, supply, fronts and diplomatic blocs. Country and province inspectors show ownership/control distinctions, source date and modifiers. Derived values expose calculation breakdowns. Disabled actions explain the blocking condition. No button may imply success before a validated command result.

## 14. Risks and open decisions

- Province count/resolution must follow license, topology and performance audits; ADM1 is not universally a game province.
- Campaign start date and historical ruleset require owner approval.
- Historical realism and playability will conflict; use explicit model layers and tunable parameters, not hidden exceptions.
- A 196-state AI needs tiered decision cadence and bounded computation.
- Source coverage varies; confidence metadata and uncertainty ranges are mandatory.

## 15. Approval gate

The owner has approved the v1.0 architecture and GDD as the main project foundation. Before implementation, the three remaining content/performance gates must close: (1) approval of the concrete 196-actor political roster, (2) approval of the commercially redistributable boundary source after file-level audit, and (3) selection of province count after 20k/50k/75k/100k benchmarks. The mandatory World Baseline / Actor Knowledge separation below is part of the approved design specification, not an optional fourth roster/geodata gate. A separate owner command is required before any implementation begins.

## 16. Temporal data model: World Baseline and Actor Knowledge — mandatory amendment to v1.0

The main campaign begins at **2025-01-01 00:00 UTC**. **World Baseline** is the actual factual state represented at that epoch. **Actor Knowledge** is a distinct, actor-scoped model of what each government, intelligence service, and player actor could access by that epoch. There is no single global publication cutoff for reconstructing historical truth.

Every fact separates `validAt` (when it is true), `observationPeriod` (the period measured), and `publishedAt` (when its source became publicly available). It also records immutable `sourceVersion`, actor-specific `knownAt`, categorical `confidence`, source, licence, method, uncertainty, data class and lineage. `knownAt` belongs to an actor-scoped knowledge record and must not be treated as a global fact timestamp.

A source published after 2025-01-01 may be used for World Baseline when it genuinely describes that epoch and the retrospective publication, revision vintage, source method, uncertainty and licence are documented. That source cannot enter initial Actor Knowledge unless the actor's access by 2025-01-01 is independently evidenced. It can become known later through publication, intelligence acquisition, reconnaissance, diplomatic communication, trade observation or explicit knowledge-sharing event.

World Baseline and authoritative WorldState resolve actual outcomes. AI planners and player decision-support interfaces receive only `ActorKnowledgeReadModel(actorId, asOfTick)`, not unfiltered truth or another actor's private reports. An AI may hold incomplete, stale, disputed, mistaken or deceptive assessments. Unknown information is never converted to zero. The same rules apply to military order-of-battle data, economic capacity/stocks, diplomacy, recognition and strategic infrastructure.

Historical/statistical values, documented estimates and gameplay parameters remain separate non-interchangeable categories. Derived values preserve source lineage and inherit the least factual class of their inputs; use of a gameplay coefficient makes the result gameplay-derived.

## 17. Province resolution decision — v1.0

Three options were evaluated: ADM1-only (~3.2k units in the current geoBoundaries development build), ADM2 global base (~49.2k units in the current build), and hybrid ADM2 plus selective game-province subdivision. The counts are scale references only. The campaign baseline must use an archived release available before 2025-01-01 and recompute its own counts.

Recommended approach: hybrid. ADM2 is the global administrative spine; selectively split large urban/industrial/transport/terrain corridors when the split is defensible, topologically valid, reproducible and materially improves gameplay. Provisional benchmark envelope 50k–75k; stress-test 20k/50k/75k/100k. Do not approve the final count until source/license audit and profiling.

The exact 196-entry playable roster is separate from map features and territorial entities. It requires a documented inclusion and recognition policy. A disputed or dependent territory may be a map entity without being a playable sovereign state.

## 18. Revised simulation scale policy — v1.0

Daily time advancement remains authoritative, but subsystem cadence varies: daily movement/combat/active logistics/occupation; weekly operational AI and selected economic reconciliation; monthly fiscal close, full demographic and sector reconciliation; quarterly slow population/health/education changes; strategic AI every 30 days or major event. Event-driven early updates are explicit. No expensive system may silently skip a required phase.

Hot province state uses compact indexed arrays/typed arrays, immutable static content, dirty sets and incremental aggregates. Rendering and geometry are never part of the authoritative tick. Benchmarks cover 20k, 50k, 75k and 100k provinces with 196 countries and peace/war workloads. Existing latency targets are aspirational until reference hardware and benchmark fixtures are fixed.

## 19. Design-review findings and corrections — v1.0

The initial v0.1 documents contained formula ambiguities now corrected in the companion system documents:
- Occupation/control progress must be tracked per candidate controller, not as one ambiguous province-wide scalar.
- Travel-time multipliers must increase travel time consistently; they must not multiply speed.
- Combat casualty equations must state which side receives losses.
- Budget surpluses must flow to debt repayment and then treasury/reserves; they cannot disappear.
- A production function must distinguish potential input quantities from delivered-input coverage to avoid double counting.
- Province and country totals must reconcile through explicit ledgers and derived-value provenance.

These are design corrections, not implementation claims.


## 20. Approved temporal amendment and supporting content registries

The owner-approved v1.0 architecture is amended by this mandatory clarification: World Baseline and Actor Knowledge are separate data domains. The implementation plans must enforce the same actor-read boundary, provenance metadata and no-leak tests. See [2025 World Baseline and Province Resolution](../../game-design/2025-world-data-and-province-resolution.md), [Cross-System Contracts](../../game-design/system-contracts-and-examples.md), and [AI and Mathematical Models](../../game-design/ai-and-mathematical-models.md).

The political and geography inputs remain approval gates:
- Proposed roster: [country-roster-196.md](../../game-design/country-roster-196.md).
- Source and commercial licence audit: [geodata-source-license-audit.md](../../game-design/geodata-source-license-audit.md).
- Province count benchmark: [province-scale-benchmark-methodology.md](../../quality/province-scale-benchmark-methodology.md).

These documents are candidate/methodology deliverables, not approval of the country composition, boundary source, or final province count.
