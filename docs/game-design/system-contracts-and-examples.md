# Cross-System Contracts, Examples and Edge-Case Rules

**Status:** Owner-approved v1.0 design baseline; v1.1 temporal contract amendment  
**Purpose:** Make subsystem boundaries and causal links explicit. This supplements the individual domain documents; it does not authorize implementation.

## 1. Common contract for every system

Every system specification and eventual code module must publish:

1. Purpose and rule: what decision/outcome it governs.
2. Data contract: authoritative entities and mutable fields.
3. Parameters: names, units, ranges, defaults and balance ownership.
4. Inputs: exact state slices, commands, prior-phase outputs and external content.
5. Outputs: state deltas, reservations, derived values and emitted events.
6. State transition: preconditions, transition order and rollback behavior.
7. Dependencies: upstream and downstream systems.
8. Player interface: visible values, actions, disabled reasons and feedback.
9. Events: event names, payload fields, causality and expiry.
10. Example: a hand-computable scenario with before/after values.
11. Edge cases: empty, zero, conflict, unavailable route, invalid data and boundary conditions.
12. Tests: unit, property, integration, deterministic replay and UI/browser tests.
13. Acceptance: observable conditions required before the system is considered complete.

A system without a documented input/output contract is not ready to be implemented.

## 2. Canonical domain entities

### WorldBaselineFact

Actual campaign truth at a given `validAt`, independent from what any specific government knows. Required fields include fact/entity IDs, value/unit/data class, `validAt`, `observationPeriod`, `publishedAt`, `sourceVersion`, confidence, provenance, licence, transformation version and lineage. Later-published retrospective evidence may refine this record only when it describes the baseline period and passes source review.

### ActorKnowledgeEntry

An actor-scoped assertion or assessment about a world fact: `actorId`, `factId` or assessment ID, content/value/range, knowledge status (known/estimated/unknown/disputed/stale), `knownAt`, confidence, source version, acquisition channel/event, expiry/reassessment policy and lineage. Different actors can hold different or conflicting views of the same `WorldBaselineFact`. A global actor-independent `knownAt` is invalid.

### CountryState
Identity/government: countryId, governmentId, regimeType, legitimacy, stability, rulingCoalition, laws, policy settings, diplomatic posture.

Economy: treasury, debt, reserves, priceIndex, exchangeRate, revenue ledger, expenditure ledger, sector accounts, import/export balances, construction queue.

Population/manpower: residentPopulation, cohort totals, labor allocation, eligible pool, training pool, reserve pool, active personnel, casualties, migration totals.

Military: services, formations, depots, equipment stockpiles, production lines, theaters, war participation.

Diplomacy: bilateral relations, treaties, guarantees, sanctions, bloc memberships, claims and recognition.

### ProvinceState
Identity: provinceId, regionId, ownerId, controllerId, administratorId.

Population: cohort counts, employment, urbanization, displacement, health and local legitimacy.

Economy: sector capital, labor, output, resource extraction, employment, infrastructure condition, local prices and damage.

Security: garrison, resistance, compliance, unrest, occupation policy and control progress.

### FormationState
Identity/organization: unitId, countryId, parentFormationId, service, role, doctrine, command, location and order.

Readiness: personnel by status, equipment by category/condition, organization, morale, training, readiness, supply fulfillment and fatigue.

### StockpileLedger
For every commodity/equipment type: opening, produced, imported, received, consumed, exported, shipped, captured, lost, repaired, closing, reserved and available. Reserved stock is a subset of closing stock, not an additional physical quantity.

## 3. System dependency map

| System | Reads | Writes / emits | Primary downstream effects |
|---|---|---|---|
| Demography | cohorts, health, migration policy, conflict | births, deaths, cohort aging, migration | labor, recruitment, tax base, resistance |
| Labor allocation | cohorts, wages, education, mobilization | sector labor, unemployment, wage pressure | output, budget, stability |
| Economy | capital, labor, materials, energy, demand | output, income, prices, inventories | budget, trade, production |
| Trade | contracts, prices, routes, sanctions, access | deliveries, costs, shortages, dependence | production, consumption, diplomacy |
| Budget | revenue, spending, debt, prices | treasury, debt, service delivery | legitimacy, investment, military readiness |
| Construction | budget, materials, labor, capacity | infrastructure/capital progress | logistics, output, supply |
| Production | factories, recipes, input availability | equipment/commodity output | stockpiles, units, trade |
| Recruitment | eligible population, law, willingness, training capacity | training and reserve pools | labor, military formations, politics |
| Diplomacy | relations, claims, power, events | treaties, sanctions, access, guarantees | trade, movement, war, AI |
| Logistics | depots, graph, capacity, access, demand | delivered supply, route reservations | movement, combat, production |
| Movement | orders, graph, access, transport | unit location, fatigue, transit state | control, combat, supply |
| Combat | unit state, terrain, weather, supply, doctrine | losses, organization, retreat, control pressure | population, budget, occupation, war support |
| Occupation | controller, garrison, policy, population | resistance, compliance, administration, damage | output, tax, diplomacy, control |
| Politics | economy, war, rights, services, groups | legitimacy, stability, policy changes | AI, recruitment, diplomacy |
| AI | actor-scoped ActorKnowledgeReadModel only | validated commands and proposals | all systems, on later effective ticks |
| Intel / reconnaissance | sensors, reports, access, public releases, source reliability | ActorKnowledgeEntry updates with acquisition events | actor-scoped AI/player read models |

The dependency graph is part of the ruleset. A cycle requiring two systems' same-day outputs must use prior-day values or split phases into explicit stages.

