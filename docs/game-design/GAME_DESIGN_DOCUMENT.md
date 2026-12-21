# Strategy of the Times — Game Design Document

**Version:** 1.0 design baseline  
**Campaign start:** 2025-01-01 00:00 UTC  
**World Baseline epoch:** 2025-01-01 00:00 UTC  
**Initial Actor Knowledge as-of:** 2025-01-01 00:00 UTC  
**Playable roster:** 196 states (explicit roster manifest is a content gate)  
**Province model:** hybrid ADM2 + selective gameplay subdivision  
**Status:** Owner-approved v1.0 project baseline; v1.1 documentation amendments applied; implementation remains blocked pending three owner approval gates and a separate start-development command.

## 1. Game definition

A modern global grand strategy in which the player governs one of 196 playable states. The simulation covers national government, population, labor, production, markets, public finance, infrastructure, diplomacy, military forces, logistics, territorial control, occupation, war and peace. All systems use one authoritative world state and a shared daily campaign calendar.

The globe and flat political map are interactive instruments for planning and inspecting simulation state. Neither map is a decorative overview nor the source of game rules. Selecting a province, inspecting its ownership/control, planning a movement route, identifying a supply bottleneck and issuing a valid command are core gameplay interactions.

## 2. Player goals and gameplay loop

The player seeks national security, prosperity, political stability and strategic influence under finite resources, uncertain information and competing state interests. No single score is a universal win condition; scenario objectives, survival, prosperity and political outcomes are evaluated through explicit campaign goals.

Loop:
1. Inspect national and global situation, including data confidence and event history.
2. Set laws, budgets, taxes, industrial priorities, diplomatic posture and military readiness.
3. Issue commands for construction, trade, research, recruitment, production, deployment, movement, diplomacy and war.
4. Advance time by one or more days.
5. Review economic, political, diplomatic and military consequences.
6. Adapt strategy to other states' actions and changing conditions.

## 3. Campaign baseline and historical fidelity

The campaign begins at 2025-01-01 00:00 UTC. The versioned World Baseline represents the actual state of the world at that instant. Actor Knowledge is a separate, actor-scoped model of what each government, intelligence service, and the player could have known at that instant. Retrospective data published later may improve the documented World Baseline when it genuinely describes the epoch; it must not be copied into initial Actor Knowledge without evidence that the actor could access it at the time. This is a hard information boundary for AI planning and player-facing decision support.

Every value is one of:
- **Verified historical/statistical:** directly traceable to an official/primary statistical or institutional source.
- **Documented estimate:** imputation, modelled spatial disaggregation, source estimate, carry-forward or reconciled range.
- **Gameplay parameter:** deliberate balance coefficient or normalized abstraction.

These categories are separate in storage, UI, logs and exports. Derived values retain full input lineage and inherit the least factual category of their inputs. If a gameplay coefficient affects the result, the result is gameplay-derived.

