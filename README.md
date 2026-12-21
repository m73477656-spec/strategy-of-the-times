# Strategy of the Times

Browser-based, single-player grand-strategy prototype. This branch turns the existing simulation and world-data foundations into the first playable campaign.

## Playable in this build

- 196 candidate playable actors from the 2025 campaign roster.
- Germany is the default player country; other countries can be selected from search or the political map.
- Political world map and interactive 3D globe.
- Monthly time progression, pause and 1× / 2× / 4× simulation speed.
- Deterministic monthly economy, fiscal policy, stability and basic country AI responses.
- Player actions: adjust tax rate, invest in infrastructure, fund research, improve bilateral relations, sign trade agreements, fund military readiness and launch a social programme.
- Country inspector, global overview and world-event feed.
- Multiple local saves in IndexedDB with schema version 1.

## Important prototype constraints

The 196-country roster is a **candidate roster** and currently has `approvalStatus: proposed`. It must not be interpreted as owner-approved production data.

The initial values for population, output, budget, stability, industry, research and military readiness are **synthetic game indices** generated deterministically from the campaign seed. They are not real-world GDP, population, budget or order-of-battle figures.

Map geometry is the bundled Natural Earth Admin 0 Countries 1:50m GeoJSON dataset. It contains 242 generalized country/area features, is marked Public Domain in `public/data/sources.json`, and is used for strategic overview only. It is not province-level geometry and does not establish legal sovereignty, disputed ownership or control.

This build is a playable systems slice, not the complete grand strategy described in the master prompt. Fronts, logistics networks, combat resolution, research trees, detailed production chains, intelligence, constitutional politics, full logistics, combat and AI subsystems, deeper integration with the shared deterministic engine kernel, and save migrations beyond v1 remain future implementation work. Monthly world advancement in this prototype already runs in a Web Worker, with a main-thread fallback.

## Runtime

- React 19 + TypeScript strict + Vite
- Zustand retained for presentation state foundations
- Three.js + React Three Fiber for the globe
- Pure TypeScript campaign simulation modules
- Web Worker for monthly world advancement, with a main-thread fallback
- IndexedDB for local saves
- Vitest, React Testing Library, Playwright and ESLint

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

## Development

```bash
npm ci
npm run dev
```

## Validation

```bash
npm run typecheck
npm run test:run
npm run lint
npm run build
npm run e2e
```

## Data and design documents

- [Master development prompt](docs/MASTER_PROMPT_STRATEGY_OF_THE_TIMES.md)
- [Game design document](docs/game-design/GAME_DESIGN_DOCUMENT.md)
- [Architecture](docs/game-design/architecture.md)
- [Candidate roster and approval status](docs/game-design/country-roster-196.md)
- [World data provenance](public/data/sources.json)
- [World geometry](public/data/countries.geojson)
