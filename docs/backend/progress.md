# Backend · progreso

Se actualiza al cierre de cada sesión de backend (ver `api/CLAUDE.md`).

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Etapa | Qué es | Estado | Fecha | Notas |
| --- | --- | --- | --- | --- |
| 0 | Bootstrap del workspace | hecha | 2026-11-12 | `api/` con pnpm, Node 22 y TS estricto; `api/CLAUDE.md`; hook SessionStart + `scripts/api-setup.sh`; `inventory.md`; ADR 0001. Sin código de producto. |
| 1 | Investigación de fuentes de datos | hecha | 2026-11-12 | `docs/backend/research/`: fuentes por módulo, cobertura de cada campo de `data.js`, primitivas onchain de pump.fun, clientes TS, panorama, respuestas a las 9 preguntas del PRD, costo del caso 0142 (~0,30 USD contra 20 USD de fee) y preguntas abiertas. Sin código. Bloqueante principal: términos de X para el módulo 06. |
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
- Antes de construir el módulo 06: pedirle a X aprobación escrita (Developer Agreement VII.B, "investigating or
  tracking X users"). Ver `docs/backend/research/open-questions.md` #1.
- Antes de mostrar puntajes o datos de terceros: permiso escrito de cada proveedor (`open-questions.md` #3) y de
  Helius para sus etiquetas.
- Thiago tiene que tildar o corregir las respuestas de `docs/backend/research/prd-answers.md`; las que se acepten
  van a ADR.
- Pruebas pagas pendientes (pocos centavos): Helius Parsed Events sobre un create de pump.fun, cobertura de
  `funded-by` en wallets viejas, y si la búsqueda de X matchea un mint base58.