### Information access contract

Actual outcomes resolve against authoritative `WorldBaseline` plus mutable `WorldState`; strategic planning and player decision support use only `ActorKnowledgeReadModel(actorId, asOfTick)`. The model is constructed from eligible actor knowledge entries and public facts whose release date is not later than the actor's current time. Private/intelligence data require an acquisition event and actor access rights. AI cannot access raw true enemy inventories, force readiness, hidden deployments, exact economic vulnerabilities or undisclosed diplomatic intentions. Unknown information stays unknown, not zero. A 2026 report describing 2024 conditions can be included in World Baseline but cannot be exposed in an actor's 2025 start read model without evidence of earlier acquisition.

## 4. Example A — Mobilization to industrial output

Synthetic fixture:
- Working-age population: 1,000,000 persons.
- Civilian labor participation: 60%, or 600,000 workers.
- Active/training military before order: 20,000.
- Factory sector has 120,000 assigned workers; 100,000 are needed for full labor coverage.
- Factory output at full labor coverage: 1,000 units/day.
- Broad mobilization adds 30,000 people to training/active pools, including 25,000 workers taken from this factory labor pool and 5,000 from other civilian sectors.

Before:
- Available civilian labor = 600,000 - 20,000 = 580,000.
- Factory labor coverage = min(1, 120,000/100,000) = 1.0.
- Output = 1,000 units/day if other inputs are full.

After:
- Available civilian labor = 550,000.
- Factory allocation = 120,000 - 25,000 = 95,000.
- Factory labor coverage = 0.95 and output = 950 units/day if other inputs remain unchanged.
- Tax receipts fall with output/income; training expenditure rises; wage pressure may rise.

Test: retrying the same mobilization command with the same idempotency key cannot remove the same 30,000 people twice.

## 5. Example B — Production to unit readiness

A production line makes 10 tracked vehicles/day for 10 days. Recipe/factory constraints consume exact inputs. On day 10, 100 vehicles enter national stockpile. A division requests 80; 20 are reserved for another formation.

Available stock = 100 - 20 = 80. The division receives at most 80 after transport/depot delivery. If transport delivers 60, equipment ratio = 60/80 = 0.75. Remaining 20 stay in transit/depot, not counted as equipped.

Test: retry cannot allocate the same stock to a second division.

## 6. Example C — Occupation and ownership

Country A legally owns a province; Country B captures it. Control reaches threshold and B becomes controller. Owner remains A. B selects civil administration.

Consequences: B assumes administrative responsibility and may receive limited tax/extraction under occupation policy. A loses direct access but retains legal claim. Resistance depends on foreignness, identity, repression, compliance, damage and external support. B must supply garrison and services. Third states may condemn occupation, impose sanctions or guarantee A. Ownership changes only when a validated treaty/annexation event applies.

Tests: controller change leaves owner unchanged; civil administration does not eliminate resistance instantly; transfer treaty updates owner exactly once and preserves prior owner history.

## 7. Example D — Supply-constrained offensive

A formation demands 100 supply units/day. Depot holds 70; transport graph can deliver 20; interdiction destroys 5. Delivered supply = 85, fulfillment = 0.85. It can attack with moderate penalty. If route is cut next day and local depot depleted, fulfillment falls, organization recovery slows and attrition rises. A neighboring rail upgrade increases throughput only after construction completes and access is legal.

Tests: delivered amount cannot exceed depot stock, edge capacity or demand; interdiction loss is recorded; route closure does not erase stock already physically with formation.

## 8. Example E — Sanctions and strategic dependency

Country A imports 70% of a key alloy from B. A coalition sanctions B's alloy exports. A has 20 days of stock; alternative suppliers can replace 30% of lost flow; leakage is 10%.

Trade computes delivered flow by supplier/route. Production receives actual alloy and reduces output if input coverage falls. Prices rise through market supply/demand. A may ration civilian use, redirect stock to defense, negotiate, develop substitutes or seek suppliers. Sanctioning coalition members also lose export revenue and may face retaliation.

Tests: sanctions apply only to covered routes/commodities; alternative supplier capacity is respected; missing alloy cannot produce output.

## 9. Event schema and causality

Every event includes eventId, eventType, campaignId, tick, sequence, sourceSystem, rulesetVersion, actor/target IDs, causeEventIds or commandId, payload with before/after values and units, visibility/severity and optional expiry/effective date.

Events are immutable. Corrections are compensating events, not edits to history. Event consumers are idempotent.

## 10. Formula governance

Every coefficient has stable parameter ID, value/unit, valid range, owning system, default ruleset value, source/justification class, tuning notes and calibration version. Avoid scattered magic numbers. Balance changes require ruleset version update and regression/sensitivity runs.

## 11. Cross-system integration acceptance

- Mobilization reduces civilian labor and increases training demand.
- Labor shortage changes output and tax base.
- Production consumes resources and adds equipment only to stockpile.
- Unit reinforcement requires manpower, equipment and transport.
- Supply respects graph capacity and route permissions.
- Combat consumes supplies and changes casualties/control, not ownership.
- Occupation affects output, tax, resistance and diplomatic response.
- Sanctions alter trade delivery/prices and impose costs on sanctioning actors.
- AI uses validated commands and cannot bypass invariants.
- AI receives only its own actor-scoped knowledge view; hidden World Baseline facts and other actors' private reports are not leaked.
- Retrospective late-published facts may improve World Baseline without altering initial actor knowledge.
- Save/reload preserves reservations, pending transitions, RNG streams and event causality.
