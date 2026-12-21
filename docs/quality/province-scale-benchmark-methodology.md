# Province-scale benchmark methodology

**Status:** methodology and workload projections only. No application code exists in this project branch, so no runtime benchmark has been executed and no measured performance claim is made.  
**Scenarios:** 20,000 / 50,000 / 75,000 / 100,000 gameplay provinces.  
**Decision rule:** final province count is selected only after real geodata import, geometry/topology validation, and benchmark results.

## 1. Reference hardware and environment

### Primary desktop reference

Freeze and publish the exact physical test machine before reporting a pass/fail result. Proposed reference profile:

- CPU: AMD Ryzen 5 7600, 6 cores / 12 threads, stock sustained power limits.
- RAM: 32 GB DDR5, dual-channel.
- GPU: NVIDIA GeForce RTX 4060 8 GB; record driver version.
- Storage: 1 TB NVMe SSD, local content package (no network fetch during runtime measurements).
- Display: 1920×1080 at 60 Hz.
- OS: Windows 11 x64, fully patched; record exact build.
- Browser: current stable Chromium-based browser with WebGL2; record full version and graphics backend.
- Power profile: performance mode, AC power, no simultaneous workloads.

This is a nominated reference profile, not hardware already tested. Also run a secondary low-end profile (integrated GPU, 16 GB RAM) before a public minimum-spec claim. Record exact device/OS/browser/driver rather than substituting a similar class.

## 2. Workload variants

Create four deterministic province datasets from the same world and source lineage. Use the same country roster, simulation ruleset, geometry simplification policy, test formations, event scripts, and map camera path. Change only the approved subdivision recipe required to reach each target count.

| Target provinces | Count ratio vs 20k | Count-linear work index* | Expected engineering posture |
|---:|---:|---:|---|
| 20,000 | 1.00× | 1.00× | Baseline; test whether the minimum useful territorial detail is sufficient |
| 50,000 | 2.50× | 2.50× | Main candidate tier; requires packed data, precomputed adjacency, and batched geometry |
| 75,000 | 3.75× | 3.75× | Upper planning tier; requires strict LOD, incremental updates, worker-based preparation, and sparse queries |
| 100,000 | 5.00× | 5.00× | Stress tier; expect strong pressure on geometry, indexing, pathfinding, memory, and long-run simulation |

*The count-linear work index is a mathematical normalization of target province count only. It is **not** a measured prediction of RAM, milliseconds, GPU load, file size, or frame rate. Geometry complexity depends on total vertices/triangles and topology, not simply the number of polygons. A subdivision that partitions existing geometry may reuse most exterior vertices but adds internal borders and data overhead.

## 3. Complexity model

Measure and report each independent driver; never infer all resource costs from province count alone.

- **Geometry:** total vertices, rings, holes, multipolygon parts, triangles after triangulation, shared-boundary duplication, simplified LOD vertex totals, compressed and decoded byte size.
- **Topology:** province count (V), land/sea/air graph edges (E), degree distribution, connected components, islands/enclaves, and spatial-index node count.
- **Static province content:** bytes per province for identity, source lineage, terrain, climate, population/economic baseline, resource deposits, infrastructure, and localization.
- **Mutable simulation state:** bytes per province for ownership, controller, resistance, local stocks, damage, production, prices, and dirty/version markers.
- **Render state:** GPU vertex/index buffers, per-LOD meshes, material/texture state, overlay buffers, picking-ID buffers, draw calls, and memory duplicated between main thread and worker.
- **Simulation:** full-scan and dirty-set daily tick costs, economy/production cadence, supply graph updates, route/path queries, combat theatre updates, AI planning for 196 countries, state snapshot and serialization cost.

Approximate memory with a transparent accounting model:

[
M_{total}=M_{geometry}+M_{topology}+M_{static}+M_{mutable}+M_{spatial index}+M_{render}+M_{worker copies}+M_{caches}
]

Record both logical serialized bytes and actual resident/browser/GPU memory. Do not assume typed-array byte lengths equal total process memory.

## 4. Benchmark matrix

For each of 20k, 50k, 75k, and 100k:

| Workload | Required measurements | Purpose |
|---|---|---|
| Cold content startup | compressed bytes, download/read time, decode, parse, normalize, validation, spatial-index build, time to interactive map | Build/loading cost |
| Warm startup | IndexedDB/cache read, worker initialization, map-ready time | Repeat-session experience |
| Geometry preparation | p50/p95 wall time and peak memory per pipeline stage | Find import/build bottlenecks |
| Globe rendering | FPS p50/p95 and 1% low; frame CPU/GPU time; draw calls; visible triangles at global/continental/regional zoom | Globe display scaling |
| Flat-map rendering | same measurements at world/continental/province zoom | Flat map scaling |
| Province picking | hit/miss correctness, p50/p95 click-to-selection latency, spatial-index query count | User interaction cost |
| Neighbor lookup | p50/p95 for cached adjacency, degree distribution, correctness against topology reference | Movement/pathfinding primitive |
| Ownership/control update | incremental update cost; verify no geometry rebuild on political state change | Territory layer cost |
| Simulation tick | p50/p95/p99 for total tick and per-system CPU; active vs inactive province sets | Main simulation cost |
| AI | strategic/operational/tactical CPU by tier for all 196 actors; candidate counts; cache hit rate; budget overruns | All-country decision cost |
| Pathfinding/supply | path latency, expanded nodes, invalidation/recompute cost, cache hit rate | Graph bottlenecks |
| Save/load | snapshot bytes, serialize/deserialize time, worker transfer, state-hash match | Persistence cost |
| Soak | heap/RSS/GPU memory at start and 30 min; 10 reloads; leaked buffers/listeners; replay invariant failures | Stability |

