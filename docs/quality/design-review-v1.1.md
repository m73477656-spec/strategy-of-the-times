# Final Design Review — Strategy of the Times v1.1 documentation amendment

**Review date:** 2026-12-21  
**Base decision:** Owner-approved Game Design Document and architecture v1.0  
**Amendment:** Mandatory World Baseline / Actor Knowledge separation; political roster proposal; geodata/licence screening; province-scale benchmark methodology; cross-plan consistency review  
**Branch:** `docs/game-design-architecture`  
**Status:** Documentation review complete; three owner decision gates remain open. No implementation authorized.

## 1. Executive result

The owner-approved v1.0 architecture and GDD remain the project's principal design foundation. This amendment does not change the selected technology stack, engine architecture, authoritative simulation model, approved formulas, or subsystem plan order.

The mandatory historical-data clarification has been integrated across the GDD, architecture, source-data specification, AI, military, economic, diplomacy, province visibility, cross-system contracts, central mathematical registry, quality strategy, master specification, and all ten Superpowers plans.

Three decision gates remain unresolved and prevent full-scale implementation:

1. Owner approval of the concrete 196-actor political roster and special-entity policy.
2. Approval of a commercially redistributable geographic source after exact archive, source-file licence, coverage, geometry and topology verification.
3. Selection of the final gameplay province count after the 20k/50k/75k/100k benchmark suite is executed on the frozen reference configuration.

Closing those gates does not itself start coding. A separate owner command is required.

## 2. Decisions confirmed and carried forward

- Main campaign epoch: 2025-01-01 00:00 UTC.
- Technology baseline remains React 19, TypeScript, Vite, Zustand, Three.js and React Three Fiber v9.
- Simulation remains pure TypeScript, authoritative inside a Web Worker, deterministic, versioned and independent from presentation state.
- Hybrid geography remains approved as a design direction: ADM2 as the global starting spine with selective, reproducible gameplay subdivision.
- 50k–75k provinces remains a planning envelope only. It is not a target, a final requirement, or a performance claim.
- The 196 playable actors remain an explicit political manifest independent of boundary feature counts or ISO records.
- GADM is excluded absent explicit permission; OSM is a separate ODbL legal gate.
- Local persistence remains the selected first release path; Supabase/cloud remains deferred.
- No gameplay implementation, production data ingestion, project configuration change, Supabase project/schema, or pull request was created.

## 3. Mandatory temporal model amendment

The former single information-cutoff concept is replaced by two independent models:

### World Baseline

Represents the factual state of the simulated world at 2025-01-01 00:00 UTC. A later-published retrospective source may improve the World Baseline if it demonstrably describes the epoch, is methodologically suitable, and retains source version, provenance, uncertainty, licence and transformation lineage.

### Actor Knowledge

Represents what each individual government, intelligence service, or player actor could access at a given campaign time. Initial Actor Knowledge is evaluated as-of 2025-01-01 00:00 UTC. A late-published retrospective fact does not automatically enter any actor's initial knowledge. Private intelligence, public releases, diplomacy, reconnaissance and observation become available through actor-specific acquisition or publication events.

Required metadata includes `validAt`, `observationPeriod`, `publishedAt`, immutable `sourceVersion`, actor-scoped `knownAt`, categorical `confidence`, data class, source, licence, method, transformation version, uncertainty and lineage.

**Information access boundary:** authoritative simulation outcomes use actual WorldBaseline/WorldState. AI and player decision-support interfaces use only `ActorKnowledgeReadModel(actorId, asOfTick)`. Hidden truth, another actor's private reports, and unknown values cannot leak through AI inputs, worker snapshots, map overlays, inspectors, event streams, caches or pathfinding. Unknown is not zero.

This is now reflected in all ten plans and has explicit test requirements. It is a design obligation; those tests have not yet been implemented or executed.

## 4. Political roster proposal

The new [196-country roster](../game-design/country-roster-196.md) proposes:

- 193 UN Member States;
- Kosovo;
- State of Palestine;
- Taiwan.

The proposed composition is a game-design classification, not a universal legal ruling. The roster separately records the Holy See, Vatican City State, Western Sahara, the Polisario movement, dependencies, autonomous territories and other disputed cases without automatically converting every geographic feature or de facto authority into a playable sovereign country.

Kosovo uses `country.kos` and the user-assigned `XKX` code; this is not represented as an ISO 3166-1 assignment. The proposed Palestine and Taiwan actors retain their respective ISO alpha-3 identifiers, while recognition/claims/administration are modelled separately.

