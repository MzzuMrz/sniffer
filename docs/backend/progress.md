# Backend · progreso

Se actualiza al cierre de cada sesión de backend (ver `api/CLAUDE.md`).

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Etapa | Qué es | Estado | Fecha | Notas |
| --- | --- | --- | --- | --- |
| 0 | Bootstrap del workspace | hecha | 2026-11-12 | `api/` con pnpm, Node 22 y TS estricto; `api/CLAUDE.md`; hook SessionStart + `scripts/api-setup.sh`; `inventory.md`; ADR 0001. Sin código de producto. |
| 1 | Contrato en TypeScript | hecha | 2026-11-12 | Schemas Zod en `api/src/contract/` (sobre, errores, estados, nueve módulos, link, evidencia, notas, snapshots, share, watches, alertas, config y seed). Test de contrato: el 100 % de `data.js` y de las respuestas de `mock-api.js` valida, sin tocar `web/`. |
| 2 | Dominio y decisiones | hecha | 2026-11-12 | `domain-model.md`, `contract-changes.md` (sin aprobar), `cases.md` (casos B y C, verificados por test), ADR 0002 a 0014 (propuestos), `backlog.md`. |
| 3 | Dominio y persistencia | pendiente | | Postgres + Drizzle, entidades e invariantes de las reglas de evidencia. Historias 3-01 a 3-10. |
| 4 | API HTTP y presenters | pendiente | | NestJS sirviendo las rutas del mock desde GRAIN sembrado, idéntico al fixture. Historias 4-01 a 4-07. |
| 5 | Jobs y stream | pendiente | | BullMQ por módulo, SSE, `partial` y `failed`. Historias 5-01 a 5-06. |
| 6 | Fuentes onchain: overview y security | pendiente | | Decodificación de pump.fun, Helius, chequeos, costo por caso. Historias 6-01 a 6-06. |
| 7 | Holders, vínculos y grupos | pendiente | | Distribución, motor de links, grupos, layout. Historias 7-01 a 7-06. |
| 8 | Deployer, funding, social y summary | pendiente | | Historias 8-01 a 8-06. |
| 9 | Watches, alertas, notas, snapshots, share y auth | pendiente | | Historias 9-01 a 9-07. |

## Sesión 2026-11-12 · etapas 1 y 2

Hecho:

- `api/`: Zod 4 y Vitest 5; scripts `test` y `verify` (`typecheck` + `test`).
- `api/src/contract/`: un schema por forma; las compartidas (`kv`, `finding`, `gap`, `evidence`)
  son reutilizables; objetos estrictos; tipos con `z.infer`. `routes.ts` da, por método del mock, la
  forma de `meta.route`, el payload y los códigos de error posibles.
- `api/src/testing/web-contract.ts` evalúa `data.js` y `mock-api.js` en un contexto `vm` (solo
  lectura, con los timers acelerados).
- `fixture.contract.test.ts`: FIXTURE (nueve módulos), EVIDENCE, SEED, MODULES, LEVELS, WATCH_RULES y
  A; que toda referencia `ev` exista; que los schemas rechacen campos de más, de menos y valores fuera
  del enum.
- `mock-api.contract.test.ts`: los 16 métodos de `api`, cada código de error devuelto por el mock al
  menos una vez, y los 19 eventos de `onStatus` de un armado. Falla si el mock suma un método sin test.
- `backend-docs.test.ts`: reproduce las transacciones de los casos B y C (saldos, holdings, top 10,
  corte, reglas de evidencia, expectativas) y exige que cada regla tenga su test en `backlog.md`.
  Durante la sesión encontró un error real en el top 10 del caso C (23,5 % declarado, 23,6 % real).
- Ninguna validación necesitó tocar `web/`: todo lo que falló durante la sesión fue del schema o de
  los casos.

Abierto:

- `contract-changes.md` espera la aprobación de Thiago. Hasta entonces el contrato no cambia.
- ADR 0002 a 0014 están en `propuesta`: falta que se acepten. Al aceptar el 0002, actualizar la línea
  "nada de NestJS por ahora" de `api/CLAUDE.md`.
- `docs/backend/research/prd-answers.md` no existía; las respuestas a las nueve preguntas del PRD se
  derivaron de `research/shapes/` en los ADR 0004 a 0012. Quedan sin responder el costo por caso
  (ADR 0005, se mide en la etapa 6) y el hosting de Postgres (ADR 0004).
- `research/shapes/` no está en esta rama: vive sin commitear en el worktree de `api/research`. Los
  documentos lo citan como `docs/backend/research/shapes/`; hay que mergearlo para que esas rutas
  existan.
- `pnpm verify` todavía no corre lint (no hay linter configurado).
- Bloqueo de salida del mock, fuera del contrato: `web/src/views/Holders.jsx:55` lee `EVIDENCE` del
  fixture en vez de la API (ver `contract-changes.md`).
