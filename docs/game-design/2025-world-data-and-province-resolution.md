# 2025 World Baseline, Data Provenance and Province Resolution

**Status:** Architecture/GDD decision proposal v1.0  
**Campaign epoch:** 2025-01-01  
**Knowledge cutoff:** 2025-01-01  
**Implementation status:** Documentation only. No datasets imported and no game code changed.

## 1. Campaign time and information policy

The main campaign begins at 00:00 UTC on 2025-01-01. The initial world is a frozen, versioned scenario package. Live external feeds must not silently mutate an active campaign.

Two dates must never be conflated:

- `validAt`: the date/time the fact describes in the simulated world.
- `publishedAt`: the date/time the source made the fact publicly available.

The default campaign information cutoff is 2025-01-01. A source released after this cutoff cannot be used to give the initial AI or player knowledge that would not have been available at campaign start. A later-revised historical series may be retained in a research archive, but cannot silently replace the campaign's frozen baseline.

When an annual 2024 statistic was not published by 2025-01-01, use the latest available pre-cutoff observation (often 2023 or earlier), or a documented estimate. Carry-forward is not equivalent to a verified 2025 observation and must be marked as an estimate.

Every data value stores:
- `fieldId`, `entityId`, `value`, `unit`, `category`;
- `validAt`, `referencePeriodStart`, `referencePeriodEnd`;
- `publishedAt`, `retrievedAt`, `sourceRelease`, `sourceRecordId`;
- `sourceUrl`, `publisher`, `licenseId`, `sha256`;
- `method`, `transformationVersion`, `uncertaintyLow`, `uncertaintyHigh`;
- `confidence`, `reviewStatus`, `lineageIds`.

A datum is not considered source-backed until the exact downloaded artifact, checksum, release and license are archived in the content manifest.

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

No single source is authoritative for every field. Resolve conflicts field-by-field with a documented precedence rule, not by choosing one universal provider. Every release must have been published on or before 2025-01-01 to enter the initial information state. For macroeconomics, use an archived IMF WEO vintage available by the cutoff (for example October 2024) and the latest World Bank WDI observations/releases available by the cutoff; later releases can be kept in a research archive but not silently imported into the start state. For population grids, use only a pre-cutoff release. A 2025-epoch GHSL/WorldPop product published after 2025-01-01 is not eligible for the initial knowledge state, even if it estimates a 2025 reference epoch.

## 4. Geographic boundary options

The current geoBoundaries API documentation reports a global development build with 49,191 ADM2 units and 49,084 ADM2 units linked to both ADM0 and ADM1. These counts are a scale reference, not the final campaign count: the campaign must use a numbered release available by the 2025-01-01 information cutoff, and its own count must be recomputed from downloaded files.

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

The exact 196-entry roster and its disputed-status policy remain a content sign-off gate. Do not silently infer it from Natural Earth feature counts.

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

- The campaign start and information cutoff are exactly 2025-01-01.
- Every imported factual field has a complete provenance record and checksum.
- No post-cutoff publication is used in the initial AI/player information state unless explicitly labeled as a later scenario patch.
- The chosen boundary release is archived and reproducible.
- The exact 196 playable-country roster is explicit and separately validated.
- Every province has stable identity, valid parentage, geometry status and topology.
- ADM2-to-game-province transformations preserve area and reconcile population/economic allocations.
- License audit passes for every redistributed data source.
- Province-count and performance report covers 20k/50k/75k/100k stress cases.
- Final province resolution is approved before large-scale content import.