**Static roster validation performed:** the candidate table was parsed and compared with a 193-code UN-member reference list. Result: 193 UN-core entries + 3 proposed additions = 196 rows; 196 unique internal country IDs; no duplicate ID found; no missing or unexpected UN-core ISO-3 code in that comparison. This validates list arithmetic and identifiers only. It does not settle the political policy or validate territorial geometry.

**Open:** owner must approve the 193+3 composition and the treatment of the Holy See/Vatican City and Western Sahara before this becomes the final political manifest.

References: [UN Member States](https://www.un.org/about-us/member-states), [UN Membership Research Guide](https://research.un.org/en/unmembers/), [UN non-member observer states](https://www.un.org/en/about-us/non-member-states), [UNGA Resolution 67/19](https://digitallibrary.un.org/record/735611), [UNSC Resolution 1244](https://digitallibrary.un.org/record/274488), [UN Western Sahara dossier](https://www.un.org/dppa/decolonization/en/nsgt/western-sahara).

## 5. Geographic source and licence audit

The new [geodata source and licensing audit](../game-design/geodata-source-license-audit.md) screens the intended source families and their commercial-distribution implications.

### geoBoundaries

Official geoBoundaries documentation identifies the archived **gb70 / 7.0** release as dated **2024-12-01**. That is a viable release-date candidate for a 2025 campaign source package. It does not prove that every layer represents the same historical year or carries the same licence.

The audit separates:
- per-country `gbOpen` files and their original source terms;
- the `CGAZ` global gap-filled/simplified composite and its own disputed-area cartographic policy;
- exact source release and boundary year represented;
- per-file `boundaryLicense`, `licenseDetail` and `licenseSource`;
- required attribution, derivative-database and share-alike obligations.

**Not completed:** the gb70 archive itself has not been downloaded and checksummed in this review. No exact gb70 file-level licence, commercial redistribution right, 196-entity coverage count, geometry quality, parent hierarchy or topology result is claimed. gb70 therefore remains a candidate and must not enter an approved commercial build until the file-level gate passes.

### Other sources

| Source | Screening result | Current disposition |
|---|---|---|
| Natural Earth | Public domain; commercial use, modification and redistribution permitted | Suitable for low-LOD overview/cartographic fallback only |
| GADM 4.1 | Academic/non-commercial terms; commercial redistribution requires prior permission | Excluded absent explicit written permission |
| OpenStreetMap | ODbL with attribution/share-alike and derivative-database implications | Separate legal review; no ingestion/bundling approval |
| WorldPop | Relevant datasets generally CC BY 4.0; verify the exact product release | Conditional on per-product provenance and attribution |
| GHSL | CC BY 4.0 conditions and product-specific citation | Conditional on exact product/release and temporal validity |
| World Bank datasets | CC BY 4.0 is the default for World Bank-produced open data, but exceptions exist | Licence check per dataset |
| IMF WEO | Data/content reuse conditions vary; systematic or commercial redistribution may require permission | Do not package until product-specific rights review |
| UN Comtrade | API accessibility is not a general redistribution licence | Permission/redistribution terms required |
| SIPRI | Commercial use requires authorization | Excluded until licensed |

This is a documentary rights screen, not a legal opinion. Ambiguity blocks commercial ingestion.

Official source links: [geoBoundaries API/releases](https://www.geoboundaries.org/api), [geoBoundaries repository licence](https://github.com/wmgeolab/geoBoundaries/blob/main/LICENSE), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/), [GADM licence](https://www.gadm.org/license.html), [OSM copyright/licence](https://www.openstreetmap.org/copyright), [WorldPop FAQ](https://www.worldpop.org/faq/), [GHSL citation/use conditions](https://human-settlement.emergency.copernicus.eu/GHSLhowToCite.php), [World Bank public licences](https://datacatalog.worldbank.org/public-licenses), [IMF copyright and usage](https://www.imf.org/en/About/copyright-and-terms), [UN Comtrade use policy](https://uncomtrade.org/docs/policy-on-comtrade-data-use/), [SIPRI terms](https://www.sipri.org/about/terms-and-conditions).

## 6. Province scale and benchmark methodology

The new [province-scale benchmark methodology](province-scale-benchmark-methodology.md) defines four workload tiers: 20,000, 50,000, 75,000 and 100,000 gameplay provinces.

It nominates a reference profile for future reproducible testing:
- AMD Ryzen 5 7600 (6 cores / 12 threads);
- 32 GB DDR5;
- NVIDIA RTX 4060 8 GB;
- 1 TB NVMe;
- Windows 11 x64;
- current stable Chromium/WebGL2;
- 1920×1080 at 60 Hz.

This is a proposed test configuration, not hardware tested during this review. The report defines cold/warm loading, geometry preparation, globe and flat-map frame time, picking latency, neighbour lookup, ownership/control updates, simulation tick, all-196 AI work, pathfinding/supply, save/load, memory and soak tests.

Count ratios (1.0× / 2.5× / 3.75× / 5.0× relative to 20k) are workload-size arithmetic only. They are not measured RAM, milliseconds, FPS, file size or GPU-cost predictions.

**Not completed:** no benchmark run, browser render test, geometry preparation, runtime profiling, memory test, picking latency test, AI benchmark or save/load benchmark has been performed. No final province count is selected.

## 7. Cross-document and ten-plan review

All ten Superpowers plans were rechecked against the GDD, specification, system contracts, data policy and acceptance gates.

| Plan | Dependency alignment | TDD structure | Temporal/visibility contract |
|---|---|---|---|
| 01 Engine Kernel | First; no upstream plan | Failing tests per task and completion gate | Included |
| 02 World & Geography | Depends on 01 | Failing tests per task and completion gate | Includes late-published baseline vs actor-knowledge tests |
| 03 Population & Economy | Depends on 01–02 | Failing tests per task and completion gate | Included |
| 04 Production & Manpower | Depends on 01–03 | Failing tests per task and completion gate | Included |
| 05 Military & Logistics | Depends on 01–04 | Failing tests per task and completion gate | Includes intelligence/visibility constraints |
| 06 Diplomacy & Politics | Depends on 01–03 and 05 | Failing tests per task and completion gate | Included |
| 07 Country AI | Depends on 03–06 | Failing tests per task and completion gate | Planner inputs use actor-scoped knowledge |
| 08 Campaign UI & Map | Depends on 01–02 | Failing tests per task and completion gate | Player map/inspector visibility is actor-scoped |
| 09 Persistence & Save | Depends on 01 | Failing tests per task and completion gate | Persists per-actor knowledge and acquisition history |
| 10 Integration & Performance | Depends on 01–09 | Failing tests per task and completion gate | Includes no-leak and retrospective-source checks |

The dependency DAG in the quality roadmap matches these plan dependencies. Each plan retains test-first tasks, test commands, explicit deliverables and a completion gate. The revised AI planner signatures use `ActorKnowledgeReadModel`; the geography ingestion tests now distinguish late-published retrospective facts from initial actor knowledge.

## 8. Formula, terminology and interface consistency

- The central mathematical registry was compared to its pre-amendment contents. The original text is byte-for-byte preserved as a prefix; the only addition is an epistemic-input boundary section.
- No approved v1.0 equation, coefficient, unit convention, parameter ID or balance value was intentionally changed.
- Actual simulation outcomes use authoritative WorldState; AI decision models use actor-scoped estimates and confidence. This prevents a model's forecast inputs from being confused with the actual state.
- Country, territorial entity, map feature, province, owner, controller, administrator, claim and recognition remain distinct.
- Worker snapshots and player map/inspector/event views are now specified as actor-scoped. An AI-only filter would be insufficient if the UI or map exposed the same hidden values.
- The original v1.0 review file is retained as historical evidence and carries a supersession note for DR-09. This report takes precedence for the temporal model.

## 9. Documentation checks executed

The following checks were actually performed against GitHub branch contents:

1. Parsed the candidate country table: 196 rows, with 193 UN-core ISO-3 entries and 3 additional actor rows.
2. Compared the 193 UN-core ISO-3 codes against a reference list; no missing or unexpected code was found.
3. Checked uniqueness of the country IDs; no duplicate ID was found.
4. Re-read all ten plans: each contains a completion gate, test-first task blocks and the shared temporal/visibility contract.
5. Validated relative Markdown link targets in the changed GDD, data/source/quality specifications and plans against the branch tree; no missing target path was found.
6. Scanned reviewed specifications/plans for the superseded single-cutoff wording; no stale instance was found in the reviewed current documents.
7. Compared the central math registry with the prior v1.0 file: original equations and parameter content remained unchanged.
8. Checked source reference URLs and licence terms through official source documentation where available.

These were documentation/static checks, not software tests.

### Not run / not measured

- No `npm test`, Vitest, typecheck, lint, production build or browser E2E test: no implementation was created in this work.
- No geoBoundaries archive import, checksum, per-file licence verification, 196-territory coverage count, GIS geometry validation or topology build.
- No actual 20k/50k/75k/100k benchmark, runtime/RAM/GPU measurement, simulation tick timing, AI benchmark, rendering test or load test.
- No source datasets were downloaded into the repository.
- No code, package manifest, application configuration, workflow, Supabase project or database schema was changed.

## 10. Files changed

### New documents
- `docs/game-design/country-roster-196.md`
- `docs/game-design/geodata-source-license-audit.md`
- `docs/quality/province-scale-benchmark-methodology.md`
- `docs/quality/design-review-v1.1.md`

### Updated design and system documents
- `docs/game-design/GAME_DESIGN_DOCUMENT.md`
- `docs/game-design/2025-world-data-and-province-resolution.md`
- `docs/game-design/architecture.md`
- `docs/game-design/system-contracts-and-examples.md`
- `docs/game-design/world-and-provinces.md`
- `docs/game-design/ai-and-mathematical-models.md`
- `docs/game-design/mathematical-models-and-parameter-registry.md`
- `docs/game-design/economy-and-production.md`
- `docs/game-design/personnel-and-equipment.md`
- `docs/game-design/military-and-war.md`
- `docs/game-design/diplomacy-and-politics.md`

### Updated quality and project specification documents
- `docs/quality/design-review-v1.md` (historical supersession note)
- `docs/quality/test-strategy-and-roadmap.md`
- `docs/superpowers/specs/2026-12-21-strategy-of-the-times-design.md`

### Updated Superpowers plans (all ten)
- `docs/superpowers/plans/2026-12-21-engine-kernel.md`
- `docs/superpowers/plans/2026-12-21-world-geography.md`
- `docs/superpowers/plans/2026-12-21-population-economy.md`
- `docs/superpowers/plans/2026-12-21-production-manpower.md`
- `docs/superpowers/plans/2026-12-21-military-logistics-war.md`
- `docs/superpowers/plans/2026-12-21-diplomacy-politics.md`
- `docs/superpowers/plans/2026-12-21-country-ai.md`
- `docs/superpowers/plans/2026-12-21-campaign-ui-map.md`
- `docs/superpowers/plans/2026-12-21-persistence-save.md`
- `docs/superpowers/plans/2026-12-21-integration-performance.md`

## 11. Remaining owner decisions

1. Approve, amend, or reject the proposed composition of 193 UN members + Kosovo + Palestine + Taiwan, including the Holy See/Vatican City and Western Sahara treatment.
2. Approve a boundary dataset only after the exact gb70 file-level audit has verified licence, redistribution, coverage, source year, topology and geometry; otherwise choose a licensed alternative.
3. Approve the final province count only after real 20k/50k/75k/100k workloads have been imported and benchmarked.

After all three gates are closed, wait for the owner's separate command before starting implementation.

## 12. Repository safety and branch status

Changes were committed only to `docs/game-design-architecture`. The branch was created for documentation work and remains separate from `main`.

Final repository-state verification:

| Ref | Final verification |
|---|---|
| `main` | `2e2bc63d98b0996f74a76287d034db5d5cc8c741` — unchanged |
| `docs/initial-roadmap` | `ce5fd88524d4d0491e3f9d1411fc053bef0abebc` — unchanged |
| `feat/web-supabase-foundation` | `ef43580ce8653ce0e69b961a9e4aa988fb5932a2` — unchanged |
| `feat/browser-earth-globe` | `9d2d28235ae76fad1a0a5b0b1824a5b058cafced` — unchanged |
| `feat/browser-globe-mvp` | `5dc7497f54258ee634840057aa29f98920d20ee7` — unchanged |
| `feat/interactive-political-globe` | `41cf831ee78090a36d42edc3c161c8f31cbd7681` — unchanged |

All five pre-existing PRs remained **open and unmerged** at final check:
- PR #1: `docs/initial-roadmap → main`, head `ce5fd88524d4d0491e3f9d1411fc053bef0abebc`.
- PR #2: `feat/web-supabase-foundation → docs/initial-roadmap`, head `ef43580ce8653ce0e69b961a9e4aa988fb5932a2`.
- PR #3: `feat/browser-earth-globe → main`, head `9d2d28235ae76fad1a0a5b0b1824a5b058cafced`.
- PR #4: `feat/browser-globe-mvp → main`, head `5dc7497f54258ee634840057aa29f98920d20ee7`.
- PR #5: `feat/interactive-political-globe → main`, head `41cf831ee78090a36d42edc3c161c8f31cbd7681`.

The documentation branch head after this report commit is recorded in the delivery message. No PR was created, merged, closed or updated by this documentation work. The original five feature branches were not targeted for writes.
