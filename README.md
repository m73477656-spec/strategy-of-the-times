# Strategy of the Times

Browser-first grand strategy prototype. The current implementation is the first map milestone: an interactive Earth globe with a realistic Blue Marble surface and a translucent political country overlay.

## Run locally

The project is static and has no runtime npm dependencies or build step. Node.js is used only for optional data checks.

```bash
python -m http.server 8080
```

Open [http://localhost:8080](http://localhost:8080).

Do not open `index.html` through `file://`: ES modules and local GeoJSON require an HTTP server.

## Controls

- Drag with the left mouse button to rotate the globe.
- Use the mouse wheel or trackpad to zoom.
- Click a country to select it.
- Search for a country by name or ISO alpha-3 code.
- Use the layer toggles to show/hide terrain, country fills and borders.
- Use **Сбросить положение глобуса** to restore the initial view.

## Current map architecture

- **Renderer:** Three.js 0.187.0 (MIT), pinned through jsDelivr import maps.
- **Earth surface:** NASA Blue Marble 2048×1024 image.
- **Political overlay:** a transparent CanvasTexture on a slightly elevated sphere. The overlay is generated locally from the bundled GeoJSON; country fill and boundary visibility are independent.
- **Country data:** Natural Earth 1:50m Admin-0 Countries, reduced to stable internal IDs, ISO codes, names and map label coordinates.
- **Picking:** raycast to the Earth sphere, convert the hit point to longitude/latitude, then test the point against GeoJSON Polygon/MultiPolygon rings (including holes and date-line longitude unwrapping).
- **Hosting:** static hosting such as GitHub Pages; no backend, map provider session or API key is required.

## Data and visual limitations

- Natural Earth 1:50m is generalized for global-scale viewing. It is suitable for the first country-level globe, not for province creation or detailed borders.
- Some small islands and microstates are absent or visually simplified at this scale. Replace or supplement this layer with a more detailed, audited source before building provinces.
- Country colouring is illustrative and deterministic, not a statement of political recognition. The dataset uses Natural Earth's cartographic interpretation; contested boundaries need a project policy later.
- The texture is requested from NASA's public asset host when the page loads. An approximate local canvas fallback is shown if the remote texture is unavailable.
- The Three.js module is loaded from jsDelivr. For fully offline/self-hosted deployment, vendor the pinned npm package into the build later.

## Credits and sources

- **Country boundaries:** [Natural Earth 1:50m Admin 0 Countries](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/) — public domain. The local file and exact metadata are in `data/sources.json`.
- **Earth texture:** NASA GSFC Scientific Visualization Studio, [Blue Marble — A Seamless Image Mosaic of the Earth](https://science.nasa.gov/svs/blue-marble-a-seamless-image-mosaic-of-the-earth-wms/). The page documents the imagery source and credits.
- **3D renderer:** [Three.js](https://threejs.org/) — MIT License.

## Next map milestones

1. Replace global-scale boundaries with detailed, validated country geometries where needed.
2. Add a 2D strategic projection and seamless transition between globe and flat map.
3. Add a separate hierarchy for countries, regions/states and game provinces. Do not treat every administrative unit as a province without validation.
4. Precompute province adjacency, terrain barriers, sea straits and movement costs.
5. Add map data versioning and automated geometry/topology validation.

No province generation or combat/pathfinding logic is implemented in this milestone.