Each fact stores, at minimum where applicable: `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, categorical `confidence`, source/publisher/URL/record ID, licence, checksum, unit, transformation method/version, uncertainty range and full lineage. Verified facts, documented estimates and gameplay parameters remain separate.

## Temporal data model: World Baseline vs Actor Knowledge

The campaign epoch is **2025-01-01 00:00 UTC**. It is not a blanket publication cutoff for reconstructing the historical truth, and it is not the date on which every actor knew every fact.

### World Baseline

`WorldBaseline` is the versioned representation of the factual state of the simulated world at the campaign epoch. A source may be published after 2025-01-01 and still be used to reconstruct this baseline when it genuinely describes that historical period, its retrospective nature is documented, the source is suitable for the field, and all provenance, uncertainty, source-version, licence, and transformation records are retained. The fact's truth date and its publication date remain distinct.

### Actor Knowledge

`ActorKnowledge` is a separate, actor-scoped model of the facts, assessments, estimates, and unknowns that a particular state, government, intelligence service, or player actor could have accessed at a given campaign time. At initialisation, it contains only information that could have been available to that actor by **2025-01-01 00:00 UTC**. A later publication cannot be included in initial knowledge merely because it describes an earlier date. Information may enter an actor's knowledge later through publication, intelligence collection, reconnaissance, diplomatic communication, trade observation, or other explicit in-game acquisition events.

### Required fact metadata

Every fact or assessment stores, where applicable:

- `validAt`: point in simulated time when the assertion is true; separate from source publication.
- `observationPeriod`: start and end of the period measured or observed; do not silently treat an annual average as a point-in-time fact.
- `publishedAt`: date/time the source became publicly available; nullable for non-public / classified evidence.
- `sourceVersion`: immutable identifier for the exact upstream release, version, record and checksum.
- `knownAt`: first time this fact/assessment became available to the specified actor; this is actor-scoped, not a global property.
- `confidence`: versioned categorical confidence (for example high, medium, low, very-low, unknown), optionally accompanied by a numeric range / probability where methodology supports it.
- `source`, `license`, `method`, `transformationVersion`, `uncertaintyRange`, `lineage`, and the data class (verified, estimate, or gameplay).

For public information, `knownAt` cannot precede `publishedAt` unless an independently evidenced earlier release/access path exists. For intelligence or private sources, `publishedAt` may be null; the acquiring actor and acquisition event still require provenance. A fact can have many actor-specific knowledge records with different `knownAt`, confidence, precision, and content.

### Read boundary and information leakage

Simulation systems use `WorldBaseline` and authoritative mutable `WorldState` to resolve actual outcomes. AI planners and player-facing decision-support systems receive only an `ActorKnowledgeReadModel(actorId, asOfTick)` assembled from that actor's eligible knowledge records. They must not receive the unfiltered baseline or another actor's private knowledge. An actor can hold an incorrect, incomplete, stale, or deliberately deceptive assessment; this must not overwrite the actual world fact.

Unknown is not zero. Missing intelligence is represented as unknown, stale, disputed, or not observed, never silently replaced with the true value. Any omniscient diagnostics are development-only and excluded from normal player/AI APIs and release UI.

### Required temporal tests

- A report published in 2026 about a measured 2024 value can be included in the documented 2025 World Baseline if it actually describes the epoch, but is absent from every actor's initial 2025 Knowledge unless an earlier acquisition path is proven.
- An observation published and known by actor A before the epoch is not automatically visible to actor B.
- An intelligence report can be available to its acquiring actor before public publication, while remaining unavailable to other actors.
- A later campaign publication or reconnaissance event changes only eligible ActorKnowledge records at the event's effective tick; it does not rewrite the frozen baseline.
- An unknown enemy unit count never displays or behaves as zero actual units.
- Save/reload and seeded replay preserve each actor's knowledge state and acquisition event history.

This temporal model supersedes any earlier wording that used one global "information cutoff" to govern both source ingestion and initial actor knowledge.

## 4. World hierarchy and political identity

Canonical hierarchy:
- Playable state: a sovereign-state actor in the scenario roster.
- Territorial entity: dependent, overseas, disputed, autonomous or special territory.
- Administrative region: source administrative grouping (often ADM1).
- Game province: smallest territorial unit with independent ownership, controller, population/economic aggregate, movement and occupation state.
- Strategic location: port, airfield, bridge, factory, base, canal or other node attached to a province.

The 196 playable-state roster is a curated manifest. It is not inferred from GeoJSON feature count, ISO codes or map provider labels. Recognition is directional and separate from map ownership. Map features and territories can exist without being playable states. The inclusion policy and disputed cases require a documented roster sign-off.

## 5. Province resolution and map

Recommended hybrid:
- ADM2 as the global administrative spine.
- Selective subdivision of oversized urban, industrial, river, mountain-pass, port, strait, canal and transport-corridor areas when a reproducible partition improves gameplay.
- Strategic locations remain point/node objects unless splitting a province materially improves maneuver/control play.

Current geoBoundaries development metadata provides a scale reference of about 49,191 ADM2 units; the final campaign must count a numbered release available before the campaign cutoff. Provisional benchmark envelope is 50k–75k gameplay provinces, not a fixed content promise. Benchmark 20k/50k/75k/100k.

Three map LODs: world overview (country/region), operational (province and front), tactical/strategic-detail (province subregions, routes and locations). Globe and flat map share province IDs and canonical geometry. Flat map uses a dedicated world projection. Both support owner, controller, claims, terrain, population, economy, resources, infrastructure, logistics, supply, fronts, air/naval reach and diplomatic overlays.

## 6. Province rules

A province stores stable ID, parent region, source lineage, geometry, area, terrain/climate, population cohorts, labor, resource deposits, economic sectors, infrastructure, transport nodes/edges, owner, controller, administrator, claims, occupation policy, compliance, resistance, damage and strategic tags.

Owner, controller and administrator are independent:
- Owner holds legal sovereignty in the scenario model.
- Controller exercises effective military control.
- Administrator operates civil authority.
- Occupier is a foreign actor maintaining occupation.
- Claimant holds a documented territorial claim.

Occupation does not transfer ownership. Control progress is per candidate controller. It rises only with valid physical presence, supply, security and suppressed hostile combat; it is bounded and deterministic. Controller transitions require a threshold and validated occupation authority. Liberation, armistice and peace are separate transitions.

Territorial transfer occurs only through a validated treaty, annexation, decolonization, dissolution or explicit scenario event. The transfer is atomic, records legal basis, effective date, recognition, citizenship, assets/debt and prior owner history. Claims affect diplomacy and peace evaluation but do not change ownership.

Resistance responds to identity, foreignness, repression, damage, unemployment, compliance, legitimacy, garrison deficit and external support. Occupation policy trades extraction, public services, local autonomy, security cost and international reaction.

## 7. Movement, fronts and logistics

The province/transport graph contains land adjacency, rivers/crossings, bridges, rail, road, ports, sea lanes, straits, air corridors and tunnels. Each edge stores distance, travel-time multipliers, capacity, ownership/access, seasonal constraints, damage and interdiction.

Movement orders specify objective, route policy, priority, formation, start condition and expiry. A move consumes time and transport capacity; it is never instantaneous. Neutral territory requires transit rights. Terrain, weather, congestion, opposition, supply and infrastructure increase travel time.

Fronts are dynamic operational groupings over adjacent contested provinces, not a single line. Front sectors contain assigned formations, objectives, reserves, supply nodes and planned axes. Fronts split/merge when topology, control or orders change.

Supply is a constrained network allocation. Depots and ports are sources; roads/rail/sea/air are capacity-limited edges. Daily demand covers rations, fuel, ammunition, medical and maintenance needs. Delivered supply is capped by source stock, route capacity, access and interdiction. Supply fulfillment affects movement, organization recovery, combat, attrition and morale. Stock in a depot, in transit and held by a unit are distinct physical locations.

## 8. Military forces and war

Force hierarchy: service → theater → army group → army → corps → division/brigade → battalion-equivalent component. The initial operational scale uses division/brigade formations; subcomponents preserve equipment/personnel categories without simulating individual soldiers.

Formation state includes personnel by status, equipment category/condition, training, doctrine, organization, morale, readiness, supply, fatigue, location, command and orders.

War requires a valid declaration or scenario event, war goal, domestic authorization and treaty/guarantee evaluation. War records participants, sides, goals, theaters, escalation, support, occupation and negotiation status. Front orders include defend, hold, probe, attack, breakthrough, withdraw, reserve, secure, amphibious landing and redeployment.

Combat power combines committed strength, operational equipment ratios, readiness, organization, morale, supply, doctrine, command, terrain, weather, fortification, air/naval support and reconnaissance. Casualties are calculated separately for personnel and equipment, bounded by committed strength and deterministic RNG. Battle resolution affects losses, retreat and control pressure; it never directly changes legal ownership.

War support and capitulation pressure include strategic losses, capital threat, casualties, economic disruption, war exhaustion, regime cohesion, geography and external support. Armistice halts combat but does not automatically end occupation or transfer ownership. Peace terms can include province transfer, ceasefire line, reparations, demilitarization, guarantees, recognition, disarmament and prisoner exchange.

## 9. Population, recruitment and manpower

Population is aggregate by age band, sex where data supports it, health, employment, urban/rural residence and citizenship. No person-level simulation.

Eligible manpower = sum of cohort population × age eligibility × health share × citizenship share × exemption share. Laws define eligible ages, exemptions, intake caps, reserve call-up, training throughput and political/economic cost. Volunteer service and conscription both compete with civilian labor.

Mobilization is a command with target and deadline, not instant manpower. Intake is capped by eligible pool, law, willingness, training capacity and equipment training slots. Training takes time and consumes pay, food, instructors, training equipment and budget. Trainees are not deployable before graduation.

Pools are distinct: eligible civilian, called-up, training, trained reserve, active, wounded, POW, returned-to-duty and discharged. Population conservation: next population = current + births - deaths + net migration. Recruitment changes status; it does not create population. Mobilization reduces labor, output, tax base and consumption and may raise wages, inflation and unrest.

## 10. Equipment and defense industry

Equipment families include infantry/support, artillery/rockets, armor, logistics/engineering, air defense, aircraft, naval vessels, communications/sensors/electronic systems, medical/support and scenario-limited strategic systems.

Each model has stable ID, family, generation, roles, production recipe, factory capacity, materials/energy, reliability, maintainability, weight, fuel/ammunition/maintenance, crew/training, prerequisites, export controls, service dates, upgrade path and obsolescence. Public inventory, active/in-service, reserve, deployed, operational estimate and delivery pipeline are separate values with source dates and confidence. Classified or unavailable data is unknown, not zero.

Production lines reserve factories, labor, energy, materials, capacity-days and technology. Output enters a stockpile only on completion. Equipment reaches a unit only after depot allocation and transport. Repairs consume spare parts, workshops, skilled labor and downtime. Modernization may require retraining and compatibility. Exports reserve stock and delivery capacity and may reduce domestic readiness or trigger diplomacy/sanctions.

## 11. Economy, markets and government

Country economy comprises households, firms, government and external sector. Province-sector cells aggregate into national accounts. Sectors: agriculture, extraction, energy, manufacturing, construction, transport, services and defense.

Initial production model: calibrated potential output from productivity, capital and labor, constrained by delivered material, energy and logistics coverage. Essential input shortage reduces or stops output. Prices respond to excess demand with bounded updates; no-supply positive-demand cases use explicit scarcity ceiling and unmet-demand ledger.

Budget tracks tax revenue, royalties, tariffs, state dividends, borrowing, administration, health, education, infrastructure, defense, transfers, subsidies and interest. Debt, cash and reserves are separate ledgers. Surpluses repay debt then accumulate reserves; deficits draw reserves then borrow or trigger explicit default/restructuring. Inflation responds to demand gap, import-price pass-through, wage growth, credit and supply shocks with lags. Trade depends on contracts, prices, routes, ports, capacity, sanctions, access, foreign exchange and risk.

## 12. Infrastructure, technology and strategic resources

Infrastructure includes road, rail, port, airport, power generation/grid, pipeline, communications, logistics depots and industrial facilities. Capacity, condition, throughput, vulnerability and construction time matter. Construction reserves budget, materials, labor and capacity; completed projects create capacity only on completion.

Resources have recoverable reserves, extraction capacity, depletion, labor/energy/transport requirements and uncertainty. Technology advances through research capacity, cost, prerequisites and adoption lag. Research can improve productivity, reliability, logistics, training, doctrine and production efficiency; it does not instantly upgrade existing inventories.

## 13. Diplomacy, alliances and politics

Bilateral records are directional and separate opinion, trust, threat, tension, dependence, compliance, recognition and grievances. Modifiers have source event, magnitude, decay/half-life, scope and expiry.

Treaties store parties, articles, signature, ratification, entry into force, expiry, enforcement, breach and succession. Alliances/blocs have charters, members, voting, admission, obligations, exit and internal disputes. Guarantees specify protected actor/territory, trigger, scope, duration and credibility. Offensive war does not automatically trigger defensive guarantees.

Sanctions cover commodities, finance, technology, arms, transport, insurance, entities or sectors. They alter specific routes/contracts and impose costs on sanctioning states. Trade dependence is based on import exposure, substitutability and enforcement; it informs leverage but does not force obedience.

Domestic politics models regime, ruling coalition, legitimacy, stability, public support, opposition and interest groups. Economic performance, rights, corruption, service delivery, war outcomes and identity affect legitimacy. Instability can create strikes, protests, cabinet crises or coups according to institutions; it does not cause automatic collapse.

## 14. Country AI

All 196 countries continue to simulate. AI plans are tiered:
- Strategic: every 30 days or major event; national objectives and policy.
- Operational: weekly, daily in active theaters; force allocation, logistics and campaigns.
- Tactical: daily only for active formations/theaters; orders and local response.

AI uses the same validated command API as the player. Utility compares security, economy, domestic stability, ideology, prestige, resources, cost and escalation risk. Candidate sets are bounded; stable tie-breaks and seeded RNG preserve replay. Over-budget planning reduces optional search depth, never mandatory simulation updates.

## 15. Calendar and system cadence

Campaign time advances by daily ticks. Each tick is atomic and deterministic. Commands are validated, applied in stable order, and systems run according to versioned phases. Daily movement, combat, active occupation, critical logistics and event triggers coexist with weekly operational planning, monthly fiscal/sector/demographic reconciliation and quarterly slow demographic/social updates. Events can force earlier recalculation. A system cannot consume a same-day output from a later phase.

## 16. User interface

The UI includes:
- 3D globe and flat political map with linked selection and synchronized camera/selection context.
- Country search, province search, filters, bookmarks and history.
- Map modes for owner, controller, claims, terrain, population, economy, resources, infrastructure, supply, fronts, air/naval reach and diplomacy.
- Country dashboards for economy, budget, population, politics, diplomacy, military, industry, trade and technology.
- Province inspector with owner/controller/administrator, population, terrain, infrastructure, output, resources, resistance, supply, strategic value and provenance, filtered to the active player's ActorKnowledge; unobserved data is shown as unknown/estimated, not actual truth.
- Order-of-battle, front planner, supply graph, battle report, production queue, stockpile, treaty browser and negotiation panels.
- Event log, causal breakdowns, alerts and source/confidence indicators.
- Keyboard navigation, focus visibility, reduced motion, accessible contrast and WebGL recovery.

Every displayed value identifies unit, period, provenance class and relevant modifiers. Derived values expose calculation breakdown. A rejected command is visibly rejected; UI never predicts success as if it were committed.

## 17. Persistence and Supabase

IndexedDB stores local campaigns, compressed snapshots, event segments, command history, content manifest references and migration journal. Saves include engine, schema, ruleset, data and RNG versions. Save/load must preserve exact deterministic state hash.

Supabase is optional and deferred. If later enabled, it provides identity and cloud backup metadata/save blobs only. It is not authoritative for an active tick and is not polled for province updates.

## 18. Quality and release criteria

- Deterministic replay for identical scenario, seed and command stream.
- Atomic tick rollback, no negative inventories and no population/financial/stockpile creation.
- Province ownership/control invariants and atomic peace transfers.
- No unauthorized movement; supply respects route/source capacity.
- AI uses same command validators as player.
- AI and player-facing snapshots cannot read unobserved WorldBaseline/WorldState values or another actor's private reports.
- Historical values have complete provenance; estimates and gameplay parameters are never mislabeled.
- Geometry passes topology, dateline, polar, hole and picking validation.
- Save/load preserves state hash and pending commands.
- Browser tests cover globe, flat map, selection, overlays, resize, context loss and accessibility.
- Performance is measured at 20k/50k/75k/100k provinces and 196 countries on documented reference hardware.
- No release blocker may be waived silently.

## 19. Component specifications

- [Application and Simulation Architecture](architecture.md)
- [World, Countries, Regions and Provinces](world-and-provinces.md)
- [2025 World Baseline, Data Provenance and Province Resolution](2025-world-data-and-province-resolution.md)
- [Economy, Trade, Infrastructure and Production](economy-and-production.md)
- [Military, Logistics, War and Peace](military-and-war.md)
- [Manpower, Recruitment, Equipment and Arms Industry](personnel-and-equipment.md)
- [Diplomacy, Treaties, Sanctions and Domestic Politics](diplomacy-and-politics.md)
- [Country AI and Simulation Mathematics](ai-and-mathematical-models.md)
- [Mathematical Models and Parameter Registry](mathematical-models-and-parameter-registry.md)
- [Mathematical Models and Parameter Registry](mathematical-models-and-parameter-registry.md)
- [Cross-System Contracts and Examples](system-contracts-and-examples.md)
- [Quality Strategy and Roadmap](../quality/test-strategy-and-roadmap.md)
- [2025 World Baseline, Actor Knowledge and Province Resolution](2025-world-data-and-province-resolution.md)
- [Proposed 196-Country Political Roster (approval required)](country-roster-196.md)
- [Geodata Source and Licensing Audit](geodata-source-license-audit.md)
- [Province-Scale Benchmark Methodology](../quality/province-scale-benchmark-methodology.md)

## 20. Final approval gates

Before implementation begins, the owner approves:
1. Owner approval of the proposed 196-entry political roster and special-entity policy.
2. File-by-file gb70 source identity, coverage, geometry and commercial redistribution licence audit (or selection of a licensed alternative).
3. Reproducible 20k/50k/75k/100k province benchmark, followed by approval of the smallest gameplay-sufficient province count.
4. Baseline data manifests and uncertainty policy, enforcing the mandatory World Baseline / Actor Knowledge separation and no-leak tests.
5. Formula parameter ranges and initial ruleset.
6. Reference hardware and performance budgets.
7. Ten implementation plans and their dependency DAG.

Until those gates are approved, this document is a design baseline only.


## 21. Visual language and strategic-map interaction

The visual target is a dense, high-information command interface comparable to a modern desktop grand-strategy product, not a generic dashboard wrapped around a globe. Desktop is the primary interaction target; responsive layouts must remain usable on smaller screens.

### 21.1 Main layout

- Center: large interactive map viewport with globe/flat-map switch, camera controls, scale and orientation.
- Left rail: country/province search, map-mode catalog, filters, bookmarks and selected entities.
- Right inspector: selected country/province/formation/treaty details with tabs and causal breakdowns.
- Bottom timeline: pause/play, speed, date, pending commands, alerts and event feed.
- Contextual overlays: front planner, route planner, diplomacy negotiation, production queue and battle report.

Panels may collapse or resize, but must not cover critical map interactions. The selected entity remains synchronized when switching map projection or LOD.

### 21.2 Map rendering requirements

- Globe uses physically coherent WGS84-to-sphere projection, horizon culling, camera-distance LOD, shared geometry buffers and stable province IDs.
- Flat map uses an explicit world projection (Equal Earth is the initial candidate) with antimeridian-safe clipping and graticule/scale cues.
- Borders distinguish international boundaries, administrative boundaries and game-province boundaries by line weight and style.
- Owner, controller and claim layers are visually distinct. Occupied provinces use a pattern/secondary outline rather than replacing the legal-owner color.
- Fronts, contested zones, movement arrows, supply routes, depots, ports, airfields, bases, bridges and strategic objectives have separate symbols and toggles.
- Terrain, population density, economic output, resource deposits, infrastructure condition and resistance use readable choropleth ramps with legends and units.
- Labels are decluttered by zoom, priority and collision rules. Province labels appear only at operational zoom.
- Selection and hover use clear outlines/halos; selection must remain visible against every map mode.
- Geometry simplification must preserve topology and province identity. No per-frame polygon reconstruction.

### 21.3 Interaction contract

- Click selects; hover previews; double-click focuses/zooms; right-click opens contextual actions where supported.
- Shift-click supports multi-selection only when the action supports a valid selection set.
- Search results focus and select the same stable entity ID as map picking.
- Route planning previews legal/blocked segments and explains why a path is unavailable.
- Map layers expose legends, units, data period and provenance class.
- Every map overlay is revision-bound to a snapshot; stale data is visibly refreshed rather than silently mixed.
- Keyboard navigation can focus map controls, cycle selected entities and invoke inspector actions. Visible focus rings are mandatory.
- Reduced-motion preference disables decorative camera rotation and nonessential animation.

### 21.4 Visual quality and accessibility gate

Use a restrained cartographic palette, consistent typography, high-contrast hierarchy, non-color-only status encoding, readable small labels and restrained animation. Every choropleth has a legend, unit, missing-data style and source period. Color-blind-safe alternatives and patterns are required for owner/controller/contested distinctions.

Baseline browser verification is desktop 1440×900 and 1920×1080, plus 1280×720 and a narrow viewport. Test keyboard-only use, reduced motion, browser zoom, resize, WebGL context loss/recovery, label density, selection and map-mode switching. Screenshots are reviewed alongside functional assertions; screenshots alone do not prove correctness.
