# Threadline

- `web/`: front (React 19 + Vite, `web/src/`; `pnpm test` y `pnpm build`, este último escribe `web/dist/`, que está versionado) y el contrato de la API (`web/js/mock-api.js`, `web/js/data.js`, scripts clásicos que Vite convierte en módulos).
- `src/`, `films/`: motor de video ASCII y los films (Python + ffmpeg). `out/`: lo exportado.
- `cards/`, `assets/`: social cards, tipografía y logo.
- `docs/`: PRD, docs técnicos y tokenomics. `docs/backend/`: progreso, decisiones e inventario del backend.
- `api/`: backend en TypeScript. `scripts/`: scripts de setup.

El trabajo de backend se rige por `api/CLAUDE.md`: leelo antes de tocar `api/` o `docs/backend/`.
