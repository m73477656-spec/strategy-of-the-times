# Geodata source and licensing audit — gb70 candidate

**Status:** research and documentary screening complete; source not approved for commercial production.  
**Candidate archive:** geoBoundaries **gb70 / release 7.0**, dated **2024-12-01**.  
**Proposed use:** country-by-country ADM2 as the administrative starting layer, supplemented only by approved selective subdivisions.  
**Audit limitation:** the exact gb70 archive artifacts were not downloaded, checksummed, or validated geometrically in this pass. The per-feature licence/coverage/topology audit is still an explicit release blocker.

## 1. Decision summary

| Source/product | Intended use | Commercial/re-distribution position | Current decision |
|---|---|---|---|
| geoBoundaries gb70 / gbOpen | Candidate per-country ADM0/1/2 boundary inputs | Licence is source-file-specific; geoBoundaries metadata exposes `boundaryLicense`, `licenseDetail`, and `licenseSource`. Some source licences permit commercial adaptation; conditions vary. | Candidate only; audit every exact country/level artifact before ingest |
| geoBoundaries gb70 / CGAZ | Candidate global cross-check / continuous gap-filled comparison layer | The composite combines source inputs; its use must follow the release and input terms, not an assumed blanket licence. Disputed-area treatment follows U.S. Department of State definitions. | Not selected as political-truth layer; use only after per-artifact licence and policy review |
| Natural Earth | Low-LOD display, country outline fallback, visual QA | Public domain; commercial use, modification, and redistribution allowed under Natural Earth's terms. | Approved for those limited cartographic purposes |
| GADM 4.1 | No use planned | GADM states data are for academic and other non-commercial use; redistribution or commercial use requires prior permission. | Excluded unless a separate written licence is obtained |
| OpenStreetMap | Potential roads, rail, ports, routing, infrastructure | ODbL; attribution plus share-alike obligations for publicly used adapted databases. | Separate legal review required; do not ingest or bundle yet |
| WorldPop | Population grids/derived population estimates | CC BY 4.0 for the relevant datasets; commercial adaptation allowed with attribution and change notices. Verify each product's own landing page. | Conditionally eligible by dataset |
| GHSL | Built-up/population grids and urbanisation measures | GHSL states CC BY 4.0; cite the required peer-reviewed release and product publication. | Conditionally eligible by product/release |
| World Bank WDI / Data Catalog | Economic and development statistics | World Bank default for its own open datasets is CC BY 4.0, but each dataset can carry another licence. | Conditionally eligible per dataset |
| IMF WEO | Macro estimates and historical series | IMF copyright/data rules distinguish ordinary content from data; systematic reuse, substantial redistribution, derivative work, and some commercial reuse need permission or compliance with data-specific terms. | Do not package WEO-derived data without a dataset-specific permission review |
| UN Comtrade | Trade flows | Access is not an unrestricted redistribution licence; the Comtrade policy says permission from UNSD may be needed for sharing, with paid distribution licensing possible. | Internal research only until redistribution terms are confirmed |
| SIPRI Military Expenditure | Defence expenditure | SIPRI explicitly requires authorization for commercial use. | Excluded until a commercial licence is obtained |

## 2. geoBoundaries gb70: identity and product distinctions

The official geoBoundaries API documentation lists **gb70 (7.0), release date 1 December 2024**, as a numbered archived release. Numbered releases are the correct basis for reproducible builds; the `current` endpoint is not stable enough for a frozen game-content pipeline.

Do not treat “geoBoundaries” as one homogeneous file:
- **gbOpen** consists of country-level source boundaries and their administrative levels. Its stated purpose is to represent boundaries as countries represent themselves. This means disputed claims and overlapping country views can be present; this is not itself a globally partitioned legal-ownership dataset.
- **CGAZ** is a simplified, gap-filled global composite at ADM0/1/2. Current geoBoundaries documentation says disputed areas in CGAZ follow U.S. Department of State definitions. That rule is a cartographic source policy, not a universal recognition decision or the game's sovereignty policy.
- **Simplified gbOpen** is a geometry-reduction product, not an independent authority for the underlying boundary or licence.

### Required archive identity record

Before ingest, archive:
- exact product name (`gbOpen` or `CGAZ`), release ID (`gb70`), country/entity selector, ADM level, file format, download URL, file size, and cryptographic checksum;
- archive/index snapshot, release date, retrieval date, metadata JSON, `boundaryID`, `boundaryName`, `boundaryISO`, `boundaryType`, `boundaryYearRepresented`, `boundarySource`, and the complete licence fields;
- `licenseSource`, source organisation, source dataset version, and any separate source terms;
- original geometry hash, normalized geometry hash, transformation code/version, simplification/splitting recipe, and parent-child lineage.

