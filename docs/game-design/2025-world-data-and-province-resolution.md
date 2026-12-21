# 2025 World Baseline, Data Provenance and Province Resolution

**Status:** Owner-approved v1.0 foundation; mandatory temporal-model amendment and open data gates  
**Campaign epoch:** 2025-01-01  
**Initial Actor Knowledge as-of:** 2025-01-01 00:00 UTC  
**World Baseline epoch:** 2025-01-01 00:00 UTC  
**Implementation status:** Documentation only. No datasets imported and no game code changed.

## 1. Campaign time and information policy

The main campaign begins at 00:00 UTC on 2025-01-01. The initial world is a frozen, versioned scenario package. Live external feeds must not silently mutate an active campaign.

Two dates must never be conflated:

- `validAt`: the date/time the fact describes in the simulated world.
- `publishedAt`: the date/time the source made the fact publicly available.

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


Every imported fact/assessment stores `fieldId`, entity and optional actor IDs, value/units/data class, `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, categorical `confidence`, source/publisher/URL/record ID, `licenseId`, checksum, method, transformation version, uncertainty range, review status and lineage IDs. For public facts, `knownAt` cannot precede public availability unless an earlier actor-specific access path is evidenced. For classified/private evidence, `publishedAt` may be null.

A source-backed value requires the exact input artifact, checksum, release and licence to be archived in the content manifest. Publication date does not decide whether a retrospective value describes the epoch; it decides when that information could become public.

The `territory.*` keys in the proposed country roster are stable references into a separately validated `TerritorialEntityRegistry`; they are not geoBoundaries feature IDs and do not predetermine ownership, control, or recognition. Exact geometry-to-entity mapping is deferred until the political roster and licensed boundary source pass their approval gates.

## 2. Three non-interchangeable data categories

### A. Verified historical/statistical data
Directly reported by an authoritative statistical agency, international organization, official treaty register, official defense publication or primary source. "Verified" means the provenance and reported value are traceable; it does not mean the underlying measurement is error-free.

### B. Documented estimates
A source's estimate, an explicitly modelled spatial disaggregation, a value carried forward from an earlier observation, a reconciled value where sources disagree, or a gap-fill. Store method, range, assumptions and source lineage. Do not label these values as official observations.

### C. Gameplay parameters
Balance coefficients, normalized combat ratings, AI weights, resistance multipliers, event weights, abstraction rules and any deliberately synthetic values. These belong to a versioned ruleset, never to the historical-data registry.

Derived-value category rule:
- verified + verified inputs, deterministic documented arithmetic only → verified-derived;
- any estimate input or imputation → estimate;
- any gameplay coefficient affecting the result → gameplay-derived.
A derived value retains links to every input and formula version. Never overwrite an original observation with a normalized game value.

## 3. Source families and limitations

| Domain | Preferred source family | Use | Important limitation |
|---|---|---|---|
| Country identity and status | UN M49, ISO 3166, UN membership/observer records, official state sources | Stable entity registry and status evidence | ISO is an identifier list, not a sovereignty ruling |
| Borders and subdivisions | geoBoundaries archived release; official national GIS where license permits | ADM0/1/2 boundary candidates | Disputed boundary treatment differs by product and country |
| Overview cartography | Natural Earth 1:10m/1:50m/1:110m | Low-LOD display and country outline fallback | Generalized cartography is not province geometry |
| Roads, rail, ports, airports | OpenStreetMap extracts and official transport datasets | Transport graph and strategic nodes | ODbL obligations require legal review of derived/bundled databases |
| Population | National censuses/statistical agencies; WorldPop; GHSL | Country totals, age/sex cohorts, gridded spatial allocation | Gridded values are estimates; do not treat pixels as census counts |
| Economy and public finance | National statistical offices; World Bank WDI; IMF WEO vintages | GDP, sectors, inflation, employment, debt, trade context | Publication vintage and reference year differ; WEO includes staff estimates |
| International trade | UN Comtrade and national customs data | Bilateral flows and commodity dependence | Reporting gaps, asymmetry, re-exports and revisions |
| Military expenditure | SIPRI Milex and official budget sources | Defense spending ranges and trends | Commercial reuse of SIPRI data requires authorization/license |
| Equipment and force structure | Official defense ministry publications, budget documents, procurement notices, UN Register, SIPRI arms-transfer methodology, licensed references | Inventory and order-of-battle estimates | Public reporting is incomplete; exact readiness and serviceability are often unknown |
| Treaties and alliances | UN Treaty Collection, official alliance documents and government releases | Membership, obligations, treaty dates | Signature, ratification, entry into force and suspension are distinct states |
| Conflicts and incidents | Official statements and properly licensed conflict datasets | Conflict status, control evidence, event chronology | Event datasets have coding definitions and access/licensing conditions |

No single source is authoritative for every field. Resolve conflicts field-by-field with documented precedence. For World Baseline, later-published retrospective datasets may be used if the observation period genuinely covers 2025-01-01 and the revision, source vintage, methodology, licence and uncertainty are recorded. For initial Actor Knowledge, use only information demonstrably accessible to the relevant actor by 2025-01-01; for example, IMF WEO October 2024 and World Bank WDI vintages then available. A later GHSL/WorldPop release that estimates the 2025 epoch may support World Baseline, but it does not become initial actor knowledge solely because its valid/observation date is 2025.

## 4. Geographic boundary options

The candidate archive is geoBoundaries gb70 (7.0), release date 2024-12-01. A release date alone does not establish that each boundary represents 2024/2025 or is commercially redistributable. The exact count of gb70 ADM2 features has not yet been calculated from downloaded archive artifacts. Current/development API counts must not be substituted for an archived-release count. See [the file-level geodata and licence audit](geodata-source-license-audit.md).

### Option A — ADM1-only
Approximate scale reference: 3,230 ADM1 units in the current geoBoundaries development build.

Advantages:
- Low geometry, memory and simulation cost.
- Easy to reconcile with national statistical data.
- Suitable for high-level economic and political simulation.

Disadvantages:
- Many regions are too large for meaningful front lines, encirclements, corridor control and localized infrastructure.
- Strategic sites can be merged into oversized territories.
- Occupation and local resistance become geographically coarse.

### Option B — ADM2 global base
Approximate scale reference: 49,191 ADM2 units in the current development build.

Advantages:
- Much more granular movement and territorial control.
- Natural link to district/municipality-level population and administrative datasets.
- A consistent global composite is available for ADM0–ADM2.

Disadvantages:
- ADM2 coverage and size vary substantially by country.
- Some countries have very large rural units; others have many tiny urban units.
- An administrative polygon is not always a good military/economic gameplay unit.
- The archived pre-campaign release may have different coverage and geometry.

### Option C — Hybrid ADM2 plus selective game-province subdivision
Use ADM2 as the global base. Split only where objective criteria show that one polygon hides materially distinct gameplay areas: very large land area, high population concentration, separated urban clusters, major river barriers, mountain passes, ports, straits, canal approaches, major rail/road junctions or independently contestable industrial corridors.

Advantages:
- Retains broad global coverage and source traceability.
- Adds meaningful maneuver and strategic-objective resolution where it matters.
- Avoids globally subdividing empty deserts, tundra, forests and remote islands without gameplay value.

Disadvantages:
- Requires custom topology and stable parent-child lineage.
- More complex data QA, balancing and UI selection.
- Splits may not align with administrative reporting units.

**Recommendation: Option C.** Use ADM2 as a baseline spine, then selective subdivision. The provisional planning envelope of 50,000–75,000 gameplay provinces is a benchmark range only, not a committed count. Test 20k, 50k, 75k and 100k variants. Final count is a Phase 0/2 data and performance decision.

## 5. Rules for creating a game province

A split is allowed only if:
1. The source geometry is valid and topologically repairable without inventing borders.
2. The new children form a non-overlapping partition of the parent within a documented area tolerance.
3. Each child has stable ID and parent lineage.
4. Population, built-up area, resource estimates and economic totals reconcile to the parent within declared uncertainty.
5. Movement adjacency is derived from shared boundaries or explicit transport links.
6. Each split has a documented gameplay reason and a reproducible transformation recipe.

Do not split solely by arbitrary equal-area cells across the entire world. Use a constrained subdivision pipeline with terrain, settlement, transport and hydrography evidence. If a parent cannot be split defensibly, keep it intact and model strategic sites as province-level locations/nodes.

## 6. Political identity and the 196-state roster

The 196 playable-country count is a game roster requirement, not an automated result of counting map polygons or ISO codes. Maintain separate registries:
- `PlayableCountryRegistry`: exactly 196 scenario actors, with an explicit inclusion policy and status evidence.
- `TerritorialEntityRegistry`: dependencies, special administrative areas, disputed territories, overseas territories and non-sovereign map entities.
- `MapFeatureRegistry`: geometry features from each boundary source.
- `RecognitionRegistry`: directional recognition and diplomatic positions by actor.

A territory can exist on the map without being a playable sovereign state. A playable country can have multiple discontiguous map territories. A disputed territory may have competing claims and a de facto controller without forcing one universal diplomatic recognition value.

The 196-entry political composition is proposed in [country-roster-196.md](country-roster-196.md) and remains a sign-off gate. Do not infer the playable roster from Natural Earth feature counts, geoBoundaries feature counts, or ISO code lists.

## 7. Geography and topology pipeline

Canonical storage: WGS84 longitude/latitude geometry, normalized longitudes in [-180, 180), with source CRS and transformation metadata. Validate antimeridian crossings, polar rings, holes, multipolygons, slivers, self-intersections, duplicate IDs, orphan parents and cross-border overlaps.

Build artifacts:
- high-resolution source geometry archive;
- canonical topology graph;
- province adjacency and transport-node graph;
- simplified LODs for overview, regional and province zoom;
- spatial index for province hit testing;
- map-feature-to-game-province and source-ID lineage tables.

Do not use polygon centroid as the only representative point; concave polygons and islands can have centroids outside the land. Store an interior point for picking and a separate display label point.

Globe and flat map use the same canonical geometry and province IDs, with separate projection/rendering adapters. Picking must return stable province IDs, not feature array indices.

## 8. Population and economic spatial allocation

Prefer direct subnational statistics where the reference period, boundary and license match. Otherwise:
1. Start with a country total or administrative total.
2. Use gridded population (e.g. WorldPop/GHSL) as a spatial weighting surface.
3. Allocate by area-weighted raster integration over the canonical province geometry.
4. Reconcile allocated province totals to the authoritative country total using a documented constrained scaling method.
5. Preserve age/sex cohort ratios as estimates unless source data supports finer geography.
6. Record the allocation model, raster epoch, grid resolution, CRS and uncertainty.

Never use a 2025 projection as if it were a 2025 census. GHSL 2025 projection products must be marked estimate/projected.

## 9. Performance model for this world

The engine must not run every expensive formula over every province on every frame. Rendering is not simulation. Use:
- structure-of-arrays or typed-array storage for hot numeric province fields;
- immutable/static content separated from mutable state;
- dirty sets and dependency-version invalidation;
- incremental country/region aggregates;
- event-driven recalculation for infrequent changes;
- subsystem cadence: daily for movement, combat, active occupation, critical logistics and prices/shortages; weekly/monthly for slower economic reconciliation; monthly/quarterly for demographic transitions; strategic AI every 30 days or on major event; operational AI weekly and daily in active theaters;
- no per-frame world-wide state traversal;
- snapshot diffs or compact snapshots for UI.

Benchmark matrix: 20k / 50k / 75k / 100k provinces × 196 countries, with peace and multi-front war scenarios. Measure tick p50/p95/p99, AI CPU, allocations, heap, snapshot size/transfer, pathfinding cache hit rate, geometry memory, GPU draw calls and frame time at globe/flat-map zoom levels.

Existing 100 ms median / 250 ms p95 daily-tick values are aspirational targets only. They are not acceptance claims until the reference hardware, scenario and province count are frozen and the benchmark is run. If a target is missed, optimize algorithmic work and cadence before reducing simulation fidelity.

## 10. License gate

See the [detailed source-by-source commercial-use and redistribution audit](geodata-source-license-audit.md). gb70 remains a candidate, not an approved source.

- Natural Earth is public domain and suitable for overview cartography.
- geoBoundaries files must be reviewed by release, product and individual file license; archive attribution and release metadata.
- GADM is not approved for a redistributable commercial game without written permission.
- OpenStreetMap is ODbL; assess share-alike and database/derivative obligations before redistributing derived transport data.
- WorldPop is CC BY 4.0; retain attribution and dataset metadata.
- SIPRI database commercial use requires authorization/license.

No source enters a distributable build until license approval is recorded.

## 11. Source references

- geoBoundaries releases and API: https://www.geoboundaries.org/api
- geoBoundaries global composites: https://www.geoboundaries.org/globalDownloads
- Natural Earth: https://www.naturalearthdata.com/
- GADM license: https://www.gadm.org/license.html
- OpenStreetMap license: https://www.openstreetmap.org/copyright
- WorldPop methods: https://www.worldpop.org/methods/populations/
- WorldPop license: https://www.worldpop.org/faq/
- GHSL WUP 2025: https://human-settlement.emergency.copernicus.eu/GHSWUPDownload.php
- World Bank Indicators API: https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api
- IMF WEO conventions: https://data.imf.org/Datasets/WEO
- UN Comtrade API: https://comtrade.un.org/en/api-docs
- SIPRI military expenditure: https://www.sipri.org/databases/milex
- SIPRI arms-transfer methods: https://www.sipri.org/databases/armstransfers/sources-and-methods

## 12. Acceptance criteria

- World Baseline epoch and initial Actor Knowledge as-of are each exactly 2025-01-01 00:00 UTC, but are stored as distinct semantic concepts.
- Every imported factual field or assessment has complete provenance, source version, licence, checksum, observation period, validAt, publishedAt, knownAt where actor-scoped, confidence and lineage.
- Later-published retrospective sources may enter World Baseline when they demonstrably describe the epoch; they must not enter initial Actor Knowledge absent a documented earlier actor access path.
- AI decisions are generated only from actor-scoped ActorKnowledgeReadModel; no direct WorldBaseline truth access or cross-actor private-knowledge leakage.
- The chosen boundary release is archived and reproducible.
- The proposed [196-country roster](country-roster-196.md) is owner-approved, explicit and separately validated.
- Every province has stable identity, valid parentage, geometry status and topology.
- ADM2-to-game-province transformations preserve area and reconcile population/economic allocations.
- File-level licence audit passes for every redistributed data source.
- [Province-scale benchmark methodology](../quality/province-scale-benchmark-methodology.md) has been executed on the frozen reference hardware and covers 20k/50k/75k/100k stress cases; measured outcomes are clearly separated from projections.
- Final province resolution is approved before large-scale content import.
