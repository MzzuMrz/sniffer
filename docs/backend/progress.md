# Backend · progreso

Se actualiza al cierre de cada sesión de backend (ver `api/CLAUDE.md`).

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Etapa | Qué es | Estado | Fecha | Notas |
| --- | --- | --- | --- | --- |
| 0 | Bootstrap del workspace | hecha | 2026-11-12 | `api/` con pnpm, Node 22 y TS estricto; `api/CLAUDE.md`; hook SessionStart + `scripts/api-setup.sh`; `inventory.md`; ADR 0001. Sin código de producto. |
| 1 | Contrato en TypeScript | hecha | 2026-11-12 | Schemas Zod en `api/src/contract/` (sobre, errores, estados, nueve módulos, link, evidencia, notas, snapshots, share, watches, alertas, config y seed). Test de contrato: el 100 % de `data.js` y de las respuestas de `mock-api.js` valida, sin tocar `web/`. |
| 2 | Dominio y decisiones | hecha | 2026-11-12 | `domain-model.md`, `contract-changes.md` (sin aprobar), `cases.md` (casos B y C, verificados por test), ADR 0002 a 0014 (propuestos), `backlog.md`. |
| 3 | Dominio y persistencia | pendiente | | Postgres + Drizzle, entidades e invariantes de las reglas de evidencia. Historias 3-01 a 3-10. La API demo ya usa Postgres y Drizzle, pero guarda payloads en la forma del contrato, no el dominio. |
| 4 | API HTTP y presenters | en curso | 2026-11-12 | Hecho con datos demo: las 15 rutas del mock en NestJS, sobre y mensajes idénticos, validación de salida (4-01, 4-05, 4-07 cubiertas por tests de paridad y de guarda). Falta servir desde el dominio con presenters (4-02, 4-03). |
| 5 | Jobs y stream | en curso | 2026-11-12 | Hecho: cola por módulo, SSE con replay y `done`, `partial` y `failed` con gaps persistidos (5-01 a 5-04). Falta el summary como padre del flujo (5-05) y el limitador por proveedor (5-06). |
| 6 | Fuentes onchain: overview y security | pendiente | | Decodificación de pump.fun, Helius, chequeos, costo por caso. Historias 6-01 a 6-06. |
| 7 | Holders, vínculos y grupos | pendiente | | Distribución, motor de links, grupos, layout. Historias 7-01 a 7-06. |
| 8 | Deployer, funding, social y summary | pendiente | | Historias 8-01 a 8-06. |
| 9 | Watches, alertas, notas, snapshots, share y auth | en curso | 2026-11-12 | Notas, snapshots, watches y alertas en Postgres por sesión anónima (cookie), share sin notas. Falta auth (9-01), reglas por `rule_id` (9-04), alertas reales (9-05), token de share (9-06) y rate limit (9-07). |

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

## Sesión 2026-11-12 · API demo (rama `api/demo-api`)

La API existe con la estructura real (jobs, base, stream, sesiones) y datos demo: cada módulo lee su
payload del caso 0142 de `web/js/data.js`. Cambiar `web/js/mock-api.js` por `api/clients/http-api.js` no
cambia nada en pantalla: lo prueba un test en Chromium que compara el HTML de los nueve módulos.

Hecho:

- `api/`: NestJS sobre Fastify, BullMQ, Postgres con Drizzle (4 migraciones), Redis, oxlint;
  `docker-compose.yml` para local; `pnpm verify` = typecheck + lint + test + build; GitHub Actions corre
  `verify` en cada push que toque `api/` y un job `e2e` después.
- Rutas: las 15 del mock, con el mismo sobre, códigos y mensajes. Cada respuesta se valida contra
  `src/contract/` antes de salir; si no valida, 500 `internal` y un log que nombra el campo.
- Armado: `POST /cases` encola nueve jobs y responde enseguida; cada uno pasa su módulo por `building`
  y `ready`, `partial` o `failed` con las latencias de `BUILD_MS`. `GET /cases/{id}/events` (SSE) reenvía
  cada cambio y cierra con `done`; `GET /cases/{id}` sirve para polling.
- `x-demo-fault` fuerza `failed`, `partial` o `timeout` por módulo; los demás terminan igual.
- Sesión anónima por cookie, sembrada desde `SEED`; las notas de una sesión no aparecen en otra; los
  snapshots no se pueden modificar (trigger).
- `api/clients/http-api.js`: mismo `api` global y mismas firmas, SSE con polling de respaldo, errores de
  red como `{ ok: false, error: { code: "network" } }`.
- Tests: paridad de los 16 métodos con el mock (orden de claves incluido), reinicio con persistencia,
  fallas forzadas, share sin notas, guarda de contrato, stream, cliente en `vm`, y e2e en Chromium con el
  recorrido principal (`pnpm test:e2e`).
- `docs/backend/for-thiago.md`; ADR 0002, 0003, 0004 y 0006 aceptados con notas de implementación;
  ADR 0015 (oxlint); C16 y C17 propuestos en `contract-changes.md`.

Corridas de `pnpm verify` hasta el verde: **6, de las que fallaron 3**.

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | falló | lint: 7 errores (variables sin usar en `http-api.js`, dos optional chaining inseguros en un test, un `toThrow` sin mensaje) |
| 2 | verde | |
| 3 | falló | 2 tests. El de la guarda modificaba el payload con operadores de `jsonb` y la columna había pasado a `json`. El del stream suponía que el cliente conecta antes del primer cambio; con los archivos en paralelo conectó tarde y perdió eventos. Era una carrera real: el stream ahora reenvía todos los cambios desde `build_events` |
| 4 | falló | lint: otro optional chaining inseguro, en el test nuevo del stream |
| 5 | verde | |
| 6 | verde | después de sumar `pnpm web:demo` |

Fuera de `verify`, el test en navegador encontró el error más importante de la sesión: `jsonb` reordenaba
las claves de los payloads, y el front dibuja `holders.nodes` y lista los valores de un snapshot en el
orden de las claves. Los tests de paridad comparaban con `toEqual`, que ignora el orden; ahora también
comparan el JSON serializado.

Abierto:

- `getShare` con un caso inexistente responde 500 `internal` hasta que se apruebe C16 (el contrato no
  le permite `not_found`).
- `contract-changes.md` sigue sin aprobar; C16 y C17 se sumaron.
- La app de `web/` en React (sin commitear en el checkout principal) no se probó: el e2e usa el
  `web/dist` commiteado. Si el plugin de Vite carga `mock-api.js`, el reemplazo es el mismo archivo.
- CI: el primer push corrió `verify` en verde en GitHub Actions; el job `e2e` corre desde el push final.
- `research/shapes/` sigue sin mergear en esta rama.