The archive release date is not the same as the date represented by every polygon. Preserve each layer's own `boundaryYearRepresented`; reject or flag a source whose represented period cannot support the 2025 baseline policy.

## 3. Licensing requirements and attribution

### geoBoundaries

Official [geoBoundaries API and release documentation](https://www.geoboundaries.org/api) describes gbOpen sources as using licences such as CC BY 4.0 or ODbL and instructs users to follow the licence and attribution listed for the individual boundary. The API exposes `boundaryLicense`, `licenseDetail`, and `licenseSource`. The [geoBoundaries repository licence file](https://github.com/wmgeolab/geoBoundaries/blob/main/LICENSE) governs the repository's own materials; it does not replace the original licence of an individual boundary file.

**Required policy:** no file enters a commercial content package unless its exact boundary metadata and upstream licence are archived and reviewed. If a boundary is under ODbL or another share-alike licence, legal review must decide whether the distributed geometry database is a derivative database, whether a separate database architecture is sufficient, and what machine-readable database and licence notices must accompany distribution. If the answer is unclear, exclude the file.

Minimum attribution record:
- geoBoundaries citation (Runfola et al., 2020) and release identifier;
- original contributing source, source record, licence name and URL;
- any required data provider credit line;
- statement of geometry changes, reprojection, repairs, simplification, clipping, subdivision, or other transformations;
- link to the exact licence text. Attribution must be visible in the in-game credits and in a redistributable `THIRD_PARTY_NOTICES` / data attribution package, as required by the source terms.

### Specific licence references

- [geoBoundaries API / archived release metadata](https://www.geoboundaries.org/api) and [geoBoundaries repository licence file](https://github.com/wmgeolab/geoBoundaries/blob/main/LICENSE): inspect the exact archived boundary's `boundaryLicense`, `licenseDetail` and `licenseSource`; the per-file source licence governs the geometry.
- [Creative Commons Attribution 4.0 deed](https://creativecommons.org/licenses/by/4.0/) and [legal code](https://creativecommons.org/licenses/by/4.0/legalcode): commercial copying, adaptation, and redistribution are permitted with attribution, licence link, change indication, and no implied endorsement.
- [Open Data Commons ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): commercial use is possible, but publicly used derivative databases have share-alike obligations; public use can require making a machine-readable database available under the applicable terms.
- [OpenStreetMap copyright and licence summary](https://www.openstreetmap.org/copyright): OSM data is ODbL; attribution and share-alike apply.
- [Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/): Natural Earth data is public domain, including commercial use and modification.
- [GADM licence](https://www.gadm.org/license.html): academic/non-commercial use only; redistribution or commercial use requires prior permission.
- [WorldPop FAQ](https://www.worldpop.org/faq/): WorldPop states CC BY 4.0, including commercial use, with attribution.
- [GHSL use conditions](https://human-settlement.emergency.copernicus.eu/GHSLhowToCite.php): CC BY 4.0 and product/release-specific citation requirements.
- [World Bank Data Catalog public licences](https://datacatalog.worldbank.org/public-licenses): CC BY 4.0 is the default for World Bank-produced open datasets; exceptions are explicitly labelled.
- [IMF Copyright and Usage](https://www.imf.org/en/About/copyright-and-terms): data and content have distinct conditions; permission can be required for systematic reuse or commercial distribution.
- [UN Comtrade data-use policy](https://uncomtrade.org/docs/policy-on-comtrade-data-use/) and [licence agreement](https://comtrade.un.org/en/license-agreement): free access does not itself establish a right to redistribute extracts.
- [SIPRI terms and conditions](https://www.sipri.org/about/terms-and-conditions): commercial use of SIPRI material/data requires authorization.

## 4. Commercial-use disposition by source

- **Approved cartographic fallback:** Natural Earth for low-detail country outlines and overview mapping. It is not sufficiently detailed to act as the province simulation layer.
- **Conditionally usable:** WorldPop, GHSL, and World Bank datasets only when the exact release, product licence, citations, and transformation are recorded.
- **Permission gate:** IMF, UN Comtrade, and SIPRI data cannot be placed in a distributable commercial content package until the applicable terms and any required written permission are documented.
- **Do not use:** GADM without a separate written permission/licence that explicitly covers commercial use and redistribution.
- **ODbL isolation gate:** OSM must not be merged into a proprietary derived spatial database until counsel confirms the treatment of derivative databases and the distribution plan.
- **geoBoundaries gate:** exact gb70 input files and all input licences must be inventoried before any commercial approval. “Open” does not mean “one universal licence.”

This is a documentary rights screen, not a legal opinion. Ambiguity is a blocker, not implicit permission.

## 5. Coverage gate for the proposed 196 actors

No verified coverage count is claimed in this audit. The 196 political entities are a curated actor manifest; geoBoundaries coverage must be measured against that manifest after the political roster is approved.

For every entity and territorial unit:
- query exact gb70 metadata for ADM0, ADM1, and ADM2 where present;
- record no-data/404, missing ADM2, non-standard ISO code, composite-only coverage, disputed polygon, and source-year mismatch explicitly;
- do not create an actor or a sovereign entity from an extra polygon;
- maintain special handling for Kosovo, Taiwan, Palestine, Vatican City, Western Sahara, dependencies, and overseas territories;
- compare the geometry against at least one independent official or high-quality source where licensing permits;
- use Natural Earth only for overview/fallback, never to fill an ADM2 gap while silently pretending the line is authoritative.

A country with no usable, commercially redistributable ADM2 layer can be represented through another approved source or a documented lower-resolution fallback, but the fallback must be visible in the provenance record and does not inherit geoBoundaries' licence.

## 6. Geometry, coverage, and topology validation plan

No gb70 geometry validation has been run because the exact archived data have not been downloaded in this audit. The following must run against every source layer and the merged world graph:

1. Decode/CRS: parse all files, verify declared CRS, transform reproducibly to canonical WGS84, normalize longitude to [-180, 180), retain original geometry and transformation log.
2. Validity: detect empty geometry, invalid rings, self-intersections, duplicate IDs, duplicate geometries, collapsed rings, holes outside shell, invalid multipolygons, and zero/negative area.
3. Coverage: compare feature counts and areas by source and level; detect gaps, overlaps, slivers, detached islands, enclaves/exclaves, and geometry outside expected country extent.
4. Hierarchy: verify ADM2→ADM1→ADM0 parent links; no orphan parent IDs; validate parent containment/intersection and record deliberate exceptions.
5. Topology: construct shared-boundary adjacency using robust geometric predicates/tolerances; distinguish point-touching from passable adjacency; prevent false land links across water, dateline, or narrow straits.
6. Disputes: preserve overlapping claims as separate claim geometry/relationships; never resolve ownership by feature order or the first polygon returned.
7. Reproducibility: identical source checksum + transformation version + split recipe must yield identical stable IDs, canonical geometry hashes, topology, and count.
8. Manual QA: sample every continent, microstates, islands, high latitudes, polar rings, antimeridian, enclaves, and disputed areas. Generate visual diffs and exception maps.

Any invalid feature that affects political ownership, movement adjacency, province selection, or population allocation blocks the source release until resolved or explicitly excluded.

## 7. Proposed source selection

1. Primary candidate: per-country **gb70 gbOpen ADM2**, with ADM0/ADM1 parents and source-level licence validation.
2. Comparison/diagnostic candidate: **gb70 CGAZ** to understand gaps and global continuity. Its disputed-area policy must not become the game's sovereignty policy.
3. Cartographic fallback: Natural Earth public-domain layers at low LOD.
4. Selective subdivisions: build only from a separately approved, licensed source geometry and a deterministic split recipe.
5. OSM transport: deferred until its ODbL implications are resolved.

## 8. Release blockers and approval checklist

- [ ] Download exact gb70 archive(s) and store checksums.
- [ ] Verify file-by-file licence, source URL, commercial use, adaptation, redistribution, attribution, and share-alike requirements for every included entity/level.
- [ ] Obtain written permission for restricted sources or exclude them.
- [ ] Confirm geographic coverage against the approved 196 roster.
- [ ] Validate year represented, geometry, hierarchy, topology, overlaps/gaps, islands, and disputed areas.
- [ ] Publish provenance manifest and attribution package.
- [ ] Complete legal review of ODbL/CC BY-SA/share-alike and commercial distribution.
- [ ] Obtain owner approval of the final source and political-boundary policy.

**Current decision:** gb70 remains the preferred candidate for the ADM2 starting layer, but is **not approved for commercial ingestion or redistribution**. GADM is excluded absent permission; OSM is separately gated.
