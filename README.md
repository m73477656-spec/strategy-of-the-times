# Strategy of the Times

A deterministic, single-player grand-strategy simulation built around an auditable world model.

## Runtime

- React 19 + TypeScript strict + Vite
- Zustand for presentation state only
- Three.js + React Three Fiber for the map renderer
- Pure TypeScript simulation engine, isolated from UI dependencies
- Web Worker for simulation execution
- IndexedDB for local campaign persistence
- Vitest, React Testing Library, Playwright and ESLint

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

## Development

\`\`\`bash
npm ci
npm run dev
\`\`\`

## Validation

\`\`\`bash
npm run typecheck
npm run test:run
npm run lint
npm run build
npm run e2e
\`\`\`

## Data integrity

The application intentionally starts without a campaign or political map. Authoritative geography will only be included after the exact source release, per-file licence, checksum, coverage and geometry validation have passed. The application does not fetch changing boundary data at runtime and does not invent missing country, economic, demographic or military values.

The World Baseline epoch and actor-specific knowledge are separate models. Simulation truth is not exposed directly to the player or AI planning interfaces.

## Project documentation

- [Master project prompt](docs/MASTER_PROMPT_STRATEGY_OF_THE_TIMES.md)
- [Game design document](docs/game-design/GAME_DESIGN_DOCUMENT.md)
- [Architecture](docs/game-design/architecture.md)
- [Data provenance and licensing audit](docs/game-design/geodata-source-license-audit.md)
- [Testing strategy](docs/quality/test-strategy-and-roadmap.md)
