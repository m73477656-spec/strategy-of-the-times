# Epochs of Nations

Browser-based grand strategy prototype for **Epochs of Nations**. The first implementation milestone is an interactive Earth globe with a realistic global texture and a semi-transparent political country layer.

## Current milestone: Globe + country selection

Implemented:
- Three.js WebGL globe with OrbitControls.
- NASA Blue Marble topography/bathymetry image as the Earth surface texture.
- Semi-transparent country polygons and borders from Natural Earth Admin 0.
- Country selection by clicking the globe, with selected-country highlighting and an information panel.
- Zoom controls, reset view, responsive layout and resize handling.
- Relative asset paths for GitHub Pages project hosting.

Not implemented yet:
- Province geometry, state/region hierarchy or adjacency graph.
- Flat 2D strategy map projection.
- Time simulation, economy, diplomacy, units or combat.
- Offline map assets and local copies of the external geographic dataset.

## Requirements

- Node.js 20.19+ or 22.12+.
- npm.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Validate and build

```bash
npm run check
npm run build
npm run preview
```

The production build is written to `dist/`. Vite is configured with `base: './'` so generated asset URLs work under a GitHub Pages repository path.

## Data sources and attribution

- **Country boundaries:** [Natural Earth — Admin 0 Countries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/), served in GeoJSON form from the [Natural Earth Vector repository](https://github.com/nvkelso/natural-earth-vector). Natural Earth data is public domain. The 1:110m layer is suitable for the initial global overview, not detailed provincial borders. Natural Earth describes its default country boundaries as de facto; disputed and dependent territories require an explicit project policy before gameplay rules rely on them.
- **Earth texture:** [NASA Blue Marble: Next Generation — Topography and Bathymetry](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/). The prototype currently loads a 5400×2700 global JPEG from NASA Earth Observatory at runtime. NASA imagery is generally made available for reuse subject to NASA media usage guidance; verify the specific image credit and any third-party attribution before redistributing a bundled copy.
- **Rendering library:** [Three.js](https://threejs.org/) 0.187.0, MIT.
- **Build tool:** [Vite](https://vite.dev/) 8.4.4, MIT.

The external Natural Earth and NASA assets are fetched by the browser. A later production milestone should pin dataset revisions, validate checksums, process the country layer into project-owned assets, and host the data locally to avoid third-party availability and CORS dependencies.

## Next map milestones

1. Replace the 1:110m overview data with a multi-scale country dataset pipeline (110m / 50m / 10m) and stable internal IDs.
2. Add a flat strategic projection while retaining the same geographic feature IDs.
3. Introduce the hierarchy Country → Region/State → Province.
4. Validate province polygons, repair topology, and generate a land-border adjacency graph.
5. Add route costs and movement constraints for sea crossings, straits, rivers, mountains and infrastructure.

## Current limitations

- The globe uses a global overview dataset. Tiny islands and detailed borders are generalized.
- The polygon overlay is triangulated on the sphere from GeoJSON rings. This is a prototype path; complex polar and antimeridian geometries need a dedicated preprocessing pipeline and automated geometry validation before the province stage.
- Country population and area are reference attributes from Natural Earth and should not be treated as authoritative game simulation values.
- The NASA texture requires a browser connection and successful cross-origin image loading. If it cannot load, the globe falls back to a plain ocean-blue material.
