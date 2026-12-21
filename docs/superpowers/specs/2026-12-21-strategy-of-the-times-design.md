# Strategy of the Times — Master Design Specification

**Status:** Draft for owner review  
**Version:** GDD / Architecture 0.1  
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

Population: persons. Money: real 2020-equivalent international dollars (I$) for initial ruleset. Resources: metric tonnes or declared commodity units. Energy: MWh. Distance: km. Time: UTC campaign day. Combat: normalized formation strength and equipment points.

Every dataset records price base year, exchange-rate methodology and conversion tables. Nominal currency is a national display/accounting layer over real purchasing-power accounting.

All numeric coefficients in companion docs are initial game-balance parameters, not claims of historical truth. They require calibration and sensitivity analysis before being locked.

## 12. Data provenance

Every factual field records source, reference date, geographic scope, unit, transformation and confidence class:
- A: official/statistical source;
- B: reputable international dataset;
- C: documented reconstruction/estimate;
- D: explicitly synthetic balance/test value.

Synthetic fixtures must never be presented as historical scenario data. A field without provenance cannot be displayed as historical fact.

## 13. UI requirements

Map layers: political owner, controller, claims, terrain, population, output, resources, infrastructure, supply, fronts and diplomatic blocs. Country and province inspectors show ownership/control distinctions, source date and modifiers. Derived values expose calculation breakdowns. Disabled actions explain the blocking condition. No button may imply success before a validated command result.

## 14. Risks and open decisions

- Province count/resolution must follow license, topology and performance audits; ADM1 is not universally a game province.
- Campaign start date and historical ruleset require owner approval.
- Historical realism and playability will conflict; use explicit model layers and tunable parameters, not hidden exceptions.
- A 196-state AI needs tiered decision cadence and bounded computation.
- Source coverage varies; confidence metadata and uncertainty ranges are mandatory.

## 15. Approval gate

Before implementation, approve: world hierarchy and ownership/control model; tick order and deterministic command model; formulas and units; campaign date and baseline dataset policy; province-resolution/geographic-data strategy; first end-to-end playable slice.

No implementation is authorized by this draft. After design approval, create separate test-first Superpowers implementation plans per independently testable subsystem.
