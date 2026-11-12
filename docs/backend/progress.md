# Backend · progreso

Se actualiza al cierre de cada sesión de backend (ver `api/CLAUDE.md`).

Estados: `pendiente`, `en curso`, `hecha`, `bloqueada`.

| Etapa | Qué es | Estado | Fecha | Notas |
| --- | --- | --- | --- | --- |
| 0 | Bootstrap del workspace | hecha | 2026-11-12 | `api/` con pnpm, Node 22 y TS estricto; `api/CLAUDE.md`; hook SessionStart + `scripts/api-setup.sh`; `inventory.md`; ADR 0001. Sin código de producto. |
| 1 | Contrato en TypeScript | hecha | 2026-11-12 | Schemas Zod en `api/src/contract/` (sobre, errores, estados, nueve módulos, link, evidencia, notas, snapshots, share, watches, alertas, config y seed). Test de contrato: el 100 % de `data.js` y de las respuestas de `mock-api.js` valida, sin tocar `web/`. |
| 2 | Dominio y decisiones | hecha | 2026-11-12 | `domain-model.md`, `contract-changes.md` (sin aprobar), `cases.md` (casos B y C, verificados por test), ADR 0002 a 0014 (propuestos), `backlog.md`. |
| 3 | Dominio y persistencia | pendiente | | Postgres + Drizzle, entidades e invariantes de las reglas de evidencia. Historias 3-01 a 3-10. La API demo ya usa Postgres y Drizzle, pero guarda payloads en la forma del contrato, no el dominio. |
| 4 | API HTTP y presenters | en curso | 2026-11-12 | Las 15 rutas del mock en NestJS, sobre y mensajes idénticos, validación de salida (4-01, 4-05, 4-07). Desde la rama `api/engine`, GRAIN vive como hechos crudos y la API lo sirve por motor y presenters (4-02, 4-03, 4-04), con 14 diferencias cerradas con `data.js` (`engine.md`). Falta 4-06 (bodies con campos de más). |
| 5 | Jobs y stream | en curso | 2026-11-12 | Hecho: cola por módulo, SSE con replay y `done`, `partial` y `failed` con gaps persistidos (5-01 a 5-04). Falta el summary como padre del flujo (5-05) y el limitador por proveedor (5-06). |
| 6 | Fuentes onchain: overview y security | pendiente | | Decodificación de pump.fun, Helius, chequeos, costo por caso. Historias 6-01 a 6-06. |
| 7 | Holders, vínculos y grupos | en curso | 2026-11-12 | Motor de links y grupos sobre hechos de prueba (7-02, 7-03, 7-04, 7-06), con vista guardada por caso (ADR 0016). Falta leer la distribución real (7-01) y el layout para casos sin vista (7-05). |
| 8 | Deployer, funding, social y summary | en curso | 2026-11-12 | Reglas y presenters sobre hechos de prueba: lanzamientos previos y patrón (8-01), cortes del trace (8-02, 8-03 sin test de borde de profundidad), post inaccesible (8-04), fuente social caída (8-05), summary por nivel (8-06). Faltan las fuentes reales (Helius, archivos, X). |
| 9 | Watches, alertas, notas, snapshots, share y auth | en curso | 2026-11-12 | Notas, snapshots, watches y alertas en Postgres por sesión anónima (cookie), share sin notas. Falta auth (9-01), reglas por `rule_id` (9-04), alertas reales (9-05), token de share (9-06) y rate limit (9-07). |

## Sesión 2026-11-12 · investigación de fuentes (rama `api/research`, mergeada en `api/phase-1`)

`docs/backend/research/`: fuentes por módulo, cobertura de cada campo de `data.js`, primitivas onchain de
pump.fun, clientes TypeScript, panorama, respuestas a las nueve preguntas del PRD, costo estimado del caso
0142 y preguntas abiertas. Sin código. Lo que quedó abierto de esa sesión:

- Antes de construir el módulo 06: aprobación escrita de X (Developer Agreement VII.B). Ver
  `research/open-questions.md` #1.