## 5. Measurement protocol

1. Build an immutable benchmark fixture and publish its source checksums, target counts, vertex/triangle/edge totals, and split recipe.
2. Disable external network traffic after loading local assets. Record browser cache state explicitly.
3. Use a fixed 1920×1080 viewport, same renderer quality, same camera path, same overlays, and same visible unit/label density.
4. Warm up each case for 3 runs; then execute at least 10 measured runs per scenario. Report median, p95, min/max, and raw samples. Restart the browser between cold-start groups.
5. Use deterministic seeded campaigns for peace, economic stress, and multi-front war. Keep AI active for all 196 country actors; report per-tier CPU.
6. Repeat map tests with globe and flat map, country/owner/controller layers, province borders, and one dense operational theatre.
7. Capture main-thread and worker timings separately. Capture GPU time where browser tooling supports it; record renderer buffer counts and operating-system GPU memory where available.
8. Measure browser heap, process RSS, and GPU memory as separate measurements. Document API/tool limitations; do not present one as a substitute for another.
9. Record CPU/GPU/OS/browser/driver temperatures and clock state where possible; avoid thermal or power throttling.
10. Store raw benchmark JSON/CSV, trace files, scenario manifests, logs, build hash, and exact machine metadata alongside the report.

## 6. Algorithmic expectations and cost controls

- Province selection should use a spatial index or ID-buffer picking; no linear scan over all province polygons on every pointer event.
- Neighbor lookup should use a precomputed compact adjacency structure (for example CSR arrays). Query cost should scale with the selected province's degree, not the total number of provinces.
- Geometry must be immutable during normal play. Ownership, controller, claims, supply, and front overlays update in compact data buffers without rebuilding country/province meshes.
- Render by LOD and visible/active regions. Avoid one draw call per province; use batched geometry and compact per-feature attributes.
- Static geometry should be shared between views and workers where the platform allows transferable/shared buffers. Avoid duplicate full-geometry object graphs.
- Daily simulation should use declared cadences, dependency-version invalidation, dirty sets, and active-theatre updates. A full scan is permitted only where the subsystem's rule requires it and its cost is measured.
- Pathfinding must use cached graph structures and bounded/incremental recomputation. No 196-country all-map fresh path search every day without a justified policy and measured budget.
- AI may degrade optional search depth under budget pressure, but may not skip mandatory simulation, violate constraints, or invent information outside its Actor Knowledge view.

## 7. Expected relative pressure — projection, not measurement

| Cost area | 20k | 50k | 75k | 100k | What actually controls it |
|---|---|---|---|---|---|
| Per-province state arrays | 1.0× baseline | 2.5× | 3.75× | 5.0× | Province count × bytes/state |
| Geometry payload | Unknown until source import | Unknown | Unknown | Unknown | Total vertices, triangles, duplicated shared edges, holes, LODs |
| Spatial index | Low relative item count | Medium | High | Highest | Geometry bounds, index structure, overlap distribution |
| Adjacency storage | 1.0× baseline | Near-linear trend expected | Near-linear trend expected | Near-linear trend expected | Edge count and degree distribution, not just provinces |
| Picking | Must remain indexed | Must remain indexed | Must remain indexed | Must remain indexed | Index query and candidate geometry test |
| Simulation | Lower state iteration | Higher | Higher | Highest | Active province count, system cadence, edges, units, dirty-set ratio |
| 196-country AI | Country count fixed | Same actor count | Same actor count | Same actor count | Decision complexity, map/graph candidates, path queries, knowledge filtering |
| Save/snapshot | Baseline | Higher | Higher | Highest | Changed state, array layout, compression, event log |

No millisecond, megabyte, FPS, or loading-time estimates are asserted before measuring the actual geometry and application. The linear indexes above are workload-size ratios only. The 100k case is a stress test, not a target the project promises to support.

## 8. Decision criteria for province count

A candidate count may be selected only after:
- source and commercial redistribution rights pass;
- geometry coverage and topology are validated;
- map, picking, adjacency, simulation, AI, persistence, and soak tests pass on the reference profile;
- all four dataset sizes are compared using raw measurements;
- actual gameplay value of the additional splits is demonstrated (maneuver, urban/industrial/transport geography, strategic resources, and readable map states);
- no hard failure or unacceptable memory pressure is hidden by a mean-only metric.

Select the smallest count that preserves required gameplay distinctions and meets agreed quality budgets. The 50k–75k range remains a planning envelope only. It is not a locked target or a performance promise.

## 9. Current evidence status

- Repository code/engine: not implemented.
- Exact geoBoundaries gb70 archive: not downloaded in this audit.
- Geometry/vertex/edge counts for these four configurations: not measured.
- Startup, RAM, GPU, picking, adjacency, simulation, AI, and save timings: not measured.
- Hardware profile: proposed reference, not tested.
- Result: benchmark methodology prepared; the final province count remains open.
