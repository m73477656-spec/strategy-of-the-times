# Design Review Report — v1.0

**Review date:** 2026-12-21  
**Reviewed baseline:** ten original v0.1 documents plus the v1.0 amendments  
**Result:** Architecture/GDD can proceed to owner approval as a design baseline. It is not yet a production-ready historical data package.  
**Code status:** No game code, dependencies, Supabase schema or app configuration changed.

**Historical-review note (v1.1):** This document records the v1.0 review state. Its DR-09 reference to a single 2025 information cutoff is superseded by the mandatory two-model rule in [design-review-v1.1.md](design-review-v1.1.md): retrospective sources may reconstruct World Baseline, but do not automatically enter actor-specific initial knowledge. In case of conflict, use the v1.1 review and current GDD/specification.

## 1. Review scope

Reviewed:
- master design specification and consolidated Game Design Document;
- central mathematical models and parameter registry;
- application/simulation architecture;
- world/province model;
- economy/production;
- military/logistics/war;
- manpower/equipment;
- diplomacy/domestic politics;
- country AI/mathematical rules;
- cross-system contracts/examples;
- quality/testing/roadmap.

Also checked the ten Superpowers implementation plans, the dependency DAG, data-source documentation and the repository branch/PR status.

## 2. Findings and corrections

| ID | Finding in v0.1 | Risk | v1.0 disposition |
|---|---|---|---|
| DR-01 | Provenance categories A/B/C/D conflicted with the approved three categories | Historical facts, estimates and gameplay values could be mixed | Replaced with verified / estimate / gameplay categories and lineage inheritance |
| DR-02 | One province-wide control progress value was ambiguous with multiple occupiers | Two forces could overwrite or combine control progress | Progress is keyed by province and candidate controller; controller transition is explicit |
| DR-03 | Military movement formula multiplied base speed by terrain/weather/supply penalties | Difficult terrain could increase speed instead of travel time | Standardized all modifiers as travel-time multipliers |
| DR-04 | Combat casualty share did not state which side received losses | Sign ambiguity and inconsistent casualty direction | Added symmetric side-specific loss fractions, capped by committed strength |
| DR-05 | Budget formula removed surplus after debt repayment | Cash could disappear from the simulation | Separate cash, reserves and debt; surplus repays debt then increases reserves; deficit draws reserves then borrows |
| DR-06 | Materials/energy appeared both as production-function inputs and as coverage multipliers | Risk of double-counting physical input constraints | Initial approved production function uses productivity/capital/labor potential plus delivered-input coverage |
| DR-07 | Daily tick wording implied every subsystem recalculated every day | Unnecessary work at 50k+ provinces | Daily clock retained; subsystem cadence is daily/weekly/monthly/quarterly with event-triggered recalculation |
| DR-08 | Performance targets had no fixed hardware or province-count basis | Targets could be mistaken for demonstrated performance | Marked aspirational; added 20k/50k/75k/100k benchmark matrix and required hardware metadata |
| DR-09 | Campaign date and source publication date were not separate | Future revisions could leak into 2025 start knowledge | Added validAt/publishedAt and 2025-01-01 information cutoff |
| DR-10 | Global boundary feature count could be mistaken for the 196-state roster | Territories/disputed entities could be misclassified | Separate playable-state, territorial-entity, recognition and map-feature registries |
| DR-11 | GADM's license was not addressed | Commercial redistribution risk | GADM excluded without written permission; OSM and geoBoundaries require per-product license review |
| DR-12 | Historical military inventory/readiness could be interpreted as exact | Public reporting is incomplete | Split total, active, reserve, deployed, operational estimate and pipeline; unknown is not zero |

## 3. Geographic source findings

The geoBoundaries API page reports a current development build with 49,191 ADM2 units and 49,084 units linked to ADM0 and ADM1. This establishes that ADM2-scale global data is on the order of 50k polygons. It is not the final campaign count.

The campaign cutoff requires an archived pre-2025 release. geoBoundaries release gb70 is dated 2024-12-01; it is the initial candidate to audit. Counts and topology must be recomputed from that exact archive. The current development build or a 2025/2026 release must not silently replace it.