- Antes de mostrar puntajes o datos de terceros: permiso escrito de cada proveedor y de Helius para sus
  etiquetas (`open-questions.md` #3).
- Thiago tiene que tildar o corregir `research/prd-answers.md`; lo que se acepte va a ADR.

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


## Sesión 2026-11-12 · motor de evidencia (rama `api/engine`)

El backend ya no copia los payloads del caso 0142: los deriva. GRAIN está escrito como hechos crudos
(transferencias, compras, migración, lecturas de cuentas, posts, capturas, lecturas de mercado), el
motor saca de ahí links, grupos, hallazgos, gaps, chequeos, trace e historia social, y los presenters
lo llevan a la forma del contrato. Todo en `docs/backend/engine.md`.

Hecho:

- `api/src/domain/`: hechos (`facts.ts`), análisis (`analysis.ts`) y vista del caso (`view.ts`) en Zod,
  crudos. GRAIN (`fixtures/grain.ts`, `grain-view.ts`) escrito desde EVIDENCE y FIXTURE; B y C
  (`fixtures/cases-bc.ts`) leídos de `cases.md`, con hechos y expectativas separados.
- `api/src/engine/`: 32 reglas, una por archivo con id estable; constructores que hacen cumplir las
  siete reglas de evidencia y la de oro; umbrales con valor, unidad, fuente y por qué en `config.ts`;
  `explain` por salida.
- `api/src/text/` y `api/src/format/`: plantillas con id, política de lenguaje (veredictos, consejo de
  compra o venta, dueño común fuera de una hipótesis) con `quote()` y `verbatim()` como únicas
  excepciones; un solo módulo de formatos.
- `api/src/presenters/`: uno por módulo más EVIDENCE, validados con el schema del módulo. Si dos fuentes
  no coinciden (holders y etiqueta del hot wallet de C), se muestran las dos con su fuente.
- Reconstrucción de GRAIN: ids, extremos, niveles y evidencia de los links, Cluster A con cuatro wallets
  y 18,4 %, hallazgos por nivel con su evidencia, gaps y los nueve payloads con orden de claves, iguales a
  `data.js` salvo una lista cerrada de 14 diferencias (`presenters/grain-differences.ts`), cada una atada
  a una regla o a un dato no derivable y documentada en `engine.md`. El test falla si aparece una
  diferencia fuera de la lista o si una entrada de la lista ya no hace falta.
- Casos B y C: concluyen lo que dice `cases.md` y no concluyen nada de lo que descarta (una aserción por
  ítem). Lo que el motor agrega a `cases.md` es una lista cerrada en el test (chequeo `transfer_fees` en
  B y C; chequeo y gap off-chain en C).
- Tests de invariantes (cada regla rechazada por su constructor), de umbrales en su borde y de lenguaje
  (todas las plantillas y todo el texto emitido para GRAIN, B y C, sin excepciones nuevas).
- La API demo sirve GRAIN por motor y presenters; de `data.js` solo lee el mint, MODULES, WATCH_RULES,
  SEED y las latencias. La paridad, el cliente HTTP y el e2e cargan el mock con la lista cerrada aplicada
  (sin tocar `web/`) y comparan todo lo demás exacto.
- Extra: modo explain (`?explain=1`), guardado con cada resultado de módulo (migración 0004), propuesto
  como C18 fuera del contrato.
- ADR 0016 (vista guardada del caso), notas de implementación en los ADR 0008 (el funder no es miembro;
  ventanas de servicio y de evidencia) y 0012 (razones de corte y cuándo queda `partial`).

Corridas de `pnpm verify` en esta etapa: **4, de las que falló 1**.

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | falló | `http-api.test.ts` comparaba el cliente HTTP con el mock sin la lista de diferencias; se carga el mock con la lista, como la paridad |
| 2 | verde | 255 tests |
| 3 | verde | 335 tests, con explain, el test de `engine.md` y los nombres de venue |
| 4 | verde | después de los commits de docs |

`pnpm test:e2e` en verde dos veces (después del cambio del adaptador y al final). `web/`, `src/`, `films/`
y `out/` sin cambios respecto de `api/demo-api`.

Lo que se corrigió en el motor durante la etapa (nunca en `data.js`), al comparar con GRAIN y al
escribir los tests de B y C:

- El indicio de coordinación citaba evidencia que no sostiene lo que dice (E-11, E-12) y no citaba las
  compras (E-08).
- La concentración sumaba porcentajes ya redondeados, en coma flotante: en el borde del 20 % el estado
  podía depender del error de redondeo. Ahora suma montos crudos y convierte una vez.
- El conflicto de cantidad de holders comparaba las dos últimas lecturas aunque fueran de la misma
  fuente.
- El presenter elegía en silencio una cantidad de holders y una etiqueta en el caso C.

Abierto:

- `data.js` tiene dos datos que conviene que Thiago revise: la firma de E-12 termina en `0` (no es
  base58) y el timeline social dice "three fresh wallets" cuando los links dicen que solo E41x es nueva
  (D-13 y D-03 de `engine.md`).
- Sin test de borde todavía: profundidad, cobertura y máximo de entradas del trace, `holderMapMinPct`,
  `priceImpactSellPct`, `shallowLiquidityRatio` y `timelineAfterLastPostHours`.
- Un caso sin vista guardada usa un layout simple, no el de C08 (sin superposiciones garantizadas).
- Otro token que no es el del caso se lee con los decimales del token del caso.
- `contract-changes.md` sigue sin aprobar, así que no se sumaron campos crudos; C18 es nuevo.
- El motor corre sobre hechos de prueba: leer esos hechos de Helius, archivos y X es la etapa 6 en
  adelante.
