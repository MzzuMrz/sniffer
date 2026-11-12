# Backend · progreso

Se actualiza al cierre de cada sesión de backend (ver `api/CLAUDE.md`).

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Etapa | Qué es | Estado | Fecha | Notas |
| --- | --- | --- | --- | --- |
| 0 | Bootstrap del workspace | hecha | 2026-11-12 | `api/` con pnpm, Node 22 y TS estricto; `api/CLAUDE.md`; hook SessionStart + `scripts/api-setup.sh`; `inventory.md`; ADR 0001. Sin código de producto. |
| 1 | Por definir | pendiente | | |
| 2 | Por definir (entrada: `inventory.md`) | pendiente | | |
| 3 | Por definir | pendiente | | |
| 4 | Por definir | pendiente | | |
| 5 | Por definir | pendiente | | |
| 6 | Por definir | pendiente | | |
| 7 | Por definir | pendiente | | |
| 8 | Por definir | pendiente | | |
| 9 | Por definir | pendiente | | |

## Abierto

- `pnpm verify` todavía no existe en `api/`. Hoy solo hay `pnpm typecheck`, que falla hasta que exista
  `api/src/` (no hay archivos que compilar).
- El alcance de las etapas 1 a 9 no está escrito en el repo: completar la columna "Qué es".
- `docs/backend/contract-changes.md` se crea con la primera propuesta de cambio aditivo.
