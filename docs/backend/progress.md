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
| 5 | Jobs y stream | en curso | 2026-11-12 | Hecho: cola por módulo, SSE con replay y `done`, `partial` y `failed` con gaps persistidos (5-01 a 5-04). Limitador por proveedor en proceso (fase 1); presupuesto por armado en Redis (fase 2). Falta el summary como padre del flujo (5-05) y llevar el limitador a Redis (5-06). Producción: límites por proveedor compartidos en Redis para todos los procesos (5-06) y la cola de análisis con despacho de a 5 (ADR 0023). |
| 6 | Fuentes onchain: overview y security | en curso | 2026-11-12 | Fase 1 live (rama `api/phase-1`): token, metadata, create, migración, LP, mercado y chequeos desde la cadena, con medidor, caché y evidence store (6-01, 6-03, 6-05, 6-06). 20 tokens reales: overview p95 2,1 s, 423 créditos por caso. Fase 3: el chequeo de GoPlus como contraste, citado y nunca combinado, con un hallazgo de discrepancia si contradice la cadena (ADR 0020). Falta 6-02 (discriminador desconocido como gap); 6-04 queda en el chequeo de GoPlus, sin puntaje: ningún proveedor autoriza mostrar el suyo. |
| 7 | Holders, vínculos y grupos | en curso | 2026-11-12 | Motor sobre hechos de prueba (7-02, 7-03, 7-04, 7-06) y, desde la fase 1, sobre la lista real de holders con layout para casos sin vista (7-01, 7-05). Medido en vivo: faltan un mínimo para transferencias del token y el fondeador común fuera del caso (`research/phase1-report.md`). Etiquetas de verdad propuestas para 10 tokens y `pnpm labels:eval` (`labels/README.md`): línea base de la fase 3, precisión 81,8 % y recall 45,8 % en links no débiles, sin revisar. |
| 8 | Deployer, funding, social y summary | en curso | 2026-11-12 | Fase 2 live (rama `api/phase-2`): deployer, funding trace y summary con datos reales (8-01, 8-02, 8-03, 8-06), con presupuesto por caso. 20 tokens: caso completo p95 38,2 s, 609 créditos por caso (p50). Fase 3 (rama `api/phase-3`): social con la metadata del token y Wayback, cobertura por fuente y X apagado hasta la aprobación escrita (8-04, 8-05; ADR 0019). Pico de market cap y trayectoria de los lanzamientos con CoinGecko, apagado por defecto (ADR 0037, 2026-12-02). |
| 9 | Watches, alertas, notas, snapshots, share y auth | en curso | 2026-11-12 | Notas, snapshots, watches y alertas en Postgres por sesión anónima (cookie), share sin notas. Fase 3: watch service aparte con webhooks de Helius y jobs, reglas por `rule_id` y alertas con evidencia y deduplicadas (9-04, 9-05; ADR 0021). Falta auth (9-01), token de share (9-06) y rate limit (9-07). Producción: acceso con wallet (9-01, con firma de mensaje en vez de email: ADR 0022), notas privadas por usuario (9-02) y rate limit por usuario y por IP (9-07). Falta el token revocable del share (9-06). |
| 10 | Producción: cola gratis, imagen, deploy, observabilidad | hecha | 2026-11-13 | Rama `api/production`: semana gratis (100, FIFO, uno por wallet, 5 a la vez), imagen con UID arbitrario, manifests de OpenShift, logs JSON y métricas, OpenAPI versionado con chequeo en CI, prueba de carga (ADR 0022 a 0026). |
| 11 | Hardening contra el informe de auditoría | hecha | 2026-11-13 | Rama `api/hardening`: P1 a P9 del Anexo A como tests permanentes, motor (polvo, coordinación, texto de terceros, golden rule en la base, `read_at`), seguridad y costo (SSRF, `x-demo-fault`, tope diario, CSRF, sesiones, mint en cadena, topes, diagnóstico, `.env`, fuentes sin permiso apagadas, retención). OpenAPI 1.1.0. |
| 12 | Hardening-2: watches, carrera del rebuild, DNS rebinding | hecha | 2026-11-13 | Rama `api/hardening-2`: el watch de clusters solo sobre mints con caso (`case_required`, OpenAPI 1.2.0) y sus lecturas dentro del tope diario; los chequeos del rebuild bajo el lock de admisión; la metadata se conecta a la IP ya validada. |
| 13 | Hardening-3: direcciones imitadoras en el mapa | hecha | 2026-11-13 | Rama `api/hardening-3`: dos wallets con la misma forma corta (4…4) ya no comparten nodo; la forma crece solo donde colisionan. |
| 14 | Front conectado a la API real | hecha | 2026-11-13 | Rama `ux/end-to-end` (`api/hardening-3` + `web/react`): el front en React usa la API real cuando hay una configurada, con el id de caso que devuelve, evidencia leída por la API, errores visibles, gaps a la vista, niveles en el mapa, wallet y `scripts/dev.sh`. |
| 15 | Publicación por túnel y wallets admin | hecha | 2026-11-16 | `pnpm tunnel`: todo el stack en Docker detrás de un túnel rápido de Cloudflare; `ADMIN_WALLETS` prueban sin límites salvo el tope diario (ADR 0028). |

## Sesión 2026-11-12 · investigación de fuentes (rama `api/research`, mergeada en `api/phase-1`)

`docs/backend/research/`: fuentes por módulo, cobertura de cada campo de `data.js`, primitivas onchain de
pump.fun, clientes TypeScript, panorama, respuestas a las nueve preguntas del PRD, costo estimado del caso
0142 y preguntas abiertas. Sin código. Lo que quedó abierto de esa sesión:

- Antes de construir el módulo 06: aprobación escrita de X (Developer Agreement XIV.B en la versión del 2026-04-27; VII.B en la que se relevó, ver ADR 0019). Ver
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

## Sesión 2026-11-12 · fase 1 con datos reales (rama `api/phase-1`)

Overview, security y holders leen la cadena en `DATA_MODE=live`. Los otros seis módulos responden
`partial` con "module not live yet". El modo demo no cambió: paridad, reconstrucción de GRAIN y e2e
siguen en verde.

Hecho:

- La rama mergea `api/research`: los docs de investigación que pedía la tarea no estaban en la línea de
  `api/engine`. `api/src/adapters` no existe; el adaptador demo vive en `api/src/demo`.
- La key de Helius estaba en el `.env` de la raíz del repo (`DAS_RPC_URL`, con host de devnet; la key
  sirve en mainnet). Se copió a `api/.env` como `HELIUS_API_KEY`, ignorado por git. La key no tiene
  Wallet API (403 en `identity` y `funded-by`).
- `api/src/providers/`: capa única de pedidos con caché, límite de tasa, timeout, reintentos acotados,
  validación, almacenamiento de la respuesta cruda con su hash y medidor por pedido. Clientes de
  Helius, DexScreener y Jupiter.
- `api/src/live/`: PDAs y decodificación de pump.fun con `@solana/kit`; lectores de token, mercado,
  holders, dueños de cuentas y actividad de wallets; `LiveModuleSource`.
- Motor: `sources.unavailable` (lectura fallida → gap) y la categoría `high_activity`. No cambió cómo se
  arman links y grupos. Presenters: layout del mapa (C08) y payloads de módulos no live o de token
  ilegible.
- API: un caso por mint (ids desde 1001), armados compartidos entre sesiones, reapertura desde la
  base, refresco con `Cache-Control: no-cache` y `GET /internal/cases/{id}/diagnostics`
  (`INTERNAL_DIAGNOSTICS=true`). Migración 0005.
- Tests: capa de proveedores (reintentos, `Retry-After`, timeouts, 403 sin reintento, redacción,
  caché, deduplicación y pedidos en vuelo compartidos), modo live por HTTP con respuestas reales
  grabadas (Helius caído, Helius colgado, Jupiter limitado, DexScreener caído, reapertura en menos de
  1 s, búsqueda de la key) y layout.
- `docs/backend/research/phase1-report.md`: 20 tokens reales. Overview p50 1,1 s y p95 2,1 s; caso
  completo con un máximo de 40,7 s; reapertura p95 201 ms; ningún 500; 423 créditos por caso (p50),
  unos 0,002 USD contra 20 USD de fee. Tres casos revisados a mano en el RPC público, con conclusión:
  acertó (1014), se pasó (1002), se quedó corto (1017).
- ADR 0017. Notas en `engine.md` y `api/CLAUDE.md`.

Corridas de `pnpm verify` en esta etapa: **6, de las que fallaron 2** (más una falla en CI, abajo).
`pnpm test:e2e` en verde.

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | verde | 359 tests |
| 2 | verde | 361 tests, después de las correcciones de las corridas reales |
| 3 | falló | tres tests superaron su tiempo (10 a 13 s) con la máquina cargada por otras aplicaciones (load average de 50); los tres pasaron al repetirlos |
| 4 | falló | el test del stream perdió el evento 1. Era una carrera real de la etapa 3: un cambio en vivo podía adelantarse al replay del historial, y el replay descartaba el evento más viejo. Ahora los cambios en vivo esperan a que termine el replay (diez de diez repeticiones en verde) |
| 5 | verde | 361 tests |
| CI | falló | paridad: `getModule` de un módulo en armado dependía de qué lado se preguntaba primero (mock ×20, API ×5). Ese escenario ahora corre el mock a su propio ritmo; los dos lados siguen en `queued` y la comparación sigue siendo exacta (cinco de cinco repeticiones) |
| 6 | verde | 361 tests |

Lo que encontraron las tres corridas reales y se corrigió en el código: el overview esperaba la lista
completa de holders (p95 11,4 s en la primera corrida); los módulos repetían el escaneo; en SPL el
escaneo no terminaba sin `dataSize: 165`; un token cotizado contra otra moneda se leía como no
migrado; el fondeo del deployer salía de sus primeras transacciones; un hot wallet se medía con su
actividad de hoy; una venta en la curva tiraba abajo el módulo; un link mixto decía "before launch"
para un SOL de dos meses después.

Abierto:

- **Reglas de links**, a decidir por ADR porque esta etapa no las cambia: un mínimo para
  transferencias del token (676 de 1.208 links fueron de 0,0 % del supply) y el fondeador común que no
  es wallet del caso (caso 1017).
- **Etiquetas de exchanges**: hacen falta el plan Developer de Helius (`batch-identity`) y el permiso
  escrito para mostrarlas (`research/open-questions.md`).
- **Almacenamiento**: el evidence store ocupa unos 11 MB por caso; guardar completas solo las
  respuestas citadas.
- **ANSEM y tokens de más de 200.000 cuentas**: holders y security quedan `partial` por el tope de
  páginas.
- **Escala**: límite de tasa y escaneo compartido son por proceso; para varios workers van a Redis
  (5-06). No se midieron casos en paralelo.
- **Exploradores**: la revisión manual se hizo en el RPC público porque Solscan, explorer.solana.com,
  Orb y SolanaFM no cargaron desde la sesión. Las firmas están en el informe para repetirla en un
  navegador.
- **El `.env` de la raíz no está en `.gitignore`**: tiene la key y un `git add .` en la raíz la
  commitearía. No se tocó; conviene ignorarlo.

## Sesión 2026-11-12 · fase 2 con datos reales (rama `api/phase-2`)

Deployer research, funding trace y summary leen la cadena en `DATA_MODE=live`, con un tope de costo por
caso. Social, watchlists y cases siguen respondiendo `partial` con "module not live yet". El modo demo
no cambió: paridad, reconstrucción de GRAIN y e2e siguen en verde.

Hecho:

- **Ningún texto sugiere dueño común** (primer commit de la etapa): la excepción de las hipótesis se
  quitó, `finding.same_operator` pasó a `finding.common_source` ("funds may come from a common
  source"), la política suma patrones ("share an owner", "under common control") y un test dedicado
  recorre plantillas, GRAIN, B, C y un caso live (diferencia D-15 de `engine.md`).
- **Motor**: historial leído (`history_reads`), cortes `not_read`, `program` y `service_activity`, trace
  hacia adelante con profundidad, cobertura y salidas no leídas, un corte por servicio y uno solo para
  muchas wallets sin leer, polvo fuera del fondeo del deployer, profundidad 3 y 3 configurable. GRAIN, B
  y C salen iguales.
- **Proveedores**: presupuesto por armado (`CASE_BUDGET_CREDITS`, 2.000), reservado antes de cada pedido
  y compartido en Redis; Parsed Events (scan); DexScreener por lotes.
- **Live**: launches del deployer con Parsed Events (creates que firmó, qué hizo con cada asignación),
  "Funded by" como primer SOL recibido (solo el remitente inmediato, y lo dice), trace por rondas que
  lee lo que pide el motor, bridges por programa con fuente (`live/bridges.ts`), summary sobre todo lo
  leído, alcance por módulo. Fixture re-grabado.
- `docs/backend/research/phase2-report.md`: 20 tokens reales y tres casos revisados a mano. ADR 0018.
  `engine.md` (modo live, fase 2).

Costo por caso (20 tokens, base nueva, caché vacía): **p50 609 créditos, p95 881, máximo 946**, unos
0,003 USD el p50 en el plan Developer (0,015 % de un fee de 20 USD). El presupuesto de 2.000 no se
alcanzó. Caso completo: p50 13,5 s, p95 38,2 s, máximo 45,6 s. Ningún 500. La key no aparece en
respuestas, logs ni filas guardadas.

**Recomendación**: dejar el presupuesto en 2.000 créditos por armado y, antes de gastar más en el trace,
decidir por ADR el mínimo para transferencias del token. El trace hacia adelante sale de cada miembro
de grupo: 200 de las 211 wallets sin leer son salidas de miembros, y 110 son de un solo token (ANSEM),
cuyo mapa tiene 228 links de repartos de polvo. Después, subir las lecturas del trace de 40 a 80
páginas por caso (unos 400 créditos más en el peor caso medido) y medir la profundidad 4 hacia atrás
(el caso 1001 muestra dos ramas que se juntan un salto después del corte).

Corridas de `pnpm verify` en esta etapa: **4, todas en verde**. `pnpm test:e2e` en verde.

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | verde | 394 tests |
| 2 | verde | 395 tests, con los cortes agrupados y la redacción de lecturas cortadas |
| 3 | verde | 395 tests, con el arreglo del deployer que encontró la revisión manual (caso 1019) |
| 4 | verde | 395 tests, final |

Abierto:

- **Mínimo para transferencias del token** y fondeador común fuera del caso (de la fase 1): ahora
  también son el mayor costo del trace.
- **InsightX Atlas** como segunda fuente de vínculos: no se hizo, no hay key.
- **Pico de market cap** de cada launch y **cuentas sociales** de cada launch: gaps hasta tener fuente
  (las cuentas, etapa 7).
- **Deployers de más de 100 lanzamientos**: se leen los 20 más recientes; el resto es un gap.
- **Exchanges**: sin Wallet API se reconocen solo por su ritmo. La cuenta de depósito de un exchange se
  sigue como una wallet más hasta su hot wallet.
- **Almacenamiento**: 56 MB de JSON crudo por caso (347 MB en disco para 20).
- **Exploradores**: la revisión manual volvió a hacerse en el RPC público (Solscan 403,
  explorer.solana.com y Orb 429, SolanaFM sin contenido). Las firmas están en el informe.


## Sesión 2026-11-13 · fase 3 con datos reales (rama `api/phase-3`)

Social, el chequeo de terceros y la vigilancia con datos reales. Los nueve módulos tienen datos reales
en `DATA_MODE=live` (watchlists, con las alertas del watch service). El modo demo no cambió: paridad,
reconstrucción de GRAIN y e2e siguen en verde.

Decisiones tomadas con el usuario: X queda apagado hasta la aprobación escrita y la key (dos variables);
GoPlus se integra citado; Wayback se usa guardando lo mínimo. Las tres están en los ADR 0019 y 0020.

Hecho:

- **Social (ADR 0019).** La cuenta se vincula solo con evidencia: el link de X en la metadata del token
  (un perfil vincula una cuenta; un post no vincula ninguna) y, con X encendido, un post fijado que
  nombra el mint. Capturas de Wayback del perfil y de sus posts, guardando solo lo que el módulo
  muestra. Id estable cuando X o una captura lo dan; dos ids bajo un username son un hallazgo. Un post
  visto en una captura es `captured`; si una captura posterior de la misma URL ya no lo muestra,
  `missing_later` con las dos fechas. Nunca "deleted" sin un evento de borrado. Cobertura por fuente
  en cada respuesta (C19). Una fuente que no responde deja el módulo `partial` con su gap. archive.today
  no se integró (sin API ni términos legibles).
- **X.** El cliente pasa por la capa de proveedores con el precio de cada pedido en dólares, y solo lee
  con `X_BEARER_TOKEN` y `X_API_APPROVED=true`. Encendido, lee la cuenta de hoy (id, nombre, bio, post
  fijado) y el conteo de posts que nombran el mint. Probado con respuestas sintéticas.
- **Terceros (ADR 0020).** GoPlus como contraste: proveedor, qué mide, página y fecha en la fila (C12),
  nunca combinado. Si contradice la cadena, la cadena es el hecho y el motor emite
  `finding.third_party_discrepancy`. Los demás proveedores revisados y por qué no se integraron, en la
  tabla del ADR.
- **Watch service (ADR 0021).** Proceso aparte (`pnpm watcher`) que solo escribe alertas: webhooks de
  Helius para wallets y tokens vigilados, jobs para cuentas (Wayback) y concentración (holders y
  motor), reglas por `rule_id` con parámetros (C06) con `WATCH_RULES` como catálogo, alertas con
  evidencia (C10). Un evento nunca dispara dos alertas (firma única de evento y clave única por alerta).
  `GET /internal/alerts/latency` da el tiempo del evento y de la llegada a la alerta.
- **Medición.** Test de integración: de un webhook simulado a la alerta en `GET /alerts`, 21 a 27 ms.
  El mismo webhook dos veces da una alerta. Smoke test del proceso `watcher` real: `/health`, 401 sin el
  secreto, un evento aceptado y su reentrega reconocida.
- `docs/backend/research/phase3-report.md`: 20 tokens reales. `engine.md` (modo live, fase 3),
  `contract-changes.md` (C06, C10, C12 y C19 implementados como campos opcionales), `api/CLAUDE.md`.

**Costo de social por caso** (20 tokens, base nueva, caché vacía): **0 créditos y 0 USD**. Son 1 a 9
pedidos por caso (p50 3, p95 9) a la metadata del token (IPFS) y a Wayback, que no cobran; GoPlus suma
1 pedido gratis. El costo total por caso queda como en la fase 2: p50 609 créditos, p95 880. Tiempo:
social termina en p50 12,0 s y p95 31,5 s (sus lecturas se cortan a los 30 s) y agrega p50 0,1 s y p95
14,6 s al caso completo, que queda en p50 14,8 s y p95 37,0 s. Con X encendido serían unos 0,025 USD por
caso con cuenta linkeada (estimación con precios publicados, no medida).

**Recomendación: social entra en la v1, acotado.** Cuesta cero, su tiempo está acotado y no afirma lo
que no leyó, pero con las fuentes usables hoy rinde poco como historial: la metadata linkea una cuenta
en 7 de 20 tokens, Wayback tiene capturas del perfil de 4, el id numérico salió en 1 y no apareció
ningún post que nombre el token. En la v1 conviene presentarlo como "cuenta vinculada y archivos". Lo
que lo vuelve útil es X: pedir ya la aprobación escrita (XIV.B) y aclarar el límite de usuarios del
pay-per-use (III.L). Mientras tanto, sacar el listado de posts de Wayback del armado: no terminó en
ninguna de las 7 cuentas y es lo que lleva social a 30 s. Detalle en el informe.

Corridas de `pnpm verify` en esta etapa: **3, de las que falló 1**. `pnpm test:e2e` en verde.

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | falló | el test del cliente HTTP (`clients/http-api.test.ts`) comparaba `createWatch` con el mock y la API ya devolvía `rules` y `target_ref` (C06). Ahora el test verifica esos campos y los saca antes de comparar, como la paridad |
| 2 | verde | 422 tests, con el watch service |
| 3 | verde | 431 tests, final: con los arreglos de la corrida real (límite de social, gateway de IPFS, metadata no leída, límite de GoPlus dentro de un 200, secreto del webhook) |

Lo que encontraron las corridas reales y se corrigió está en el informe ("Lo que la corrida encontró y
se corrigió").

No se hizo (el "si sobra margen"): **snapshots propios de las cuentas vigiladas**. Sin la aprobación de
X, leer el perfil desde x.com sería scraping, que sus términos prohíben. Con Wayback, una captura propia
necesita claves de Save Page Now, que no hay. El job de cuentas del watch service detecta renombres y
cambios de bio entre capturas de Wayback, pero depende de que alguien archive el perfil.

Abierto:

- **Aprobación escrita de X** y borrado de copias (batch compliance) antes de encenderlo.
- **Listado de posts de Wayback**: sacarlo del armado o pasarlo a segundo plano.
- **Key de GoPlus**: sin key limitó 6 de 20 casos (security `partial`). Leer los términos del registro.
- **Términos del Internet Archive** para un producto comercial: consultarlo antes de abrir al público.
- **Watch service en producción**: URL pública con TLS para el webhook de Helius; un lock por job si
  corre más de una réplica; costo de las lecturas de concentración por token vigilado (un armado de
  holders por hora).
- **Contrato**: C06, C10, C12 y C19 están implementados como campos opcionales sin la aprobación de
  Thiago (los pidió la tarea). Si no los quiere, se sacan sin tocar el front.
- De la fase 2 siguen abiertos el mínimo para transferencias del token, el fondeador común fuera del
  caso, el pico de market cap y el almacenamiento (1 GB de JSON crudo para 20 casos).

## Sesión 2026-11-13 · producción (rama `api/production`)

El backend aguanta usuarios reales: sabe quién es cada uno sin pedirle una transacción, administra la
semana gratis, limita por usuario, por IP y por proveedor, corre en un cluster con su imagen y sus
manifests, y deja logs y métricas. El modo demo no cambió: paridad, reconstrucción de GRAIN y e2e siguen
en verde.

Hecho:

- **Acceso (ADR 0022, reemplaza al 0011).** La wallet firma un mensaje Sign-In With Solana (nunca una
  transacción) con un nonce de un solo uso, atado a la sesión que lo pidió, que vence a los 5 minutos.
  La sesión es una cookie httpOnly que cambia de id al entrar. Lo de la sesión anónima (notas,
  snapshots, watches, alertas) pasa a la wallet, sin duplicar el seed, y la cookie vieja no llega a esos
  datos. Notas privadas por usuario; la vista compartida no tiene notas ni nada del dueño. Un POST desde
  otro origen se rechaza.
- **Cola (ADR 0023).** En live, un mint nuevo pide wallet con al menos una transacción previa, gasta uno
  de los 100 análisis gratis (uno por wallet) y espera su turno: FIFO, 5 armándose a la vez en todo el
  cluster, con la posición en `GET /cases/{id}` y el cupo en `GET /queue`. Un mint ya pedido o analizado
  devuelve el caso existente y no gasta cupo. Cupo lleno o semana terminada: `quota_exhausted`. Reservar,
  abrir el caso y crear el build son una sola transacción con lock.
- **Límites (ADR 0024).** Por IP, por usuario, casos nuevos y sign-in, en Redis (todas las réplicas los
  comparten), con 429, el sobre y `Retry-After`. Hacia afuera, cada pedido toma un turno de su proveedor
  en Redis: todos los procesos juntos respetan el ritmo de cada uno. El presupuesto por caso sigue.
- **Imagen y deploy (ADR 0025).** `api/Dockerfile` multi-stage sobre distroless, sin dev dependencies,
  con cualquier UID y puertos 8080, 8088 y 9464. `api/deploy/`: Deployments de API, workers y watch
  service, Services, Routes, ConfigMap, PDBs y la plantilla de Secret sin valores. Readiness pregunta a
  Postgres y Redis; liveness a nadie. CORS solo para el origen de la web.
- **Observabilidad (ADR 0025).** Logs JSON con `case_id` y sin secretos; métricas Prometheus por fuente
  (pedidos, latencia, caché, errores, créditos, dólares), por módulo (tiempo hasta terminar), HTTP, cola,
  límites y alertas, en el puerto de operaciones de cada proceso.
- **Contrato (ADR 0026).** `api/openapi/openapi.json` se genera del contrato; 1.0.0 publicada en
  `api/openapi/published/`. `pnpm verify` corre `openapi:check`, que falla ante un cambio rompiente sin
  subir la mayor. `docs/backend/api-changelog.md` para Thiago; `contract-changes.md` C20 a C22.
- **Carga (`research/load-report.md`).** p95 por ruta: reabrir 31 a 34 ms, módulos 37 a 38 ms, un mint
  analizado por `POST /cases` 14 ms, un caso nuevo (el pedido) 104 ms, un visitante nuevo 77 ms; ningún
  error. Encontró y se corrigió un bloqueo del pool de Postgres con visitantes nuevos a la vez en live.
- **Pipeline (el extra).** `.github/workflows/api-image.yml`: construye la imagen, la corre con un UID al
  azar contra Postgres y Redis y pide `GET /cases/0142`, revisa logs, archivos y capas por secretos y, en
  `main`, publica la imagen en GHCR y deja el deploy a OpenShift esperando la aprobación del environment
  `production` (necesita `OPENSHIFT_SERVER` y `OPENSHIFT_TOKEN` y los revisores configurados en GitHub).

Verificado a mano: la imagen corre con `docker run --user 100123` y responde `GET /cases/0142` en modo
demo, `/ready` 200 y logs JSON. Ningún secreto en la imagen (se buscaron los valores reales de
`api/.env` y del `.env` de la raíz en sus 13.775 archivos: solo coinciden dos valores públicos, un origen
`localhost` y la URL pública de RPC devnet de Solana), ni en sus capas, ni en los manifests (la
plantilla de Secret no tiene valores), ni en los logs. Los manifests validan con kubeconform en modo
estricto (la Route contra el esquema de OpenShift, que solo pide `status`, que pone el servidor).

**Costos medidos.**

| Qué | Costo |
| --- | --- |
| Un caso (fase 3, 20 tokens) | p50 609 créditos, p95 880 (unos 0,003 USD el p50 en el plan Developer) |
| La semana gratis entera (100 casos) | unos 61.000 créditos con el p50, 88.000 con el p95: entre 0,30 y 0,43 USD |
| Chequeo anti-bot por wallet | 10 créditos, una vez por wallet (un "no" se vuelve a mirar a los 10 min) |
| Reabrir un caso | 0 créditos: se sirve de Postgres (verificado: ninguna llamada a proveedores en los 61.000 pedidos de la corrida live) |
| Webhook del watch service | 100 créditos por alta o edición de la lista |
| Capacidad de un proceso de API | ~1.000 pedidos/s reabriendo (p95 ~30 ms) en un M4 |
| Pods pedidos (manifests) | 1,05 CPU y 1,5 GiB entre API ×2, workers ×2 y watcher |
| Imagen | 387 MB (138 MB de la app y sus dependencias de producción) |

Corridas de `pnpm verify` en esta etapa: **6, de las que fallaron 2** (más una falla en CI, abajo).
`pnpm test:e2e` en verde. CI de `api/production` en verde: verify, e2e e imagen (corrió como uid 2037152
y respondió `GET /cases/0142`).

| # | Resultado | Por qué |
| --- | --- | --- |
| 1 | falló | 457 tests en verde, pero un error sin manejar: Postgres cortó una conexión inactiva del pool al borrar la base de un test, y nadie escuchaba el error del pool. En producción pasa lo mismo en un failover y terminaba el proceso. Ahora se loguea |
| 2 | falló | el test de la cola se colgó al cerrar: un build que empezó a leer después de soltar la fuente controlada quedó bloqueado. La fuente ahora suelta también las lecturas futuras. En la misma corrida, el test de paridad esperó al mock más de 10 s (la máquina cargada) y un test live dio 500 por el cuelgue anterior; los dos pasan |
| 3 | verde | 457 tests |
| 4 | verde | 464 tests, con el arreglo del pool y su test |
| 5 | verde | 464 tests, con los docs |
| CI | falló | la rama de prueba del cambio rompiente cayó antes del chequeo de contrato: un 500 en `POST /cases` de dos tests live. Era una carrera real: la posición en la cola se leía en dos consultas y, si el despachador arrancaba el build entre las dos, salía 0 y la respuesta violaba el contrato. Ahora es una sola consulta; un test la fuerza 40 veces y el código anterior falla siempre. Es el 500 que en la corrida 2 se atribuyó al cuelgue de otro test |
| 6 | verde | 465 tests, final |

**El cambio rompiente forzado frena CI.** Rama `api/test-breaking-change` (no se mergea): quita
`concurrency` de `GET /queue` y sube solo la menor (1.1.0). En CI pasan los 465 tests y `pnpm verify`
falla en el chequeo de contrato: `breaking: GET /queue 200.data.concurrency: removed` y "1 breaking
change(s) without a new major: 1.0.0 -> 1.1.0" (run 43383703599 del workflow `api`). La rama queda en
el remoto como evidencia hasta el 2026-11-13, cuando se borró (la evidencia es el run de arriba).

No se hizo o quedó afuera:

- **El pago después de la semana gratis.** Un mint nuevo responde `quota_exhausted` cuando el cupo se llena
  o la semana termina. Los casos analizados siguen abriendo gratis.
- **El overview en menos de 5 s en p95** no se cumple con las fuentes reales (fase 3: p95 6,2 s), y la cola
  suma espera. Propuesta: sacar overview de la cola (cuesta 1 a 3 pedidos) y que la cola limite solo los
  módulos caros.
- **Token revocable del share (9-06)** y email como segundo método de acceso.
- **Varias réplicas de verdad.** El despachador, los límites y los turnos por proveedor están en Postgres y
  Redis para eso, y los tests los prueban con dos procesos simulados, pero no hubo un cluster. El watch
  service corre con una réplica (sus jobs no se reparten).
- **La web** no tiene todavía el botón de la wallet ni la posición en la cola: `api-changelog.md` dice qué
  hace falta. `api/clients/http-api.js` no cambió.
- **El dominio real.** Los manifests usan `threadline.example` (web), `api.threadline.example` y
  `hooks.threadline.example`: hay que cambiarlos antes de aplicar.

## Sesión 2026-11-13 · hardening (rama `api/hardening`)

El informe del auditor (`docs/backend/audit/informe-ryder.pdf` no está en disco; se trabajó con el texto
completo que pegó el usuario) leyó el backend como lo leería la competencia. Esta etapa cierra sus
agujeros con arreglos chicos dentro de la arquitectura: sin servicios nuevos, sin infraestructura más
allá de Postgres y Redis, sin bajar umbrales ni tocar tests para que pasen.

**Base.** La tarea pedía partir de `api/phase-3` (d445d97). `api/hardening` sale de `api/production`
(c88cf56), que contiene a d445d97 (y a 29d3d6d, el tope de `api/phase-3`): B10 y B11 se apoyan en lo que
trajo producción (límites en Redis, sesiones con wallet, cola), y partir de phase-3 obligaba a rehacerlo
o a resolver conflictos contra la rama que se va a mergear. `api/phase-3` ya trackeaba
`origin/api/phase-3` y su CI estaba en verde (run 43369970404); no hubo que tocarla. No se tocaron `web/`,
la migración a React del checkout principal ni el worktree `phase3`.

**Primero las pruebas de ataque.** `api/test/adversarial/engine-probes.test.ts` convierte P1 a P9 en 18
tests (más la regresión de GRAIN). Contra el código de partida fallaban los 18; ahora pasan los 18.

### Qué se cerró

| Punto | Qué cambió | Test |
| --- | --- | --- |
| A1 polvo | Una transferencia del token es como mucho `indication`. Debajo de `minTokenTransferBps` (0,1 % del supply, razón en el ADR 0008) es `weak` y no une. Una transferencia sin uso a una wallet con historial no arma grupo. Dos clusters no se funden por un solo link | P1, P2, P8; regresión de GRAIN |
| A2 coordinación | El fondeo de cada wallet es anterior a su compra y está dentro de la ventana; un intervalo negativo no produce nada. El texto dice lo observado, nunca "acted in coordination" | P3, `thresholds.test.ts` |
| A3, A5 texto de terceros y política | Símbolos, nombres, handles, bios y etiquetas entran como cita. Un texto propio que rompe la política deja el hallazgo afuera con un gap, nunca tira el módulo. La política suma español, NFKC, homoglifos cirílicos y letras separadas | P4, P4b, P5, P6, `policy-runtime.test.ts` |
| A4 textos falsos | "before/after the create", decimales del token vendido, "exchange" solo para exchanges, "Facts" en vez de "Verified", números en el patrón del deployer, qué une a las wallets de un grupo, y la nota "listada por el creador del token" en la cuenta de X | P7, P9; D-16 a D-21 |
| A6 golden rule | `module_results.claims` y `alerts` con CHECK en Postgres: sin evidencia ni gap no se guardan. Las alertas sembradas de GRAIN solo en demo | `golden-rule.test.ts` (R0) |
| A7 `read_at` | La hora de lectura más vieja de las fuentes del módulo, no la del armado | `read-at.test.ts` |
| B8 SSRF | https o IPFS por el gateway; DNS resuelto y bloqueados privados, loopback, link-local y metadata, también después de cada redirect; 3 redirects, 1 MB, solo JSON; el gap no distingue timeout de rechazo | `ssrf.test.ts` (169.254.169.254, 10.0.0.0/8, localhost, redirect a IP privada, cuerpo > 1 MB) |
| B9 `x-demo-fault` | Solo con `DATA_MODE=demo`, y fuera de CORS en live | `demo-fault.test.ts` |
| B10 costo | Tope diario global (`DAILY_CREDIT_CAP`) sobre el de armado; las fallas cuentan; circuit breaker ante 429; sin rearmar el mismo mint antes de 15 min | `flood.test.ts`, `http.test.ts` |
| B11 sesiones | CSRF en escrituras (403 `csrf_invalid`), cookie `SameSite=Lax`, `TRUST_PROXY_HOPS`, lecturas sin cookie no crean sesión, sesiones que vencen | `sessions.test.ts` |
| B12 casos | Ids al azar; el mint tiene que existir en la cadena; notas y snapshots solo de casos existentes y con tope; largo máximo del objetivo de un watch | `abuse.test.ts` |
| B13 diagnóstico | Apagado por defecto; prendido, exige `ADMIN_TOKEN` (32+ caracteres) y responde 404 sin él | `diagnostics.test.ts` |
| B14 `.env` | `.env` en el `.gitignore` de la raíz, el de la raíz del checkout en 600, y CI (`no-env.yml`) falla si hay uno trackeado. Solo se lee `api/.env` | `dotenv.test.ts` |
| B15 fuentes | GoPlus, holders de Jupiter y Wayback apagados por defecto en live, cada uno con su flag; X exige `X_API_APPROVAL_REF`. Apagados, no se les manda nada y el módulo lo dice | `sources-off.test.ts` |
| B16 retención | Respuestas crudas a los `RAW_RETENTION_DAYS` salvo las citadas por un caso; sesiones vencidas con sus filas | `retention.test.ts` |
| C17 decisiones | Referencias a los ADR 0019 y 0020 resueltas (existen en esta rama); "VII.B" corregido a XIV.B; ADR 0008 enmendado; ADR 0008, C16, C17 y C18 marcados "pendiente de ratificar por Thiago" | |
| C18, C19 | `for-thiago-hardening.md` (12 puntos del front con archivo y línea) y `open-decisions.md` (6 decisiones de los socios) | |

**GRAIN.** Sigue dando Cluster A con cuatro wallets y 18,4 %. Cambian textos y un nivel, cada uno en la
lista cerrada: D-16 (la transferencia w2 → w4 pasa de `fact` a `indication`, con su caveat), D-17 (texto
de coordinación), D-18 (patrón del deployer con números), D-19 ("Facts"), D-20 (concentración: qué une
al grupo) y D-21 (nota de la cuenta de X). Ver `engine.md`.

**Tests que cambiaron por semántica nueva, no para pasar** (cada uno con su comentario):
`thresholds.test.ts` (texto nuevo y la ventana medida por wallet; cada borde sigue probado),
`grain-reconstruction.test.ts` (nivel `indication`), `http.test.ts` (una falla ahora se cobra),
`live.test.ts` (créditos > 0 con Helius caído, ids al azar, diagnóstico con token, y GoPlus, Jupiter y
Wayback prendidos explícitamente porque esos tests prueban esas fuentes), `limits.test.ts` (la sesión
se abre leyendo sus propias filas, porque una lectura sin cookie ya no crea sesión). Ninguno se borró
ni se salteó.

**Contrato 1.1.0** (aditivo, publicado): `csrf_invalid`, `chain_unavailable`, `limit_reached`,
`target_too_long`, `not_found` en notas y snapshots, y el header `x-csrf-token` (C23,
`api-changelog.md`). `api/clients/http-api.js` maneja el token solo; el e2e en navegador lo prueba.

### Lo que quedó abierto, y por qué

- **El harness contra la realidad** (stretch: 10 tokens reales con etiquetas propuestas y un script de
  precisión y recall) no se hizo. Se priorizaron los criterios de aceptación.
- **DNS rebinding.** Se resuelve y se chequea la dirección, pero `fetch` vuelve a resolver: una
  respuesta que cambia entre las dos no se detecta. Cerrado en hardening-2 (abajo).
- **`x-demo-fault` en live** ya se ignoraba en `api/production`: el test de B9 confirma el
  comportamiento (también pasaría en producción) y fija que siga así. Lo que cambió es CORS.
- **El tope diario y los límites por IP no hacen justicia entre usuarios.** Si alguien con muchas
  direcciones gasta el tope del día, nadie arma casos nuevos hasta el día siguiente (los casos ya
  armados siguen abriendo). Es la vara pedida: aguantar a alguien con unos dólares, no un ataque
  organizado.
- **Todo lo del front** (`for-thiago-hardening.md`) y **las decisiones de los socios**
  (`open-decisions.md`): no son del backend.
- **Ratificaciones de Thiago**: ADR 0008 enmendado, C16 a C18 y C23.
- **El pago** sigue frenado: el modelo pago no está cerrado con Thiago en `docs/backend/decisions/`.

### Corridas

`pnpm verify` completo al cierre: **1 corrida, verde** (531 tests, `openapi:check` igual a la 1.1.0
publicada). Durante la etapa, la suite completa (`vitest run`) corrió después de cada punto; las fallas
de esas corridas fueron tests que dependían del comportamiento viejo (arriba) y una del propio test de
abuso (el tope de largo del objetivo era más corto que una dirección de Solana). `pnpm test:e2e` en
verde (3 tests). CI de `api/hardening` en verde: `api` (verify y e2e, run 43392678508), `api-image`
(43392678510) y `no-env` (43392678733).

## Sesión 2026-11-13 · hardening-2 (rama `api/hardening-2`)

Tres revisiones del modelo pago (producto, diseño técnico y riesgo) encontraron dos caminos para
analizar sin pagar que existían antes de cobrar nada. Esta rama los cierra, más el DNS rebinding que
quedó abierto en el hardening. Nada más.

| Punto | Qué cambió | Test |
| --- | --- | --- |
| Watch de clusters | Leer los grupos de un token es un análisis. En live, la regla `token.cluster_change_over` solo se acepta sobre un mint con caso: si no, 409 `case_required` (OpenAPI 1.2.0, C23) y no se gasta nada. El job, además, solo lee mints con caso (cubre los watches que ya existían). Sus lecturas cuentan contra `DAILY_CREDIT_CAP`: con el tope gastado no se manda nada | `watch-clusters.test.ts`, `watch.test.ts` |
| Carrera del rebuild | Los chequeos de build pendiente y de los 15 minutos pasaron adentro del lock de admisión: diez pedidos a la vez encolan uno | `rebuild-race.test.ts` |
| DNS rebinding | El guard resuelve una vez por salto y la conexión va a esa dirección (`pinnedFetch`: `https` con `lookup` fijo, SNI y certificado del host). Sin dependencias nuevas | `rebinding.test.ts`: TLS real contra un servidor local con un nombre que no resuelve, y un resolver que cambia de respuesta |

`pnpm verify` al cierre: 1 corrida, verde (541 tests, OpenAPI 1.2.0 publicada). `pnpm test:e2e` verde.
Se borró la rama remota `api/test-breaking-change`.

**Fuera de esta rama.** El ADR 0027 (análisis pagos, en propuesta, como documento de opciones) y el
contrato C24 (sin aprobar) están en `api/payments`, encima de esta; no hay código de pagos. El arnés de
etiquetas (10 tokens reales y precisión y recall) va en `api/labels`.

## Sesión 2026-11-13 · etiquetas de verdad (rama `api/labels`, sobre `api/hardening-2`)

Un harness para medir el mapa de holders contra la realidad, pedido como propuesta para que Thiago (o
quien tenga la autoridad técnica) revise cada etiqueta a mano.

- **`docs/backend/labels/`**: 10 de los 20 tokens de la fase 3 (1001, 1002, 1003, 1006, 1007, 1010,
  1012, 1013, 1014, 1017), 131 pares (59 `link`, 72 `no_link`), todos `proposed`. Cada par trae
  direcciones completas y cortas, tipo y nivel mínimo esperados, una línea de por qué y las firmas,
  montos y horas de las respuestas crudas de `threadline_p3final`. `module_results` no se usó para
  proponer. Criterios (`labels-v1`), cómo revisar y advertencias en `labels/README.md`.
- **`api/src/tools/labels-eval.ts`** (`pnpm labels:eval`): precisión y recall por token y en total, en
  dos variantes (cualquier link y solo no débiles), con cada FP y FN; desde la base (último armado) o
  desde la API. Lee `status` y puede evaluar solo lo revisado. Test: `labels-eval.test.ts`.
- **Línea base** (motor de la fase 3, etiquetas sin revisar): any 75,7 % / 47,5 %, non-weak 81,8 % /
  45,8 % (precisión / recall). Los FP no débiles son todos polvo (lo que el hardening ya lleva a `weak`);
  28 de los 32 FN tienen una wallet fuera del mapa.

### Lo que quedó abierto

- **La revisión de las etiquetas.** Hasta que no estén `reviewed`, los números son orientativos.
- **Medir el motor actual** pide re-armar los 10 casos (unos 609 créditos cada uno al p50): no se hizo.
- **Formas cortas que chocan.** En 5 de los 10 tokens hay direcciones de address poisoning con los
  mismos 4 + 4 caracteres que una wallet real. El cruce del script y las claves de nodo del mapa no las
  distinguen; cada archivo las lista en `short_collisions`. Vale una decisión aparte (claves de nodo más
  largas, o la dirección completa en el payload).
- **Lo que no se pudo decidir con los datos** (fondeadores sin datos de actividad que aparecen en más de
  un token, wallets con ritmo de servicio que mandan mucho SOL): listado en `left_out` de cada archivo.

### Corridas

`pnpm typecheck`, `pnpm lint` y `pnpm test` en verde (50 archivos, 552 tests, con Postgres y Redis).
`pnpm labels:eval` contra `threadline_p3final`. Sin llamadas a proveedores.

**Medición con el motor actual (2026-11-13).** Se rearmaron los 10 casos con el código de
`api/hardening-3` (6.046 créditos de Helius). Contra las etiquetas propuestas, sin revisar: precisión de
los vínculos que unen grupos 81,8 % → 100 % (los falsos positivos eran polvo); recall 45,8 % → 37,3 %. El
recall mezcla motor y datos: 23 de 173 wallets etiquetadas ya no están en el mapa de hoy, y en 1003 seis
historiales no respondieron a tiempo. Detalle en `docs/backend/labels/README.md`. El script ahora
reconoce las claves de nodo alargadas para direcciones imitadoras (hardening-3).
## Sesión 2026-11-13 · hardening-3 (rama `api/hardening-3`)

El arnés de etiquetas (`api/labels`) encontró direcciones de *address poisoning* en 5 de los 10 tokens:
direcciones hechas para compartir los primeros y últimos 4 caracteres con una wallet real. El mapa de
holders usaba esa forma corta como clave de nodo (`presenters/holders.ts`): si las dos aparecían en un
caso, una pisaba a la otra sin aviso y sus vínculos quedaban pegados a la wallet equivocada. En los mapas
guardados de la fase 3 no pasó, porque las imitadoras no estaban entre los holders mostrados, pero
alcanza con que tengan algo del token.

Ahora `distinctShorts` (`format/index.ts`) alarga la forma, un carácter por lado, solo en las
direcciones que colisionan, hasta que se distinguen. Se usa en claves de nodo, etiquetas, títulos de
links y listas de grupos del módulo. Sin colisiones la salida es idéntica, así que GRAIN y la paridad no
cambian, y el contrato tampoco: las claves de nodo son texto libre.

**Limitación que sigue.** Los textos que arma el motor (por ejemplo, el `reason` de un link) y los demás
módulos siguen usando 4…4. Se sigue sabiendo qué link es de quién, porque `from` y `to` ya son claves
distintas, pero el texto puede nombrar igual a dos wallets. La solución completa es C01 (direcciones
completas al lado de las cortas), que sigue sin aprobar.

Test: `test/adversarial/poisoning.test.ts`, GRAIN con una imitadora de w2 con el 3 % del supply. Con el
código anterior el mapa tenía un nodo de menos. `pnpm verify`: 1 corrida, verde (543 tests). En una
corrida previa de la suite completa, `parity.test.ts > getCase` falló con la máquina cargada (load 9,7)
y pasó solo y en `verify`: es la lentitud del mock que ya figura en la etapa de producción.

## Sesión 2026-11-13 · el front conectado a la API real (rama `ux/end-to-end`)

Pedido: "dejar listo para que la UX no tenga fricciones", sobre el front en React y con uso real de punta a
punta. La rama une `api/hardening-3` y `web/react` (sin conflictos: las ramas de la API no tocan `web/`).
`web/js/data.js` y `web/js/mock-api.js` no se editaron.

| Fricción | Qué cambió |
| --- | --- |
| Para probar había que levantar cuatro cosas | `scripts/dev.sh`: Postgres, Redis, la API y la web con recarga, en http://127.0.0.1:5180. La web hace de proxy de `/api`, así que página y API comparten origen (cookie `SameSite=Lax` y CSRF sin configurar nada). `DATA_MODE=live` para tokens reales |
| El front solo hablaba con el mock | `src/contract.js` elige al cargar: la API real (`api/clients/http-api.js`) si hay una configurada, el mock si no. El mismo build sirve para las dos |
| Siempre mostraba el caso 0142 | El id de caso viene de `POST /cases` o de `?case=` en la URL, y queda en la URL. Un caso que no existe dice que no existe y ofrece volver al demo |
| La evidencia de un vínculo salía del fixture | Se lee por la API (`GET /cases/{id}/evidence/{e}`) |
| Una respuesta rota dejaba la página en blanco | Error boundary por módulo, y cada llamada que falla es un mensaje (snapshots, share, watches, wallet) |
| Gaps escondidos | Los módulos que no listan sus gaps muestran "Still to check"; un parcial sin lista manda al resumen; `failed` ya no promete que "se abre solo" |
| El mapa aplanaba los niveles | Cada vínculo dice su nivel (fact, indication, hypothesis, weak) y la línea cambia de forma |
| Texto fijo del 0142 | Título, contadores, pie, píldora "Demo/Live data", fecha de lectura y botón de vigilar salen del caso abierto; el texto de mockup queda solo en el demo |
| Pedir un token nuevo en live | Botón de wallet (Phantom, Solflare, Backpack: firma un mensaje, nunca una transacción); si el pedido responde `unauthenticated`, "Connect wallet and continue" firma y reintenta. La cola muestra el lugar en la fila |

**Tests.** Web: 23 (15 de antes, sin cambios, más 8 nuevos contra una API real simulada: id de caso nuevo,
`?case=`, caso inexistente, evidencia por la API, niveles, error boundary, gaps abiertos, wallet). Backend:
`pnpm verify` verde (543) y el e2e en navegador (3) contra el build de React, con markup idéntico entre mock y
API. Cambió el e2e por el cambio de front, no para pasar: ya no inspecciona la variable global `api` (el
build de React no la expone) y comprueba en su lugar que los pedidos van a la API; las diferencias de GRAIN
se aplican con un hook antes de que la página dibuje, en vez de agregarlas a `data.js`. CI nuevo: `web.yml`
corre los tests de la web, el build y falla si `web/dist` no es lo que el código construye.

**Probado a mano** con `scripts/dev.sh`, en un navegador real: en demo, el caso, un vínculo y su evidencia,
una nota (escritura con CSRF por el proxy) y un rearmado; en live sobre `threadline_labels`, el caso 1017 en
los nueve módulos, sin errores en la consola y sin gastar créditos (solo lecturas).

**Lo que sigue abierto.** El pago (ADR 0027, sin aprobar). Los textos que arma el motor siguen con 4…4 (C01).
Las dos hipótesis de `data.js` con frases prohibidas siguen en el modo mock. El clásico (`web/js/*` salvo el
contrato) ya no existe en esta rama.

## Sesión 2026-11-16 · publicación por túnel (rama `ops/tunnel`)

Pedido: empaquetar Threadline para publicarlo por un túnel de Cloudflare, con una cuenta admin sin límites
para probar contratos. Decisiones de la autoridad técnica: túnel rápido (URL al azar), los visitantes pueden
pedir análisis gratis con las reglas de la semana gratis, y el admin conserva el tope diario de créditos.

- `deploy/tunnel/`: `docker-compose.yml` (Postgres, Redis, la API en live con workers, nginx con la web y
  `/api` en un origen, `cloudflared` 2026.10.7) y `nginx.conf`; `scripts/tunnel.sh` y `pnpm tunnel`,
  `tunnel:url`, `tunnel:logs`, `tunnel:stop`. Guía en `deploy/tunnel/README.md`.
- API: `ADMIN_WALLETS`; el admin entra por `admitAdmin` (sin cupo ni historial), rearma sin esperar y no
  pasa por los límites por usuario. `AUTH_DOMAIN=auto` y escrituras del mismo origen aceptadas, para una URL
  que cambia. ADR 0028.
- Probado de verdad: con el túnel levantado en modo demo (datos ficticios, key falsa), un navegador real
  contra la URL pública abrió el caso, un vínculo y su evidencia, guardó una nota (cookie `Secure` y `Lax`,
  CSRF y mismo origen a través del túnel) y el mensaje de la wallet nombró el dominio del túnel. Después se
  apagó. En modo live no se levantó: necesita la wallet admin del usuario.
- Arreglado en el camino: `scripts/tunnel.sh` terminaba en silencio mientras esperaba la URL (`grep` sin
  resultado con `pipefail` y `set -e`).

## Sesión 2026-11-17 · revisión de PRs (#2 y #3, de Thiago)

Pedido: revisar los PRs abiertos y mergear lo que esté bien.

- #2 (`fix/windows-dev`): mergeado. El plugin de Vite compara rutas normalizadas y `scripts/dev.sh` deja
  `VITE_API_URL=/api` fuera de la conversión de rutas de Git Bash. Sin efecto en macOS ni Linux.
- #3 (`feat/landing-gate`): el sitio abre en un gate (conectar wallet o abrir el caso de ejemplo) antes del
  case file. El CI fallaba por dos cosas, arregladas en la rama: `web/dist/index.html` venía con fin de línea
  de Windows (rebuild en LF, mismos assets) y los tres tests de `src/e2e/main-flow.e2e.ts` esperaban el case
  file de entrada. Ahora pasan el gate como un lector sin wallet, también después del reload. Ningún assert
  cambió; se sumó uno (con API, el gate ofrece primero conectar la wallet).
- Probado: en local `pnpm --dir web verify` (34 tests), `pnpm test:e2e` (3), typecheck y lint; en CI
  `verify`, `e2e` y `web` en verde. El gate, mirado en Chromium a 1440×900 y 375×812: sin scroll
  horizontal y con el botón en la primera pantalla.

Lo que quedó abierto:

- `docs/signals/prompt.md` (llega con #3) pide `GET /cases/{id}/signals` (C26), una timeline unificada y
  señales de launches bundleados. Es un pedido, no un cambio aprobado: antes de implementar va a
  `contract-changes.md` y a un ADR.
- Sin wallet, un reload vuelve al gate (solo lo saltean una sesión firmada, `?case=` o un `#módulo`). Es
  decisión de Thiago; si molesta, se puede recordar la entrada durante la sesión del navegador.
- Un `web/dist` armado en Windows puede volver a romper el chequeo del CI. Un `.gitattributes` con `eol=lf`
  para `web/` lo evita.
- Sin probar: el login con Phantom real en `DATA_MODE=live` (pendiente en el PR).

## Sesión 2026-11-17 · auditoría de producto y etapa 1 (confianza)

Pedido: auditar la interfaz, el recorrido (qué hace que alguien se vaya o se quede) y si Threadline es más que
un wrapper de Helius. Tres auditores en paralelo; hallazgos consolidados y verificados en
`docs/backend/research/auditoria-producto-2026-11-17.md`. La autoridad técnica decidió tres etapas
(confianza, recorrido e interfaz, foso), el gate con el contrato primero y medición con eventos propios.

Etapa 0:

- `RAW_RETENTION_DAYS=180` en `api/.env` (no se commitea): los raws de la fase 3 se iban a borrar alrededor
  del 2026-12-13 y son lo que rellena la memoria entre casos sin créditos. El túnel lo toma al reiniciarse.
- Excepción de territorio registrada en `api/CLAUDE.md`: `web/` se edita para las tres etapas.

Etapa 1, rama `feat/stage1-trust` (contrato 1.4.0, publicado; C27 a C30 aprobados por la autoridad técnica):

- **C27, share real.** En live, `link` es `<sitio>/?case={id}&view=findings` (`http/site.ts`, el mismo
  sitio que nombra el mensaje de la wallet). La web abre `?view=findings` en la vista compartida, sin gate.
  El PDF imprime el link del caso en la portada y en cada pie. `index.html` suma `og:*`/`twitter:*`; nginx
  del túnel agrega `og:image` y `og:url` absolutos (`web/public/og.png`).
- **Casos guardados en live.** `cases` entra en `LIVE_MODULES`. Lee de las lecturas compartidas de holders
  y social (sin créditos extra): el snapshot congela holders, market cap, grupos y saldo del deployer, no
  `{}`. La lista de casos del usuario sigue vacía y la web lo dice.
- **Watcher en el túnel.** Servicio `watcher` (perfil `watch`) que `scripts/tunnel.sh` levanta cuando ya hay
  URL, con un secreto generado en ese arranque; nginx publica solo `/hooks/webhooks/helius`. Arreglado en el
  camino: `syncWebhook` solo editaba el webhook cuando cambiaban las direcciones, así que con una URL nueva
  Helius seguía mandando a la vieja. Ahora guarda un hash de URL y secreto y edita si cambian.
- **C28, `eligible`** en `/auth/verify` y `/auth/me` (live). `walletEligible` pasa a `auth/eligibility.ts`,
  compartido con `POST /cases`. La web ya no promete "1 free analysis" a una wallet sin historial ni con la
  semana agotada (`GET /queue`), y relee `me` después de analizar.
- **C29, `daily_limit_reached`** (503 + `Retry-After` hasta las 00:00 UTC) en dos casos:
  - el tope del día ya está gastado: se chequea antes del chequeo del mint, del historial y del cupo;
  - el tope rechaza una de esas lecturas: el error del proveedor dice que fue el tope del día
    (`ProviderError.scope`, `isDayCapRefusal`).

  El primer diseño rechazaba cuando no alcanzaba para un armado completo. Con el tope del test adversarial
  de inundación (20 créditos) frenaba todo en la puerta, y ese test, que no se toca, exige que el tope lo
  haga cumplir la capa de proveedores. Por eso se cambió el código y no el test.
- **C30, `refresh {state, next_at}`** en `POST /cases` con `no-cache`; `rebuildCase` en `http-api.js`; botón
  "Read this case again" en un módulo `failed` (pide la wallet si hace falta y dice desde cuándo se puede).
- **Cobertura visible.** Más de 20 holders dejan un gap abierto en holders con cuántos quedaron afuera y qué
  % del supply tienen (`beyondTopHolders`); el módulo sigue `ready`.
- **Salidas.** `errorAction` (`web/src/lib/errors.js`): "Try again" para fallas pasajeras, nada para las que
  no se arreglan reintentando. "Open the example case" abre `?case=0142` en vez del gate. En un caso real,
  las rutas de la API quedan en `data-route` y no en pantalla. El caso de ejemplo las sigue mostrando, porque
  enseña el contrato, y así la e2e que exige el mismo markup con el mock y con la API sigue igual.
- **Medido:** `finding.sibling_launcher` dispara en GRAIN y en 0 de los 20 casos live de
  `threadline_labels` (anotado en `engine.md`, "Límites conocidos").

Tests que cambiaron, y por qué:

- `http/live.test.ts`: "saved cases… partial" pasa a "saved cases shows this token's own values, which a
  snapshot freezes": el módulo ahora es live a propósito. En "Helius down", el filtro de llamadas deja
  afuera el chequeo del mint por no tener caso (`caseId`), no por su módulo, porque ahora `cases` también
  lee la chain.
- `web/test/live.test.jsx` y `src/e2e/main-flow.e2e.ts`: los helpers que esperan un módulo leen la ruta de
  `data-route`, porque un caso real ya no la muestra. La comprobación es la misma.
- `web/test/live.test.jsx`: "Open the demo case" pasa a "Open the example case" con `?case=0142`.

Tests nuevos: `http/access-live.test.ts` (C28, C29, C30), `http/site.test.ts`, `live/coverage.test.ts`, el
webhook que se mueve en `watch/watch.test.ts`, share y casos guardados en `http/live.test.ts`;
`web/test/errors.test.js`; y en `live.test.jsx`: link compartido, elegibilidad, cupo, reintento, errores y
rutas ocultas. `report.test.js`: el link en el PDF.

Lo que quedó abierto:

- El gap propio para "fondeo leído de las primeras transacciones" queda sin escribir hasta confirmar qué
  dice hoy el motor (`engine.md`).
- `parity.test.ts › getCase answers like the mock` corta por tiempo (10 s) cuando la máquina está cargada.
  Solo pasa. Es preexistente.
- Etapas 2 y 3, según el plan.

## Sesión 2026-11-17 · etapa 2 (recorrido e interfaz)

PR #4 (etapa 1) mergeado con CI en verde. Un job falló una vez en `src/live/social.test.ts` ("an archive that
hangs…"), un test de tiempo que este trabajo no toca, y pasó al relanzarlo. La autoridad técnica fijó que lo
técnico no se consulta con Thiago (`api/CLAUDE.md`, `contract-changes.md`).

Rama `feat/stage2-funnel`, contrato 1.5.0 (publicado; C31 y C32 aprobados por la autoridad técnica; ADR 0030
y 0031 aceptados):

- **C31, `GET /recent-cases`**: casos públicos (último armado terminado con `session_id` null), los más
  nuevos primero, con nombre y símbolo como texto de terceros. Se sacan los caracteres de control y se
  cortan a 40. Postgres no puede extraer un `\u0000` de una columna `json`: el nombre se lee en JS, si no
  un solo token tumbaba el listado. Lo cubre un test adversarial.
- **C32, `POST /events`**: eventos anónimos del embudo (lista cerrada de 18 nombres, props chicas, visit id al
  azar por carga). `COOKIELESS_WRITES` en `session.ts`: no lee ni pone cookie y no pide CSRF, pero pasa por el
  límite por IP y la guardia de origen (`SESSIONLESS` los salteaba). Tabla `events` (migración 0010), purga a
  los 90 días, lectura en `GET /internal/events/funnel` con el token de admin.
- **Gate con el contrato primero** (ADR 0031):
  - dice qué es ("Solana · pump.fun · research, not trading", el copy de la variante 2 del mockup);
  - el campo del contrato abre un caso ya armado sin wallet y la pide solo para uno nuevo
    (`hooks/useInvestigate.js`);
  - "[ see an example case ]" es un botón visible y "or connect a wallet first" queda como link;
  - el CTA ya no espera la animación de la marca;
  - casos recientes, cupo de la semana gratis;
  - "Spot the cluster" se mudó al gate.
- **Llegar al caso**: el ejemplo y `?case=` bajan directo al caso; el escritorio ofrece volver al último caso
  real abierto (`tl-case` en `localStorage`, solo comodidad).
- **Mobile**:
  - sin wallet en un teléfono, links para reabrir la página dentro de Phantom o Solflare, con `?mint=` para
    seguir;
  - el mapa de holders se reemplaza por la lista de vínculos a ≤560 px;
  - barra del caso compacta;
  - e2e nueva a 375 px: sin scroll horizontal y con el campo y el ejemplo en la primera pantalla.
- **Vista simple** (`components/CaseSimple.jsx`, `lib/signals.js`), arriba del case file:
  - qué llama la atención, qué da tranquilidad y qué no se pudo chequear. Sale de los chequeos de seguridad
    por su estado, de los grupos vinculados con ≥10 % del supply y de los gaps abiertos; el puntaje de
    terceros nunca es señal;
  - los hallazgos del resumen van con su nivel;
  - mapa de holders y timeline en pestañas;
  - los conteos son rótulos chicos, no un número grande.

  Cuando exista C26 (etapa 3) usa `api.getSignals`.
- **Accesibilidad**:
  - `--dim` pasa a 4,9:1 y los bordes de controles a `--edge`, con 3,3:1;
  - foco visible en los campos;
  - evidencia con unos 32 px tocables;
  - `detected` y `context` llevan marca propia;
  - `aria-live` solo en una línea que dice qué módulo abrió y en el titular del BuildLog, no en el reloj;
  - drawer de evidencia con estados de carga y error.
- **Movimiento**:
  - el spinner es local del menú de módulos (antes re-renderizaba la App cada 140 ms);
  - `buildlog-move` respeta reduced motion;
  - el tour aparece solo en el ejemplo, como botón ghost, y arranca muteado.
- **Fuente**: JetBrains Mono carga sin bloquear el primer render.

Tests que cambiaron por decisión de producto, con su porqué:

- `web/test/app.test.jsx` y `live.test.jsx` entran por `#enter-example` y `#gate-connect`, porque `#gate-enter`
  ya no existe: el gate pide el contrato primero.
- "Spot the cluster" se juega en el gate.
- El drawer abre al instante con "Reading the evidence…", así que el test y la e2e esperan la cita.
- `src/e2e/main-flow.e2e.ts`: `enterExample` usa el gate nuevo.

Tests nuevos:

- API: `recent-cases.test.ts`, `events.test.ts`, los adversariales `recent-names` y `events-flood`, y cinco más
  en `http-api.test.ts`.
- Web: `signals.test.js`, `track.test.js`, `wallet.test.js`, la vista simple en `app.test.jsx`, y en
  `live.test.jsx` el gate (contrato primero, wallet al pedir, deep links, casos recientes), el último caso y
  la ausencia de tour.
- e2e: la prueba a 375 px.

Verificado: `pnpm verify` en `api/` (607 tests, OpenAPI 1.5.0), en `web/` (64 tests y build) y
`pnpm test:e2e` (4).

Lo que quedó abierto:

- Link a Solscan y firma completa en el drawer: dependen de C02.
- El tour sigue avanzando solo con reduced motion; es un play explícito y se puede pausar.
- La forma de `fact`/`detected` es una marca de texto (`!`, `~`), no un rediseño del chip.

## Sesión 2026-11-17 · etapa 3, parte A (señales, ventana de lanzamiento, rearmado offline)

PR #5 (etapa 2) mergeado con CI en verde, con el fix del test inestable de social adentro. Causa:
`late()` comparaba contra el reloj de pared y el corte por tiempo usa un timer monotónico.

Rama `feat/stage3-moat`, contrato 1.6.0 (publicado; C26 aprobado; ADR 0029 y 0033 aceptados):

- **Rearmado offline** (`tools/replay-case.ts`, `pnpm cases:replay --case <id> | --all [--db <url>]`):
  reconstruye un caso live desde `raw_responses`, con un fetch que nunca sale a la red, TTLs de un siglo,
  ledgers propios y 0 créditos. Lo que no estaba guardado queda como gap. Es la base para rellenar la
  memoria entre casos (parte B). Reemplaza el armado actual de cada caso que toca.
- **C26, señales** (`signals/derive.ts`, `GET /cases/{id}/signals`):
  - reglas sobre el análisis del motor, calculadas con el resumen y guardadas en `module_results.signals`
    (migración 0011);
  - títulos con plantillas fijas bajo la política; el "por qué" es la frase del motor;
  - el puntaje de terceros y las hipótesis nunca son líneas;
  - gist de hasta tres líneas off, orden estable, hasta 15 líneas;
  - la web usa las de la API con el caso completo y deriva mientras tanto.
  - Detalle de GRAIN: el grupo sale `indication`, porque el motor lee como indicio dos de sus transferencias
    de token (`data.js` las muestra como hecho).
- **Ventana de lanzamiento v0** (`live/launch-window.ts`, ADR 0033): la página de la curva que ya se lee
  para el create se guarda como `launch_window`, sin pedidos nuevos. Tres reglas:
  - `finding.launch_cosigned` (fact);
  - `finding.launch_fee_payer` (fact);
  - `finding.launch_same_block` (indication, con la alternativa de un bot de sniping).

  En 9XUC: create en el slot 372193177, posición 432; nueve compradores en los dos slots siguientes y
  ninguno en el bloque del create; ninguna compra co-firmada ni pagada por el creador; página llena.

Tests nuevos:

- `signals/derive.test.ts` (10), `http/signals.test.ts` (3);
- `live/launch-window.test.ts` (9), `tools/replay-case.test.ts` (3);
- una variante de B con ventana en `engine/thresholds.test.ts`;
- el camino de la API en `web/test/live.test.jsx`.

Test que cambió: `thresholds.test.ts` cuenta 38 reglas (eran 35; se sumaron las tres de la ventana).

Verificado: `pnpm verify` en `api/` (635 tests, OpenAPI 1.6.0) y en `web/` (65), `pnpm test:e2e` (4).

Lo que quedó abierto:

- Parte B: memoria entre casos (ADR 0032, C33), con relleno por `cases:replay`.
- Ventana v1: segunda página y primer fondeo de compradores, a +10 créditos.
- Tip accounts de Jito: pendientes de revisar términos.

## Sesión 2026-11-17 · etapa 3, parte B (memoria entre casos)

PR #6 (etapa 3A) mergeado con CI en verde.

Rama `feat/stage3-memory` (ADR 0032 aceptado; sin cambio de contrato):

- **Tabla `address_observations`** (migración 0012): creador, quien fondeó al creador antes del create (por
  encima del mínimo de fondeo), miembros y fondeadores de grupos. Cada una con la transacción que lo muestra.
  Las cuentas etiquetadas no se guardan nunca.
- **Escritura y lectura.** Escritura al cerrar el resumen de un caso live. Lectura antes de cada análisis, para
  el creador, sus fondeadores y los 25 mayores holders, sin el propio caso.
- **`finding.seen_before` (fact)**, que cita la transacción del caso anterior:
  - lleva una evidencia de tipo `prior_case` con su propio texto;
  - aclara el sesgo de selección: cuenta solo los tokens que Threadline analizó;
  - en el caso en corto es la línea "Wallets of this case appear in earlier cases".
- **Las líneas del caso en corto** ahora suman el "por qué" del hallazgo a su texto.
- **Relleno**: `pnpm cases:replay --all` registra los casos que rearma.

Tests:

- nuevos: `store/memory-store.test.ts` (roles, nunca cuentas etiquetadas, idempotente, un caso no se recuerda
  a sí mismo) y `http/memory.test.ts` (live: el caso deja su creador; con un caso anterior del mismo creador,
  el resumen, las señales y la evidencia lo citan);
- cambió `engine/thresholds.test.ts`: una variante de B con observaciones previas, y la cuenta pasa a 39
  reglas.

Lo que quedó abierto:

- **Medido** sobre una copia de `threadline_labels` (borrada después):
  - `cases:replay --all` rearmó los 20 casos offline con 0 llamadas pagas;
  - la memoria quedó con 100 observaciones: 20 creadores, 53 fondeadores del creador, 23 miembros y 4
    fondeadores de grupos;
  - 1 dirección aparece en dos casos: fondeó a los creadores de SUNPERP y de mihao.

  Con 20 casos la memoria es chica: vale con volumen (precálculo de tokens graduados o en tendencia).
  La primera versión tomaba como fondeador a cualquier wallet que mandó SOL al creador: 61 para 20
  creadores, con riesgo de relacionar casos por un exchange sin etiqueta. Ahora es la otra punta de un link
  del motor.
- Rellenar la memoria real: `pnpm cases:replay --all` sobre la base que se use en producción. Reemplaza los
  armados actuales por rearmados offline equivalentes.
- Etiquetas derivadas y caché de la primera entrada de SOL de cada wallet (ADR 0032, "Consecuencias").

## Sesión 2026-11-17 · a producción

PR #7 (memoria) mergeado. Producción es el túnel de Cloudflare. El deploy de CI a OpenShift publica la imagen
en ghcr.io y no despliega nada: faltan `OPENSHIFT_SERVER` y `OPENSHIFT_TOKEN` en el entorno `production`.

El túnel se reinició desde `main`: corrieron las migraciones 0010 a 0012 y el watcher arrancó con la URL nueva.
La prueba de humo contra la URL pública encontró tres problemas, arreglados en `fix/production-smoke`:

- **Señales vacías.** Los casos armados antes de las señales responden sin líneas y con "We couldn't read
  enough…". La web ahora deriva las líneas cuando la API no trae ninguna. Los dos casos reales viejos se
  rearman offline para que tengan señales y entren a la memoria.
- **El ejemplo como token analizado.** La lista de recientes mostraba el caso ficticio 0142 (la base había
  corrido en modo demo). En live ya no se lista; tiene su propio botón.
- **Watcher.** Vigilaba los watches demo de GRAIN, sembrados en una sesión cuando el túnel corrió en modo demo.
  El mint ficticio no decodifica, y un error en un mint cortaba `pollClusters` para todos los demás. Ahora
  cada mint va aislado (se registra en el log y sigue). Sin direcciones vigiladas, el webhook se borra en
  lugar de editarse vacío. Los watches y alertas demo se limpian de la base de producción.

- **Armado colgado.** En la base de producción, un caso (`alzhodnqqzw5`) tenía tres módulos en `building`
  desde el día anterior: el proceso se cortó en medio del armado. La cola liberó el lugar al vencer el tiempo,
  pero nunca cerró los módulos, así que el caso mostraba "building" para siempre. Ahora la cola, al
  abandonar un armado vencido, cierra cada módulo pendiente como `failed` con un gap (`build_timeout`) que
  dice por qué (regla 4).

Tests nuevos:

- `queue.test.ts`: un armado que pasa su tiempo límite libera el lugar y cierra sus módulos con el gap;
- `watch.test.ts`: un mint que falla no frena a los otros; sin nada vigilado, el webhook se borra;
- `recent-cases.test.ts`: en live el ejemplo no se lista;
- `live.test.jsx`: sin líneas de la API, la web deriva.

Verificado: `pnpm verify` en `api/` (643) y en `web/` (66), `pnpm test:e2e` (4).

Producción, después de mergear #8 (túnel en `https://managing-spotlight-immediate-lawyers.trycloudflare.com`,
que se mantiene en los redeploys sin `tunnel:stop`):

- **Watches demo.** Se borraron los 4 watches y las 4 alertas de la sesión que recibió el contenido demo
  cuando el túnel corrió en modo demo. Las notas y el snapshot de esa sesión, privados e inertes, quedaron.
  Sin nada vigilado, el watcher borró el webhook de Helius que apuntaba a direcciones ficticias.
- **Rearmado.** Los dos casos reales se rearmaron offline (`cases:replay`, 0 créditos), probado antes sobre
  una copia de la base:
  - `1t4u23ao7xsz` ($mihao) quedó igual, ahora con señales;
  - `alzhodnqqzw5` ($FUD) estaba colgado desde el día anterior y ahora tiene todos sus módulos cerrados.
    Con datos reales, la ventana de lanzamiento detectó compradores en el bloque de la creación.

  La memoria quedó con 6 observaciones.
- **Script del túnel.** `scripts/tunnel.sh` rearmaba los servicios del perfil por defecto, pero levantaba el
  watcher (perfil `watch`) sin `--build`, con su imagen vieja. Ahora lo construye.
- **Sin hacer: OpenShift.** El deploy de CI sigue sin cluster. Para activarlo hacen falta `OPENSHIFT_SERVER` y
  `OPENSHIFT_TOKEN` en el entorno `production` de GitHub, y el Secret de `api/deploy/` con valores.

## Sesión 2026-11-17 · links a Solscan (C02 para transacciones)

Se probó la key de Solscan (`SOLSCAN_API_KEY`, plan Free Level 1):

- la API REST responde 401 en todos los endpoints de cuentas, tokens, transacciones y mercados;
- el MCP público expone solo estadísticas de toda la red;
- los términos limitan Free y Lite a uso personal o de investigación;
- las etiquetas de cuentas piden Level 2 (US$199 por mes), y guardar sus datos necesita una licencia aparte;
- sus páginas no se pueden embeber: mandan `X-Frame-Options: SAMEORIGIN` y un challenge de Cloudflare.

No se integró la API. En su lugar:

- **API (1.7.0).** El detalle de evidencia devuelve las firmas completas de las transacciones (`signatures`),
  guardadas en `evidence.signatures` (migración 0013). Una fila guardada antes se completa al rearmar.
- **Web.** El drawer muestra "Verify it yourself" con un link a Solscan por firma, y el overview linkea el
  token. Ninguno de los dos aparece en el caso de ejemplo, que es ficticio.
- **Tests.** `http/live.test.ts` (firmas completas, la corta en `ref` es una de ellas) y `web/test/live.test.jsx`
  (links en un caso real, ninguno en el ejemplo).

## Sesión 2026-11-18 · el producto se llama Sniffer (ADR 0034)

La autoridad técnica pidió migrar todo a "Sniffer".

- **API (contrato 1.7.1, sin cambio de forma).** Cambian el título del OpenAPI y estos textos:
  - el mensaje para firmar;
  - la nota del resumen, demo y live;
  - el hallazgo y la evidencia de la memoria entre casos;
  - el link de ejemplo, que pasa a `sniffer.example`.

  La regla de texto contra un puntaje propio ahora mira `sniffer`. También cambian los nombres de paquete y la
  documentación vigente.
- **Lo que no cambia.** Se quedan los identificadores del deploy: `THREADLINE_*`, la base, la cola, las
  métricas, los logs, la imagen y los manifests. Los registros fechados también quedan como están.
- **Abierto: las piezas de video, las cards y los logos exportados** (`src/`, `films/`, `cards/`, `out/`).
  Siguen con la marca vieja hasta que se dibuje en ellas el logotipo nuevo y se vuelvan a exportar.

## Sesión 2026-11-18 · las wallets se copian enteras (C01, el mapa `addresses`)

La autoridad técnica aprobó la parte del mapa de C01: cada payload de módulo suma `addresses`, cada forma corta
que muestra con su dirección completa (OpenAPI 1.8.0, aditiva). Se calcula en un solo lugar
(`presenters/addresses.ts`, llamado desde `presentWith`): todas las direcciones base58 de los facts del caso,
sus formas distintas (`distinctShorts`), y solo las que el payload muestra. Una forma que comparten dos
direcciones (poisoning) nunca aparece. `web/js/data.js` suma los mismos mapas para el caso 0142, así que la
paridad mock/API y la reconstrucción del motor siguen comparando campo por campo. La web junta los mapas de los
módulos leídos y vuelve copiable cada forma corta (texto, mapa de holders, cajón de evidencia).

**Verificado.** `src/presenters`, `src/contract`, `src/http/parity.test.ts`, `src/engine/grain-reconstruction.test.ts`
y `src/clients`: 105 tests, verdes, más 3 nuevos (`presenters/addresses.test.ts`). `pnpm openapi:check`: 1.8.0,
aditiva desde 1.7.0.

**Abierto.** `pnpm verify` no quedó verde en esta sesión por trabajo de otra sesión que está a medias en el
mismo árbol: `tsc` falla en `src/http/auth.ts` y `api-service.ts` (eligibility) y 26 tests de casos live caen en
`createLiveCase` (`this.rt.ipKeys` sin cablear). Ninguno toca el mapa. 1.8.0 no se publicó
(`openapi:publish`). Los campos por objeto de C01 (`address`, `from_address`, …) siguen sin aprobar.

## Sesión 2026-11-18 · la semana gratis contra muchas wallets (ADR 0035)

La autoridad técnica pidió frenar a quien arma muchas wallets para llevarse el cupo gratis. Contar solo por IP deja
afuera a quien comparte IP sin culpa (VPN, redes móviles), así que la decisión es la antigüedad de la wallet como
barrera y la IP como red secundaria, con tope holgado.

- **Antigüedad.** Con `FREE_WALLET_FIRST_TX_BEFORE`, la primera transacción de la wallet tiene que ser anterior
  al inicio de la semana.
  - El chequeo lee la firma más vieja en lugar de la más nueva, al mismo costo (10 créditos).
  - La fecha queda en `users.first_tx_at` y no se vuelve a leer.
  - Una wallet posterior recibe `wallet_not_eligible` con la fecha, y `eligible: false` en `/auth/me`.
- **Tope por conexión.** `FREE_PER_IP` (3) cuenta los gratis por IPv4, o por `/64` si es IPv6, bajo el lock de
  admisión. Pasado el tope responde `free_analysis_used` con un mensaje que sugiere probar sin VPN y dice
  "connection", no "network". La IP no se guarda: `analysis_queue.ip_key` es un HMAC con una clave propia
  (`server_keys`). Las wallets admin no cuentan.
- **Contrato 1.8.1, sin cambio de forma:** solo cambian mensajes. Migración `0014_free_anti_sybil`. El configmap
  trae las dos variables y la web dice que hace falta una transacción anterior a la semana gratis.
- **Tests.** `http/anti-sybil.test.ts` (11) y `test/adversarial/sybil-wallets.test.ts`: 20 wallets desde una IPv4
  y rotando dentro de un `/64` se llevan 3 + 3 lugares, todos con wallets preparadas antes. El harness arranca con
  `FREE_PER_IP=0`, como `RATE_LIMITS`, porque todos los clientes son 127.0.0.1. Ningún test existente se tocó.

**Verificado.** `pnpm verify` en verde (659 tests, OpenAPI 1.8.1 aditiva desde 1.7.0). `web`: `pnpm test`
(113) y `pnpm build`.

**Abierto.**
- Poner `FREE_WALLET_FIRST_TX_BEFORE` con la fecha real del lanzamiento: hoy el configmap trae 2026-12-01.
- `docs/tokenomics.md` (de Thiago) sigue diciendo "una transacción previa".
- Siguiente etapa: el fondeador común entre wallets que piden gratis.
- 1.8.1 no se publicó (`openapi:publish`).

## Sesión 2026-11-25 · cualquier token de Solana (ADR 0036)

La autoridad técnica pidió que Sniffer sea un buscador universal. Disparador: `4WSZ…nmeta` ("Final", $FINAL, creado
por el launchpad de MetaDAO). `POST /cases` lo aceptaba y consumía el análisis gratis, pero los nueve módulos
respondían "Not a pump.fun coin".

- **Lectura del token.** Sin bonding curve, `readToken` ya no corta con `not_pump`. Busca la transacción que
  inicializó el mint entre sus primeras 10 (`initializesMint`, misma llamada y costo que la página de la curva).
  - `creator` es quien firmó y pagó esa transacción.
  - `launchpad` sale del programa que corrió ahí (`src/live/launchpads.ts`): pump.fun, Raydium LaunchLab,
    Meteora DBC, Moonshot, MetaDAO v0.7; `null` si ninguno.
  - Curva, migración, ventana de lanzamiento y burn del LP quedan en `null`, con un gap abierto
    (`not_queried`) en overview y security.
  - Esa transacción es de tipo `create` en `toTransactionFact`, así que se puede citar como evidencia.
- **Facts.** `launchpad` pasa a texto o `null` y `bonding_curve` admite `null`. No cambia el contrato
  (OpenAPI sin cambios).
- **Presenters y señales.**
  - Chips con el launchpad. La fila Launchpad lo cita en la creación.
  - La nota del deployer dice que es quien pagó y que un launchpad que paga por sus usuarios aparece en su lugar.
  - La evidencia de la creación dice "mint creation" si no hay launchpad.
  - La señal "Still on pump.fun's curve" sale solo con curva.
  - Una creación anterior del deployer siempre se rotula pump.fun.
  - `finding.seen_before` dice "every token on Solana".
- **Tests.** `src/live/universal.test.ts` (5) sobre respuestas reales grabadas
  (`fixtures/4WSZ-metadao-creation.json`, 2 pedidos, sin key). Cubre la creación encontrada, el token leído,
  el gap en overview y security (no en holders), el overview presentado (chips, Launchpad citado, deployer,
  gap) y la ausencia de la señal de curva. Ningún test existente se tocó.

**Verificado.** `pnpm verify` en verde (664 tests, 5 nuevos; OpenAPI 1.8.1 sin cambios).

**Abierto.**
- No corrí un armado live completo de un token que no es de pump.fun. Holders, deployer, traza y social
  quedaron cubiertos por el código compartido con pump.fun, no por una grabación de este mint.
- El stack del túnel corre la imagen anterior: hay que reconstruirlo para que tome el cambio.
- El placeholder del front ("pump.fun mints end in pump") y el PRD ("No entra: otros launchpads") son de Thiago.
- Leer la mecánica propia de cada launchpad (curvas de LaunchLab y DBC, presales de MetaDAO) queda para cuando
  haga falta.

## Sesión 2026-12-02 · la trayectoria de los lanzamientos, con CoinGecko (ADR 0037)

Es la feature para la hackatón Long Tail (CoinGecko + Superteam, track Analytics, cierre 2026-12-15). Rama
`feat/launch-track-record`, en la copia pública `MzzuMrz/sniffer`, apilada sobre `feat/universal-tokens`.
Llena un hueco que el módulo 04 ya mostraba: `peak` siempre en "not read" y el gap "no source of past prices".

- **Términos.** Términos de la API de CoinGecko (5 Sept 2025) leídos y anotados en ADR 0020. Se cierra la
  pregunta #47. Se cumplen así:
  - Respuestas crudas a 24 h (`COINGECKO_RAW_RETENTION_HOURS`, en `Retention`).
  - Atribución junto al dato.
  - Apagado por defecto (`COINGECKO_ENABLED`). Encendido sin key, no arranca.
- **Proveedor y lector.** `src/providers/coingecko.ts` lee `pools/multi`, `tokens/{mint}/pools` y
  `pools/{pool}/ohlcv/day`. La key viaja en header y la query es determinista. `src/live/launch-market.ts`:
  - Deriva la curva y el pool de PumpSwap. A los demás tokens les busca hasta 3 pools.
  - Lee el supply de la cadena: 1 crédito por hasta 100 mints.
  - Une las velas por día.
  - Calcula el pico, el valor actual y el último día activo (volumen de al menos 1 % del día de más volumen).
- **Facts.** `LaunchFact.activity` es opcional. `peak_market_cap_usd` y `market_cap_usd` salen de CoinGecko,
  una fuente por fila. El token del caso emite `peak_market_cap_usd` con su día. Se quita el gap fijo del pico.
- **Motor.**
  - `finding.launch_outcomes` (indication, deployer, en el resumen).
  - Umbrales `launchFadeDays` (7) y `launchFadeMinShare` (50 %), documentados en `engine.md`.
  - Señal "Most of the creator's earlier launches stopped trading soon after launch".
  - El conteo vive en `src/engine/launch-outcomes.ts`, compartido con el presenter.
- **Contrato C33 (1.9.0, publicada).** `launches[].active` es opcional. El Profile suma dos filas `kv`. La nota
  del pico en el overview nombra a CoinGecko cuando viene de ahí. `meta.sources` incluye `coingecko`.
- **Front.**
  - "Powered by CoinGecko" con link en la línea de fuentes del módulo.
  - El PDF suma `active` en cada lanzamiento y la atribución en 10 pt.
  - `web/dist` reconstruido.
- **Tests.**
  - `src/live/launch-market.test.ts` (10), sobre respuestas reales grabadas (`fixtures/coingecko-launch-markets.json`,
    8 pedidos, sin key; picos contrastados con `meme-autopsy`).
  - `src/engine/launch-outcomes.test.ts` (11): umbrales en su borde, redacción, sin palabras de veredicto,
    presenter.
  - Extendidos `sources-off` (CoinGecko apagado, y encendido sin key no arranca), `retention` (24 h) y
    `thresholds` (40 reglas).

**Verificado.**
- `pnpm verify` en verde (691 tests).
- `pnpm test:e2e` en verde (4).
- En vivo con la key, dos casos:
  - Desk (`27TZ…`): 6 llamadas a CoinGecko.
  - Pockyify (`GTPV…`): deployer con 20 lanzamientos anteriores. 26 llamadas. El finding dice "In 17 of its 20
    earlier launches … faded within 7 days".
- `replayCase` del segundo caso: 88 respuestas servidas, 0 faltantes, 0 pagadas.

**Abierto.**
- El demo (caso 0142) no muestra la feature: sus cifras no serían de CoinGecko, y la paridad con `data.js` se mantiene.
- Si DexScreener no lista pool, el market cap actual del token del caso sigue en "not read", aunque CoinGecko
  lo tenga. Usarlo como respaldo mezclaría fuentes en la fila del overview; no lo decidí.
- Pasadas las 24 h, un rearmado ya no encuentra las respuestas crudas de CoinGecko (ADR 0037).
- Los 2 tests de la web que fallan (`app.test.jsx` "draws every key…" y `live.test.jsx` "says how many free
  analyses…") ya fallaban antes de este cambio.
- Para la entrega: capturas, video de hasta 3 min, mergear PR #1 y luego este, y producción con
  `COINGECKO_ENABLED=true` hasta el 2026-12-31.

## Sesión 2026-12-02 · todo a `main`, estable (PRs #1, #2 y #3 de `MzzuMrz/sniffer`)

Antes de mergear se pasó todo a nivel producción: una revisión independiente de los dos PRs y la batería
completa sobre el árbol que queda en `main`. `main` no pasaba sus propios tests; ahora sí.

- **PR #3, `main` en verde.**
  - Web: 2 de 114 tests fallaban en `main` desde el 2026-11-18. "No tour" sacó la tecla `t`, y "la dirección
    pelada es la home" hizo que una sesión previa ya no saltee el gate. Los tests siguen ahora al código; no se
    aflojó ninguna aserción.
  - `BuildStore.setStatus` dejaba volver un módulo de `failed` a `building`. Pasaba cuando un job arrancaba
    después de que la cola cerrara el build por tiempo, y el módulo además leía su fuente con el slot ya libre.
    Ahora un módulo terminado queda como terminó, y el runner no lee nada (`build-store.test.ts`, que falla
    sin el fix).
  - Dos carreras de `parity.test.ts`, que bajo carga fallaban una de cada tres corridas.
- **PR #1 (ADR 0036).** Un mint Token-2022 sin la extensión de metadata lee su cuenta Metaplex. Antes tomaba
  como símbolo las 4 primeras letras del mint y security decía "no metadata found".
- **PR #2 (ADR 0037).**
  - La key de CoinGecko rechazada (401/403; la de la hackatón vence el 2026-12-31) deja un gap `not_queried`,
    como apagada, y no se le pide nada más. Antes, cada caso quedaba `partial` con "se reintenta". Es lo que
    el ADR ya prometía.
  - Un 404 de `tokens/pools` es "no lista pool" (gap abierto), no una falla.
  - Montos desde 1e21: `toFixed` escribía exponente y el módulo entero fallaba (regla 4). Ahora van en
    dólares enteros.
  - La señal dice "At least half" (se dispara al 50 %), no "Most".
  - `.env.example` sin claves vacías: una vacía no arranca la API.
  - El job de la imagen también busca la key de CoinGecko.

**Verificado** sobre `main` + #3 + #1 + #2, mergeados como lo hace GitHub:
- `pnpm verify` en `api/`: 699 tests.
- `pnpm test` en `web/`: 114 tests. `web/dist` es lo que genera el código fuente.
- `pnpm test:e2e`: 4 tests.
- La imagen (`docker build -f api/Dockerfile .`) corre como UID aleatorio y responde health, ready, el caso 0142
  y métricas. Logs JSON sin secretos; sin `.env` ni keys en la imagen ni en sus capas.
- El estado intermedio (`main` + #3 + #1): `pnpm verify` con 667 tests.

**Abierto.**
- En `MzzuMrz/sniffer` GitHub Actions está habilitado pero no corrió nunca (0 runs). La verificación fue local.
- Los commits de #2 estaban con un email personal en una copia pública; se reescribieron al noreply antes del
  merge. El repo local usa el noreply.
- `akathiago/threadline` no tiene todavía ni ADR 0036 ni ADR 0037 ni estos fixes.
- El worktree `meme-autopsy` (2026-11-25) no es un PR ni parte del producto: queda afuera.
- Entrega de la hackatón: capturas, video, y producción con `COINGECKO_ENABLED=true` hasta el 2026-12-31.

## Sesión 2026-12-03 · supervivencia por launchpad (ADR 0038), mini-gráficos (C35) y deploy (ADR 0039)

Rama `feat/launch-survival`, sin commitear. Es el plan para la hackatón Long Tail que aprobó la autoridad técnica.

**Spike** (`research/notes/launch-survival-spike.md`). Megafilter solo no alcanza:
- deja afuera los tokens que nunca operaron (cubre el 94,7 % de los creates de una hora);
- después de unos días ya no devuelve pools viejos.

Por eso pump.fun se cuenta en cadena, desde la mint authority, y los demás launchpads se capturan mientras son jóvenes.

**Backend:**
- **Tablas** `study_*`, migración 0015. Las fotos son append-only, con trigger.
- **Pipeline** `api/src/study/`:
  - conteo por hora desde `STUDY_FROM`, que rellena los huecos;
  - captura de los otros launchpads con megafilter;
  - seguimiento a 1, 7 y 30 días;
  - la foto.
- **Job y CLI.** Un job BullMQ que corre cada hora con `STUDY_ENABLED`, y `pnpm study:run --count|--capture|--follow|--snapshot|--pass`.
- **Topes diarios propios** contados en `provider_calls.job`.
- **Velas por hora.** El estudio lee velas por hora y cuenta los días desde la creación, no por calendario. El caso sigue con velas diarias.
- **Rutas C34** públicas y cacheables. El resto de la API pasa a `no-store`, y `ORIGIN_SECRET` rechaza (421) lo que no viene por Vercel.
- **C35:** `launches[].chart` y la fila "Still trading after 30 days".
- Contrato **1.10.0**, OpenAPI publicado y changelog.

**Front:**
- La página pública `/launchpads`:
  - titular con intervalo y fuentes;
  - curvas en small multiples;
  - tabla por launchpad, que en el celular pasa a tarjetas;
  - corte por deployer y semanas;
  - tokens con su pool y su caso;
  - metodología y atribución.
- La entrada en el gate.
- El panel de lanzamientos con `Spark` en Deployer research y el sparkline en el PDF.
- `vercel.json` (con el host de la API sin poner, a propósito) y las OG con `VITE_SITE_URL`.

**Prueba real** en una base aparte (`study_trial`):
- 4 horas de pump.fun del 2026-11-20: 6.285 creates contados, 158 seguidos y 150 que operaron.
- De esos 150, **1 seguía operando al día 7**: 0,7 %, con IC 0,1–3,7 %. Lo confirma la página, servida contra esa base.
- Captura de 32 horas de los otros 4 launchpads: 3.435 pools y ninguna ventana cortada.
  - Meteora DBC: unos 80 por hora.
  - LaunchLab: 17 por hora.
  - letsbonk: 8 por hora.
  - Bags: 4 por hora.
- Costo: 694 créditos de Helius y unas 770 llamadas a CoinGecko.
  - Megafilter usa unas 4 páginas por ventana.
  - El seguimiento corre en lotes de 50, dentro del límite de 8 rps.

**Verificado:**
- `pnpm verify` en `api/`: 719 tests y `openapi:check`.
- `pnpm test` en `web/`: 124 tests, con `web/dist` regenerado.
- `pnpm test:e2e`: 6 tests, 2 de ellos nuevos, del estudio en el navegador.
- Capturas de la página en escritorio y en el celular.

**Deploy gratis (revisión del ADR 0039, mismo día).** La autoridad técnica pidió hostear la API gratis y eligió
una VM e2-micro de Google en lugar de Railway.
- `api/deploy/vm/`:
  - compose con la API en un proceso, Postgres, Redis y Caddy;
  - `bootstrap.sh` (swap, Docker, actualizaciones, DuckDNS y dump nocturno);
  - `deploy.sh`, que arma la imagen `linux/amd64` en la máquina propia y la manda por SSH;
  - README con los pasos.
- Caddy filtra por `x-origin-secret` antes que la API y expone `/_edge` para confirmar `TRUST_PROXY_HOPS=2`.
- `web/vercel.json` apunta a `API-HOST.invalid` hasta tener el nombre de DuckDNS.
- **Probado en local** con el stack completo:
  - `/health` libre, y 421 sin el secreto o con uno equivocado;
  - el upstream recibe `X-Forwarded-For: cliente, proxy`;
  - el SSE pasa entero y `no-store` llega por defecto;
  - filesystem de solo lectura y `pg_dump` andando;
  - la API usa 160 MB de RAM;
  - la imagen x86 compila en 51 s y pesa 73 MB comprimida.

**Abierto:**
- Backfill desde el 2026-11-01: unos 150K créditos de Helius (unas 790 horas × ~190). Con `STUDY_DAILY_CREDITS=15000`
  tarda 10 días, así que hace falta `--credits`. Antes, confirmar el plan de Helius. Corre en prod, no en local.
- Cuentas de DuckDNS, Vercel y Google Cloud (autoridad técnica), y después los pasos de `api/deploy/vm/README.md`.
- Ver el panel de lanzamientos en un caso real con CoinGecko.
- Casos destacados, README, video, diagnóstico de CI y base rate en el finding (P2).
- El copy público de la página lo revisa la autoridad técnica.

## Sesión 2026-12-04 · el sitio en Cloudflare Workers; la API queda para después

Sin cambios de código: no se corrió `pnpm verify`. Rama `MzzuMrz/feat-long-tail-analytics`, al día con `main`.

**Decisión de la autoridad técnica.** Sin Vercel y sin la VM de Google: todo lo que se pueda, en Cloudflare, y con
costo cero estricto. El ADR 0039 queda desactualizado en esas dos partes.
- La cuenta de Google Cloud es paga, sin crédito de prueba.
- La página oficial del free tier (leída el 2026-12-04) ya no dice que la IP pública de la e2-micro sea gratis. El
  precio de 2024 era US$0,005 por hora, unos US$3,65 por mes; el actual no se pudo leer.
- En Cloudflare, la API no entra gratis: Workers Free da 10 ms de CPU por pedido y no tiene procesos permanentes;
  Containers pide el plan pago (US$5 por mes).

**El sitio está en vivo:** `https://sniffer.mmrzz.com`.
- Worker `sniffer`, conectado al repo con Workers Builds: raíz `web`, build `pnpm run build`, deploy
  `npx wrangler deploy`. Publica en cada push a `main`.
- No hay config de wrangler en el repo. Wrangler detecta Vite y la genera en cada build, con `index.html` para las
  rutas que no son archivos.
- Es el build mock (sin `VITE_API_URL`): datos de ejemplo, sin API.
- Probado desde afuera: `/`, `/launchpads`, el JS y `og.png` responden 200.

**La API sigue sin desplegar.** La autoridad técnica la deja para cuando la Dell pueda quedar prendida 24/7. La Mac
y la Dell se apagan hoy, así que no sirven de origen.

**CI, diagnóstico de solo lectura.** Los 4 workflows están registrados y activos, Actions está habilitado, el repo
es público y hay 0 corridas. `main` tiene check suites de otras apps, pero ninguna de GitHub Actions. Apunta a la
cuenta y no a los YAML. `api-image.yml` ya tiene `workflow_dispatch`; no se disparó.

**README para jueces** (sección de la hackatón, sin commitear; el copy lo revisa la autoridad técnica): el link en
vivo, el camino de juez sobre el demo, las tres piezas nuevas desde el 1/12, las seis rutas de CoinGecko, el uso de
Solana y cómo correrlo. Dice que la API todavía no está hosteada. Faltan las capturas: necesitan el estudio con
datos reales.

**Abierto:**
- Dónde corre la API y cómo le llega el sitio (`/api` en el mismo origen). Cuando se decida, un ADR nuevo que
  reemplace las partes de Vercel y de la VM del 0039.
- Hasta entonces, el link en vivo muestra el demo. La entrega cierra el 2026-12-15.
- `web/vercel.json` y `api/deploy/vm/` quedan sin uso.
- Sin API en producción no hay backfill ni cohortes de los otros launchpads (ADR 0038).
- Este clon (`/Users/maruzza/sniffer` y sus worktrees) no tiene el email noreply en su config local: hay que
  ponerlo antes del primer commit desde acá.
- Sigue lo de la sesión anterior: panel de lanzamientos en un caso real, casos destacados, README, video y base
  rate en el finding (P2).

## Sesión 2026-12-09 · corrección del informe forense (C36 / ADR 0040)

Implementado el plan de consistencia: movimientos canónicos por firma y posición de instrucción;
compras con la contraparte económica o el evento de Pump; denominadores explícitos; mismo conjunto
de hechos y etiquetas para los módulos; evidencia inmutable por build y exportación fijada a ese build.
La UI también fija módulos, señales y drawer de evidencia; ignora respuestas tardías de un build anterior.
Los mocks y los tests adversariales originales no se modificaron.

- Los retornos al funder exigen ambas direcciones, identidad y cronología en las transacciones citadas.
  Dos salidas no producen ese FACT ni una hipótesis circular. Compartir un servicio no atribuye cliente.
- El reparto suma enteros antes de redondear y muestra cada destinatario. Las cuentas de programa
  desconocidas permanecen en concentración; no se infiere bloqueo por ser PDA. Se decodifica Streamflow
  con owner, mint, escrow, versión, calendario, cancelación, reasignación, pausa y cambio de tasa.
- Ventas directas, transferencias y ventas de receptores se separan; estas últimas tienen límites de
  atribución al mezclar inventario, un máximo de tres saltos y cortes por servicio o cobertura.
- El ledger del creador usa saldos pre/post, ingresos, egresos, fees, rent, wrap/unwrap y cierre de cuentas.
  Diferencias dentro de una transacción o entre saldos observados producen OPEN; no se esconden.
- Sanidad de curva contra reservas/eventos observados y migración; impacto medio y caída spot separados.
  Token-2022 nombra permanentDelegate y defaultAccountState. Metadata X y holder count RPC son coherentes.
- Contrato 1.11.0, OpenAPI regenerado y migración 0016 para `build_evidence`. PDF sin localhost, sin límite
  silencioso de 80 evidencias, con firmas completas, condiciones de custodia y ledger. Conserva fechas
  de lectura originales; generar el archivo no actualiza los datos de mercado.

**FUD reconstruido.** Se trabajó sobre `sniffer_fud_review_20261209`, copia de la base local; no se
reconstruyó ni migró la base original y no hubo despliegue. Dos consultas RPC dirigidas a los contratos y
escrows completaron la identificación de custodia; los replays posteriores fueron completamente offline.
La regresión conserva las respuestas crudas necesarias en `api/src/live/fixtures/fud-case.json`.

- Creación: 625 M / 1.000 M = 62,5% inicial; ocho compradores adicionales en el bloque de creación.
  Compras observadas más tokens migrados concilian con el supply inicial.
- Cinco vestings de Streamflow, sin tokens retirables al leerlos; cancelación deshabilitada y
  reasignación del beneficiario habilitada. Los cliffs van de diciembre de 2026 a septiembre de 2027.
- El 67,3% del top 10 usa supply total y mantiene esos vestings. No era un porcentaje del float restante.
- Dos cobros de comisiones del creador concilian aumentos netos de 13,688909094 y 3,921382371 SOL.
  Una compra posterior de aproximadamente 0,1% explica que las transferencias excedan la compra inicial.
- E-16 contiene ambos movimientos, 14,79 SOL al creador y 4,93 SOL a otro destino. BITLADEN registra
  venta directa del 100% de la compra observada en 18 minutos; se muestra sin inferir un patrón.
- No se verificó la identidad comercial de 5tzF ni un cliente común. El ledger conserva 269 transacciones
  y 14 discontinuidades/residuos; seis destinatarios tienen límites de cobertura o custodia.

**Validación.** `pnpm verify`: 739 tests API; `pnpm test` web: 130; `pnpm build` web y seis tests E2E.
Regresiones negativas para quotes imposibles, retorno sin fondeo, inventario mezclado/reciclado,
servicios, custodia no soportada, escritura concurrente de evidencia y refresh durante exportación/drawer.
Las expectativas antiguas corregidas se documentan en D-05, D-20 y D-22: fórmulas/copy erróneos y campos
que ahora explicitan denominador; los fixtures de compras sintéticas incluyen la invocación real de Pump.

El informe corregido está en `output/pdf/sniffer-FUD-corrected.pdf` (49 páginas, 294 evidencias citadas). Se extrajo su texto, se comprobó que
cada E-xx citado está listado y se renderizaron/revisaron todas las páginas con PyMuPDF (Poppler no estaba
instalado). El replay final sirve 69 lecturas desde caché, deja cinco fallas explícitas sin respuesta guardada,
y hace cero llamadas pagas. Todas las evidencias del build tienen su respuesta cruda asociada.

**Límites conservados:** otras versiones/programas de custodia no soportados quedan desconocidos;
historia incompleta y saldos sin conciliar siguen abiertos. Los datos de mercado guardados no son precios
actualizados. La base original requiere reconstrucción explícita cuando se decida aplicar la versión.

Build de la copia revisado: `3e921dcb-6481-45ae-9967-be9bc910b437`. La base original conserva
`286b373f-b932-4a51-a186-28b076c3a327` y todavía no tiene la tabla `build_evidence`.

### 2026-12-09 · Segunda revisión del informe: coherencia y lectura

**Pedido.** Iterar sobre el informe FUD, buscar contradicciones restantes y mejorar su legibilidad.

**Contenido corregido.** La revisión del export encontró que los movimientos de otros mints heredaban
los decimales de FUD: WSOL podía mostrarse multiplicado por 1.000. Ahora WSOL usa sus nueve decimales;
un mint ajeno cuyos decimales no fueron leídos se expresa en unidades base. Los movimientos nativos
pequeños conservan su importe en lugar de aparecer como cero. También se corrigieron:

- La compra inicial del timeline usa el mismo 62,5% del supply inicial que E-01 y el resumen.
- Alta actividad ya no se presenta como «known service» sin identificación del servicio.
- Una dirección sin movimientos del token no figura como antiguo holder sólo por haber enviado SOL.
- Una posición no nula menor a 0,01% no se describe como vacía; se conserva ese límite en el mapa.
- Los enlaces a vestings decodificados remiten a las condiciones ya leídas, sin afirmar que siguen
  desconocidas. La identidad de los beneficiarios continúa sin establecerse.
- Los títulos de seguridad dicen autoridad revocada, metadata onchain inmutable y LP de migración
  observados quemados; no prometen inmutabilidad del contenido remoto ni retiro imposible de liquidez.

D-23 documenta las dos correcciones de texto del mock GRAIN que afectaban el significado, sin modificar
`web/js/data.js` ni `web/js/mock-api.js`. Se actualizaron las expectativas de copy y ubicación del mapa
en los tests de PDF porque el pedido reemplaza los contadores «looks fine/off» por hallazgos y checks
con contexto, y mueve el mapa a un anexo. Se mantienen las aserciones de contenido y evidencia.

**Presentación.** El export usa Helvetica para texto y Courier para direcciones, medidas reales de glifos,
títulos y tablas con encabezado repetido. Tiene una portada de hallazgos, índice clicable, marcadores y
regreso al índice desde cada página. Los E-xx llevan a su registro y las firmas completas al explorador.
La lectura principal ocupa 12 páginas; los anexos conservan balances, vínculos, cuentas y las 294
evidencias. El PDF completo tiene 53 páginas: no se achicó la letra para reducir el número de páginas.
Las fichas de custodia permanecen juntas; los labels largos del mapa se sustituyen por su categoría,
con los detalles íntegros en el registro. El timeline impreso reutiliza el registro canónico de cada
transacción, mientras el trace sin filtrar y los componentes exactos del ledger se adjuntan como CSV.

**Validación.** `api pnpm verify`: 743 tests, typecheck, lint, build y OpenAPI 1.11.0 en verde.
Web: 132 tests y build; 6 tests E2E. Las pruebas nuevas cubren unidades por activo, denominador,
etiquetas de servicio y antiguos holders, wrapping proporcional, destinos PDF, adjuntos UTF-8 y offsets
binarios. Se renderizaron y revisaron todas las páginas con PyMuPDF, comprobando 294 IDs únicos citados
y listados, todas sus firmas completas, 1.048 enlaces y ausencia de texto fuera de los márgenes.

Artefacto: `output/pdf/sniffer-FUD-corrected.pdf`. Build de la copia:
`9468b68a-5150-4e54-801d-eeb486b4b0d2`, con 69 respuestas de caché, cinco faltantes explícitas y cero
llamadas pagas. Persisten las 14 discrepancias/discontinuidades de saldo y seis límites de seguimiento
de receptores. No hubo nuevas lecturas de proveedores, migración de la base original ni despliegue.
La base original conserva `286b373f-b932-4a51-a186-28b076c3a327`, sin tabla `build_evidence`.

## Sesión 2026-12-09 · pruebas públicas para la hackatón, sin ampliar el producto

Plan pedido y aprobado por el usuario: hacer visibles y comprobables las funciones existentes para los
jueces, con el hosting actual y los registros guardados. Rama `feat/hackathon-proof`, basada en `3fd9bb4`.
Trabajo en un clon local aislado (`/Users/maruzza/sniffer-hackathon-proof`); se preservaron los cambios
pendientes del workspace original. El CLI de Orca no pudo resolver su aplicación, por lo que se usó un
clon independiente de Git, sin cambiar el estado de los worktrees gestionados.

**Hecho:**
- Acceso a las pruebas desde la primera pantalla y sección de grabaciones en la portada. Demo ficticio,
  corrida histórica y replay técnico quedan identificados por separado. Sin autoplay ni carga anticipada
  del video. Transcripción y captions disponibles.
- `/launchpads` sin API explica el estado real y lleva a las pruebas. La variante con barra final se
  canonicaliza antes de cargar el bundle; las acciones de entrada siguen visibles en el celular.
- README para jueces, recuperando la sección pertinente del README pendiente, con acceso a las pruebas,
  aporte de cada fuente, alcance de la hackatón y reproducción. La API pública sigue pendiente.
- `web/public/proof/`: tres capturas, MP4 de 90 segundos sin audio, captions, transcripción, PDF técnico,
  PDF ficticio completo, datos derivados, guía y manifiesto con hashes de fuentes y artefactos.
- Snapshot real de `study_trial`, almacenado el **2026-12-03 16:27:02.406 UTC**: exportado con conexión
  forzada a solo lectura. 6.285 creates de pump.fun, 158 seguidos, 150 con operación y 1 activo al día 7;
  0,7 % con IC 95 % de 0,1–3,7 %. Los 158 resultados exportados concuerdan con la foto y ninguno es posterior.
- Se explicitan los límites: cuatro horas no representan un launchpad; los otros launchpads no tienen
  outcomes seguidos en esta foto; el lookback de creadores no cubre la semana anterior y no sostiene una
  comparación entre primerizos y seriales. No se presenta un resultado a 30 días.
- Replay de ocho respuestas reales del **2026-12-02** para cuatro mercados independientes. Usa los lectores
  existentes, sin `.env`, claves reales ni red; no atribuye los cuatro mercados a un deployer común. El
  reloj de replay de las pruebas (18:00 UTC) se distingue de la fecha original, que solo identifica el día.
- Herramientas locales en `scripts/proof/` para exportar, reproducir, capturar y verificar. No agregan modos
  públicos, rutas de API, migraciones ni cambios de contrato.
- El PDF técnico comparte el trazado del reporte del producto. La revisión visual encontró textos largos
  de gráficos fuera del margen: ahora se envuelven y se reserva su altura. Los títulos de sección quedan
  con sus primeras líneas. El reporte ficticio se genera mediante `buildCaseReport` sin cambiar sus datos.

**Verificado:**
- `pnpm test` en `web/`: **128 tests**. Se conserva la cobertura existente y se agregan la distinción de
  fuentes, enlaces de retorno y regresión del margen del PDF.
- `pnpm verify` en `api/`: **719 tests**, typecheck, lint, build y OpenAPI **1.10.0 sin cambios**.
  La primera corrida tuvo un fallo intermitente en el test de límite por IP; el archivo pasó aislado y la
  verificación completa siguiente pasó, sin modificar código ni pruebas de backend.
- `pnpm build` en `web/`: build regenerado. Conserva el aviso de Vite sobre el chunk mayor a 500 kB.
- `pnpm test:e2e`: **6 tests** sobre el build final. El primer pase detectó que el nuevo enlace desplazaba
  el ejemplo fuera del primer viewport móvil; se corrigió el espaciado, manteniendo los asserts originales.
- `node scripts/proof/smoke.mjs`: 1440×1000 y 375×812; video reproduce, enlaces locales responden, ambas
  rutas del estudio vuelven a las pruebas, el PDF descarga, sin llamadas a API ni errores de navegador.
- `node scripts/proof/verify.mjs`: cifras, origen del replay, hashes y video de 90 segundos sin audio.
  PDFs renderizados (1 página técnica y 7 del demo), revisados visualmente y sin texto fuera de página.

**Entrega:** cambios locales en la rama aparte; sin push, merge ni deploy. No se consultaron proveedores,
no se ejecutó backfill y no se modificaron las bases originales. Los materiales se servirán con el próximo
deploy de esta rama o de su merge; hasta entonces el sitio público conserva su versión anterior.

### 2026-12-09 · montaje breve de las pruebas

Por pedido del usuario, se reemplazó el recorrido de 90 segundos por un montaje de **28 segundos**,
1920×1080 a 30 fps: seis escenas, recortes de las capturas preservadas, titulares en español, transiciones
breves y música/efectos originales sintetizados. Usa el logotipo y las fuentes existentes. No simula un
nuevo recorrido live: la guía lo identifica como montaje editorial de evidencia histórica.

- `scripts/proof/edit-video.py` reproduce el montaje, el póster y los subtítulos, y genera seis frames de
  revisión con `--stills`. `capture.mjs` lo ejecuta después de capturar las pantallas y PDF.
- Portada, sección de pruebas, README, guía, transcripción, verificador y build actualizados a 28 segundos.
- Los tres screenshots, ambos PDF y ambos JSON históricos conservan exactamente sus bytes originales.
  No hay nuevas consultas a proveedores ni cambios en API, contrato o bases.
- Verificación de esta revisión: **128 tests del frontend**, build, recorrido Playwright a 1440 y 375 px,
  hashes y duración/resolución/audio. Sin errores de navegador ni recursos rotos. Audio AAC con pico
  medido de -1,5 dBFS. Revisados los seis frames y una hoja de contacto extraída del MP4 final.
- La validación completa de API (719) y e2e (6) sigue siendo la registrada en la implementación anterior;
  no se volvió a correr para esta edición audiovisual. El aviso previo de bundle >500 kB permanece.
- Entrega: nuevo ZIP de pruebas y MP4 separado en Descargas. Misma rama `feat/hackathon-proof`, sin push
  ni deploy. El ZIP anterior se conserva.

## Sesión 2026-12-12 · rama de entrega y guía manual

Pedido: preparar la hackatón en una rama para aprobar, revisar otras ramas e integrar lo útil. Las
acciones de cuenta, publicación del video y formulario quedan a cargo del usuario, explicadas en un PDF.

**Rama y revisión:** `feat/hackathon-ready`, PR [#5](https://github.com/MzzuMrz/sniffer/pull/5) en Draft.
- Se preservó el trabajo previo del workspace en `bb4f667` y se incorporó `origin/main`.
- Merge de `feat/hackathon-proof` (`e60635f`): capturas, snapshot, replay, video de 28 s y herramientas.
- Las otras ramas remotas ya eran ancestros de main; `docs/readme-for-judges` y
  `MzzuMrz/feat-long-tail-analytics` apuntaban al mismo commit que main. No quedaron commits útiles afuera.
- Resueltos los cruces de README, progreso, estilos y PDF. El informe conserva C36 y ADR 0040; el chart
  compartido se exporta desde el layout actual. No se restauró el exportador antiguo.

**Entrega:**
- Se regeneraron las tres capturas, ambos PDFs y el video. Atribución «Data by Coingecko API» junto a los
  datos, en capturas, reporte y video. Los hashes cubren también el layout nuevo.
- `web/wrangler.jsonc` explicita el sitio estático en el Worker existente. ADR 0041 reemplaza el hosting de
  Vercel/VM para esta entrega. Sin API alojada, sin backfill nuevo ni llamadas pagas.
- Workflow `hackathon-proof`: replay, hashes y recorrido estático en Chromium. `pnpm verify:hackathon`
  reúne los checks locales; los pasos están en `hackathon-release.md`.
- `docs/hackathon/guia-entrega.pdf`: cuatro páginas en español, PR, revisión, Cloudflare, subida a YouTube,
  campos del formulario con respuestas para copiar y confirmación del envío. Los handles y el enlace
  externo al video están marcados como datos que completa el usuario. Fuente reproducible:
  `scripts/proof/manual.py`; copia de entrega en `output/pdf/sniffer-guia-entrega-hackaton.pdf`.

**Validación ejecutada:**
- API `pnpm verify`: 743 tests / 76 archivos, typecheck, lint, build, OpenAPI 1.11.0.
- Web: 136 tests / 15 archivos y build actualizado.
- API `pnpm test:e2e`: 6 tests / 2 archivos en Chromium.
- Replay: ocho respuestas guardadas, cuatro mercados, cero consultas de red. Snapshot: 6.285 creates,
  158 seguidos, 150 con trading, uno al día 7; fechas originales conservadas.
- Smoke del sitio construido: 1440 y 375 px, video reproducido, enlaces y PDFs, ambas rutas del estudio,
  cero errores de navegador, recursos rotos o llamadas a la API.
- Revisión visual de capturas, los 15 folios del PDF ficticio, el replay de un folio, seis cuadros del
  video y las cuatro páginas de la guía. La guía no desborda márgenes y sus enlaces están anotados.
- Wrangler 4.173.1 `deploy --dry-run`: 23 assets, sin bindings, sin publicación.
- GitHub Actions empezó a ejecutar en esta rama: web, API, imagen, proof y no-env tienen corridas
  exitosas; consultar el PR por el estado del último commit. No se modifica main.

**Pendiente manual, informado en el PDF:** el check externo `Workers Builds: sniffer` falló en la primera
corrida de rama. GitHub sólo expone el enlace al dashboard (build `2878d9ca-48b1-4547-b3c8-206d47e87d3d`),
sin logs ni causa. Este checkout no tiene sesión de Cloudflare. El usuario debe leer ese log autenticado,
contrastar la configuración y repetir la prueba antes del merge; el dry run local no demuestra éxito
remoto. Después: aprobar/mergear, comprobar la publicación, subir el MP4 a YouTube/Loom/X y enviar el
formulario con los handles reales. Cierre oficial: 15/12, 23:59:59 UTC (20:59:59 Argentina).

No se envió la inscripción ni se publicó manualmente el sitio o el video. La API en vivo y las cohortes
completas siguen fuera del paquete estático, como en la decisión de costo cero del 4/12.


## 2026-12-12 — auditoría forense de datos e informes

**Estado:** correcciones integradas en `feat/hackathon-ready`. Se revisaron de nuevo las ramas locales
y remotas tras fetch: ninguna contiene commits ajenos a esta rama. No se necesita otro merge.

Registro del alcance, hallazgos, fuentes y límites: [auditoría forense](research/auditoria-forense-2026-12-12.md).

- Se conservan transacciones sin transferencias y fees de fallidas; las instrucciones revertidas no
  generan movimientos. Los bridges no se infieren de deltas. Propietarios, mint, ámbitos CPI y monedas
  de cotización se verifican antes de clasificar trades. Las acciones de mercado no interpretadas
  conservan el movimiento observado y una limitación explícita.
- La continuidad y procedencia usan cuentas SPL individuales; el orden desconocido dentro de un slot
  no demuestra secuencia. Los huecos y la antigüedad de lecturas recortan la cobertura. Historiales
  exitosos solamente no prueban todas las comisiones. Se conservan signos y fracciones de cantidades.
- Alta actividad no excluye tenencias de concentración; datos ausentes no equivalen a cero o autoridad
  revocada. Se comprueba la conciliación y autoridad del escrow antes de mostrar cantidades de vesting;
  contrato y vault conservan observaciones separadas.
- Se validan velas y sus límites, se excluyen precios sin operaciones de picos y gráficos y se define
  actividad en/después del día N, sin inferir continuidad o una comparación exhaustiva de launchpads.
- OpenAPI 1.12.0/C37: gaps por módulo, indicador opcional de interpretación de mercado no verificada
  y lecturas de cuentas de custody. No cambian los valores de los enums existentes.
- El PDF reúne las limitaciones de todos los módulos; se actualizaron las capturas, PDFs del paquete,
  video, subtítulos, texto público, manifiesto de hashes y `web/dist`. La guía manual de cuatro páginas
  en `docs/hackathon/guia-entrega.pdf` continúa vigente.

**Validación local:**
- API `pnpm verify`: 767 tests / 80 archivos, typecheck, lint, build y OpenAPI en verde.
- Web: 136 tests / 15 archivos; tras los últimos ajustes de texto, 18 tests de estudio/PDF en verde; build actualizado.
- Chromium API E2E: 6 tests / 2 archivos. La expectativa textual se actualizó a la definición corregida;
  se mantienen conteo, pool, enlace de investigación y comprobaciones móviles.
- Smoke estático: desktop y móvil, video, enlaces del proof, descarga PDF, sin llamadas API ni errores de navegador.
- Replay de mercados: ocho respuestas guardadas, cuatro mercados, cero consultas a proveedores;
  manifiesto de fuentes y artefactos comprobado. No se cambian las cifras del snapshot histórico.
- FUD se rearma sólo en la copia `sniffer_fud_review_20261209`, con 67 respuestas cacheadas y cero
  créditos pagados. Los misses del replay son gaps explícitos; se usan las lecturas exitosas antiguas
  cuando existen, sin inventar cobertura de transacciones fallidas. La base original no se modifica.
- PDF FUD: 58 páginas, 294 evidencias sin citas faltantes, firmas completas, 1.055 enlaces y dos CSV
  embebidos. Se revisaron todos los folios renderizados, márgenes y enlaces. También se revisaron los
  15 folios del demo ficticio, el replay de un folio y los seis cuadros del video actualizado.
- No se modificaron los tests adversariales ni `web/js/data.js` / `web/js/mock-api.js`.

**Límites de entrega:** los gaps de FUD siguen visibles: historiales parciales, fees de fallidas sin
leer, acciones no interpretadas y cambios de balance no conciliados. El informe no certifica cero
ventas totales ni propietario común. El demo GRAIN es ficción explícita y no sustituye un caso real.
Los builds antiguos requieren replay; no se reescriben snapshots. No hubo backfill pago ni publicación
de producción. El fallo externo de Cloudflare y los pasos de inscripción siguen en la guía manual;
las pruebas locales no demuestran que ese servicio externo haya quedado resuelto.

La revisión visual final también corrigió la tabla de distribución: porcentajes pequeños conservados,
«titulares mostrados» separados del top 10, y oferta no conciliada separada de los balances de otros
titulares observados. Regresión específica con una sola unidad y oferta sin leer.

## Sesión 2026-12-13 · revisión del primer despliegue público

- La URL pública del caso BROK sirve un bundle anterior. Su exportador hacía un recorte de 80 antes
  de leer los registros. Los módulos públicos citaron 128 aliases distintos y la API devolvió los 128.
  La exportación valida alias, build y firma de los movimientos, pagina el anexo y compacta citas
  consecutivas. Las firmas completas enlazan a Solscan cuando están disponibles.
- Overview y holders usan el mismo conteo del escaneo onchain e identifican si cubre todas las
  páginas. Una lectura de Jupiter se atribuye por separado. Las ventas de lanzamientos anteriores
  distinguen la espera hasta vender, el intervalo observado y cuándo se alcanzó el tamaño de la
  asignación con ventas acumuladas.
- En producción, el caso guardado registra CoinGecko apagado. Se verificó el flujo de variables
  de Docker y se preparó la actualización en `deploy/tunnel/README.md`. Quedan pendientes la clave
  y el plan del operador, la actualización autorizada del stack y un nuevo build del caso. La sesión
  usó únicamente lecturas públicas de producción.
- Verificación local aprobada: 773 pruebas de API con PostgreSQL y Redis, typecheck, lint,
  build y OpenAPI, más 6 pruebas en Chromium. Pasaron la suite web, el build, las regresiones
  focalizadas y la construcción local de la imagen Docker. La reproducción del PDF de BROK
  contiene 128 aliases únicos y 128 enlaces que coinciden con las firmas de la API pública.

## Sesión 2026-12-13 · informes Executive y Forensic

- Las dos exportaciones se generan desde un build fijado. El formato Executive reúne hallazgos,
  mercado, concentración, creador, trazas y limitaciones. Forensic incluye índice, anexos
  paginados, grupos de evidencia que coinciden con la web y el snapshot íntegro como adjunto.
- El nombre y símbolo crudos del caso `ifcred9501am` son U+1F44D. Se corrigió el fallback
  de PDF y nombre de archivo, conservando el valor original.
- Reproducción local del ledger: 11 liquidaciones SOL de Pump verificadas por evento corresponden
  a 24.016656969 SOL. Una ruta multihop de 5.245523445 SOL sigue abierta. Las 71
  discontinuidades tienen firmas intermedias omitidas. Se conserva la incertidumbre económica
  asociada a cobertura, fallos y orden. Los ejemplos conservan sus builds originales.
- Se verificaron 128 y 386 evidencias en los cuatro PDFs locales. Executive usa 4 páginas
  por caso y Forensic usa 18 y 92. La [auditoría](research/report-audit-2026-12-13.md)
  registra fuentes, resultados, comandos y hashes.
- Verificación final aprobada. API 775 pruebas, typecheck, lint, OpenAPI 1.13.0 y build.
  Web 138 pruebas y build. Chromium 6 pruebas de integración y smoke de escritorio y móvil.
  Node 22.24.0 completó 22 regresiones focalizadas de API y 12 de web. Un intento de la
  prueba de carga registró 80 rechazos frente a un umbral de más de 80. La suite completa
  pasó en la repetición. Vite conserva su aviso por el tamaño del bundle principal.

## Sesión 2026-12-14 · preparación final Long Tail

- README para jueces, dos capturas del caso público, metodología preservada, formulario y guion
  en inglés. Demo local H.264/AAC de 126 segundos con subtítulos, armada desde la captura anónima
  de producción y su export real de 116 páginas. La guía estática del 12 de diciembre quedó archivada.
- Auditoría redacted de historial, ramas, working tree y bundles. Los candidatos revisados fueron
  identificadores públicos, inputs de prueba, hashes o un cruce de líneas en un ejemplo. La
  asignación de Helius que disparó la alerta inicial estaba vacía.
- La API pública devuelve el caso guardado con CoinGecko y enlaces de evidencia. El estudio
  público carece de una foto publicada. El estado local sin foto enlaza al ensayo histórico.
- Node 22: API 775, web 138 y Chromium 6. Pasaron los builds, typecheck, lint, OpenAPI, replay
  offline, comprobación del contexto de Docker y experiencia anónima. El [estado de entrega](hackathon-release.md)
  deja los pasos externos de publicación, video, cuenta y verificación del permiso de retención.

## Sesión 2026-12-15 · espera al investigar un mint

- Watchlists puede terminar sin consultar la cadena. Los otros ocho módulos esperan los datos
  contables del mismo build, que incluyen holders, deployer, custodia y trazas de fondeo. El número
  de módulos terminados puede quedarse quieto y avanzar de golpe cuando se resuelve esa lectura.
- La portada muestra la cola, el análisis, los primeros resultados y la disponibilidad del resumen.
  El lector abre el caso cuando quiere y conserva la sección elegida mientras llegan resultados.
  Los casos archivados abren con el envío del contrato.
- No se encontró el build de `4rvX…EK84` en la base local ni entre los casos públicos recientes.
  Falta medir cuánto demoró ese build y qué fuente marcó su tiempo de análisis.

## Sesión 2026-12-15 · evaluador con wallet y archivo público

- La web exige una wallet antes de enviar un mint al evaluador, y `POST /cases?evaluate=true`
  verifica la sesión antes de devolver un caso guardado o admitir uno nuevo. C39 mantiene el
  comportamiento del endpoint para clientes que usan la ruta sin el parámetro.
- El archivo usa una búsqueda exacta en `GET /recent-cases?mint=…` sobre casos públicos terminados.
  Cada resultado enlaza al build archivado. La consulta usa la base local de casos y no llama a proveedores.
- El proxy local del puerto 5190 apuntaba a una API iniciada en modo demo. Se reemplazó esa instancia
  por la API en live sobre la misma base. Con sesión anónima, el evaluador devolvió 401 para un mint
  archivado y el archivo devolvió 200 con su build. Se probaron los dos recorridos en escritorio y móvil.
- Verificación aprobada con 775 pruebas de API, 140 de web, 6 de Chromium y OpenAPI 1.14.0.

## Sesión 2026-12-15 · tope por wallet configurable para la evaluación

- Pedido de la autoridad técnica: que el jurado pueda analizar más de un mint sin estar en `ADMIN_WALLETS`.
  El "uno por wallet" estaba fijo en el código y en un índice único parcial. Ahora es `FREE_PER_WALLET`
  (1 por defecto; 0: sin tope por wallet), con la migración 0017 que cambia ese índice por uno común. El tope
  se cuenta bajo el lock de admisión, como el cupo y el tope por conexión (revisión en el ADR 0023).
- `free_analysis_used` en `/auth/me` y `/auth/verify` dice si la wallet ya tomó todos los que puede; sin tope,
  nunca. El contrato no cambia: mismo campo, mismo código de error, OpenAPI 1.14.0 igual.
- Con el tope apagado siguen valiendo la wallet con historial, `FREE_QUOTA_TOTAL`, `FREE_PER_IP`, los límites
  por minuto y `DAILY_CREDIT_CAP`.
- La web no se tocó: la línea del prompt sigue diciendo "1 free analysis" aunque la wallet pueda tomar más.
- Verificación: tres pruebas nuevas en `queue.test.ts`. `pnpm verify` falló tres veces seguidas por una sola
  prueba, distinta cada vez y siempre de tiempos (ventana por minuto, reapertura en menos de 1 s, cierre de un
  test a los 30 s), con la máquina en carga 77; cada una pasa sola. Con los mismos pasos y
  `vitest run --maxWorkers=3` pasaron typecheck, lint, 778 pruebas, build y `openapi:check`. Ninguna prueba
  existente se tocó.
- Producción (`sniffer.mmrzz.com`, 2026-12-15 18:50 UTC): el commit `339428e` corre con `FREE_PER_WALLET=0` en
  `api/.env`. La migración 0017 se aplicó al arrancar y la API quedó lista sin reinicios ni errores. Quedó
  abierto: no se probó con una wallet real que tome dos análisis (gasta créditos); `FREE_PER_IP` sigue en 3 y
  el cupo en 99 de 100.

## Sesión 2026-12-15 · cuenta de X en el pie y el loader del gate

- Pedido de la autoridad técnica sobre `web/`. El pie del sitio enlaza `x.com/Sniffer_CO` (una sola vez, fuera
  del primer pantallazo, en pestaña nueva) y `index.html` declara `twitter:site`. No se agregó un evento de
  conteo: la lista de eventos es cerrada (C32).
- El gato que espera en el loader queda perdido: el signo de pregunta parpadea, le cae una gota y mira para
  atrás y para adelante. Con movimiento reducido queda quieto, con el signo y la gota fijos.
- La barra del loader ya no salta entre tres valores. Avanza cuadro a cuadro hacia lo que terminó de verdad
  (secciones terminadas sobre el total) o, mientras no termina nada, hacia lo que sugiere el tiempo, cada vez
  más lento y sin pasar de 0,9; solo el resumen listo la lleva al final. El gato camina de parada en parada.
- Verificación: 144 pruebas de web y build. En Chromium se midió una corrida del ejemplo: la barra sube sin
  saltos de 0 a 1 y sin errores de consola. No se corrió `test:e2e` ni se probó en vivo una espera larga, el
  estado `ended` ni el modo de movimiento reducido en navegador.

## Sesión 2026-12-15 · whitelist

- Pedido de la autoridad técnica: un link en el inicio a un formulario con mail y wallet que guarde en
  Postgres. `POST /whitelist` (C40, ADR 0044, contrato 1.15.0), tabla `whitelist` (migración 0018), una
  fila por wallet; el mail no se loguea. En el gate, "join the whitelist" abre un diálogo de dos campos;
  `/#whitelist` lo abre directo. El mock y el build estático no muestran el link.
- Verificación: 7 pruebas de API nuevas (alta, repetido, mail compartido, datos inválidos, CSRF, límite por
  IP, nada en logs) y 4 de web. En Chromium, contra la API y un Postgres local, el formulario guardó dos
  filas (escritorio y 375 px) con el mail en minúsculas, devolvió el foco al link y `/#whitelist` abrió el
  diálogo; la base de prueba se borró. Sin doble opt-in ni ruta de baja (ADR 0044).
- `pnpm verify` por pasos: typecheck y lint verdes; `vitest run --maxWorkers=3` con la máquina a carga ~200
  dio 744 verdes y 22 timeouts de 60 s en cinco archivos (`live`, `memory`, `queue`, `replay-case`,
  `flood`), ninguno de la whitelist; con la carga en ~30 esos cinco pasan (43 de 43). Build y
  `openapi:check` (1.15.0, aditivo) verdes. Ningún test existente se modificó.

## Sesión 2026-12-25 · CoinGecko detrás de un puerto

- Pedido de la autoridad técnica: desacoplar Sniffer de CoinGecko. La lectura de casos, el motor y los
  presenters dependen ahora de `providers/market-history.ts`; CoinGecko queda como adaptador opcional,
  apagado por defecto (ADR 0045). Sin cambio de contrato. En `web/` solo cambian
  los dos hashes de fuentes de `proof/manifest.json` (y su copia en `dist`).
- Los textos nombran a quien dio cada cifra según la fuente guardada, así los casos viejos conservan su
  atribución. Sin proveedor, el gap dice "no market history source is on in this deployment".
- El estudio de supervivencia sigue atado a CoinGecko. En el despliegue, `COINGECKO_ENABLED=false` y
  `STUDY_ENABLED=false` van juntos.
- Tests: dos nuevos con un proveedor que no es CoinGecko. En `launch-market.test.ts` cambió lo que se
  espera con la fuente apagada (el texto y la fuente ya no nombran a CoinGecko), que es el cambio pedido, y
  la forma de los pools de prueba.
- `scripts/proof/prepare.mjs` arma el adaptador nuevo; las cuatro historias grabadas dan las mismas cifras,
  byte por byte.
- Verificación: typecheck, lint, 787 tests, build y `openapi:check` (1.15.0) verdes. No se probó en vivo
  ni se tocó el despliegue.

## Sesión 2026-12-25 · historia de mercado desde la cadena

- Pedido de la autoridad técnica: un set de prueba propio, sin CoinGecko. `live/chain-markets.ts` arma picos,
  último día activo y mini-gráficos con los trades de la curva y del pool, en dólares con el par SOL/USDC de
  Raydium (ADR 0046). Apagado por defecto (`CHAIN_MARKETS_ENABLED`). Sin cambio de contrato.
- `pnpm markets:pull` elige lanzamientos, los baja con tope de créditos y se puede cortar y retomar. No necesita
  base de datos.
- Verificado con transacciones reales grabadas: el primer precio de BARCORE coincide con la apertura grabada de
  CoinGecko a un SOL de USD 219,7. El pico no se pudo contrastar: la grabación no tiene todos sus trades.
- Falta correrlo contra Helius en vivo y comparar con CoinGecko (`--compare`) antes de usarlo en casos.