Natural Earth is public domain and useful for low-detail overview LOD, but not a province base. geoBoundaries CGAZ provides global ADM0–ADM2 layers but its disputed-boundary treatment follows a particular policy and must be documented. Individual country boundary files may reflect country self-representation and can overlap in disputed areas. The game must preserve recognition and control independently of a single map-provider political view.

GADM v4.1 lists 400,276 administrative areas, but its license restricts use to academic/non-commercial use and prohibits redistribution/commercial use without permission. It is not approved for a redistributable commercial build without written permission.

OpenStreetMap is ODbL. Roads, rail, ports and other transport data may be valuable, but derived database and share-alike obligations require a legal review before bundling/redistributing the derived graph. WorldPop is CC BY 4.0; gridded population is a modelled estimate. GHSL 2025 products include projections and must not be presented as census observations.

## 4. Performance feasibility assessment

A 50k–75k province model with 196 state actors is architecturally plausible in a browser only if:
- the engine is a Web Worker and has no render dependencies;
- hot province values use compact indexed arrays/typed arrays;
- static geometry and mutable state are separated;
- country/region aggregates are incremental;
- unchanged subsystems use dirty sets and dependency-version invalidation;
- AI search is tiered and bounded;
- daily simulation does not rebuild global geometry or traverse all map features;
- demographic/fiscal/slow economic work uses slower declared cadences;
- snapshots are compact/diffed and serialized outside tick-critical code.

This is a feasibility assessment, not a benchmark result. No app exists on main, so no simulation performance can be measured yet. The initial benchmark must compare 20k, 50k, 75k and 100k provinces under peace, crisis, one-front and multi-front war. If p95 tick time fails, optimize algorithms and cadence before reducing gameplay detail.

## 5. System completeness assessment

The domain documents and central formula registry cover the required systems at design level:
- province ownership/control/occupation/transfer/resistance/claims;
- movement, fronts, supply, combat, casualties, capitulation, armistice and peace;
- manpower pools, conscription, training, replacement and demographic limits;
- equipment taxonomy, recipes, industrial capacity, queues, stockpiles, assignment, repair, modernization and arms trade;
- bilateral relations, trust, tension, treaties, guarantees, blocs, sanctions, dependence and negotiations;
- economy, production, budget, trade, infrastructure and resource constraints;
- domestic politics and legitimacy;
- deterministic AI and simulation cadence;
- cross-system contracts and integration examples.

Remaining content work is not a missing software subsystem; it is the creation and verification of the actual campaign data: exact roster, country governments, force structures, equipment inventories, population cohorts, macroeconomic baselines, treaty/organization memberships, bilateral trade, conflicts and territorial claims. Those require field-level sources and may be estimates. The design documents do not claim those datasets have already been collected.

## 6. Remaining approval gates

1. Approve the exact 196-entry playable roster and disputed-status policy.
2. Approve geoBoundaries gb70 as the candidate pre-campaign boundary release after license and topology audit.
3. Approve hybrid ADM2 plus selective subdivision, with final count determined by reproducible data audit and benchmark.
4. Approve the data-source license matrix for commercial redistribution.
5. Approve the initial formula/ruleset calibration after sensitivity tests.
6. Approve reference hardware and numerical performance budgets.
7. Approve the ten implementation plans and dependency DAG.

## 7. Repository safety

All document changes were made only on `docs/game-design-architecture`. The five legacy branches were not modified. PRs #1–#5 remain open and unmerged. No branch was deleted, no PR was closed, no code was merged, and no Supabase project/schema was created.

## 8. Verification limits

This review verified document contents and GitHub branch/PR metadata. It did not run app tests or benchmarks because the main branch contains no application implementation. It did not download and checksum the full global geography/economic/military datasets; that is a gated data-ingestion task after approval.

## 9. Formula registry review

The central mathematical-models document now consolidates units and formula contracts for population conservation, recruitment, labor, production, prices, budgets, debt, inflation, construction, territorial control, resistance, movement, supply, combat, diplomacy, domestic stability and AI utility. A dimensional review corrected recruitment willingness to a person/day capacity and separated commodity-specific supply demand rather than summing unlike units.

These formulas are explicit starting models. Their coefficients are not yet historically calibrated. Each implementation plan must add hand-computable fixtures, monotonicity/bounds tests, conservation properties and parameter sensitivity runs before a formula is accepted.
