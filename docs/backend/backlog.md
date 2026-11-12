# Backlog · etapas 3 a 9

Cada historia tiene un criterio que se puede verificar y el test que lo prueba (archivo y nombre,
relativos a `api/`). Los tests no existen todavía: se escriben con la historia. Una historia está
terminada cuando su test está en verde dentro de `pnpm verify`.

Las etapas:

| Etapa | Qué es | Sale con |
| --- | --- | --- |
| 3 | Dominio y persistencia | entidades de `domain-model.md` en Postgres, con las reglas de evidencia rechazando datos inválidos |
| 4 | API HTTP y presenters | las rutas del mock servidas por NestJS desde GRAIN sembrado en el dominio, idénticas al fixture |
| 5 | Jobs y stream | armado asíncrono por módulo con BullMQ, SSE, `partial` y `failed` |
| 6 | Fuentes onchain: overview y security | token, mercado y chequeos leídos de la chain y de Helius |
| 7 | Holders, vínculos y grupos | distribución real, motor de links y constructor de grupos |
| 8 | Deployer, funding, social y summary | historial del deployer, trace, cuentas sociales y resumen derivado |
| 9 | Watches, alertas, notas, snapshots, share y auth | todo lo que es del usuario |

## Reglas de evidencia

Cada regla de `docs/prd.md` ("Reglas de evidencia") y de `api/CLAUDE.md`, con la historia que la
implementa y el test que la prueba. R0 es la regla de oro. `api/src/docs/backend-docs.test.ts`
comprueba que esta tabla esté completa.

| Regla | Qué exige | Historia | Test |
| --- | --- | --- | --- |
| **R0** | Ningún Link, Finding o Alert se guarda sin al menos una Evidence o un Gap | 3-05 | `src/domain/persistence/golden-rule.test.ts › rejects a link, a finding or an alert with neither evidence nor gap` |
| **R1** | Link con tipo, razón y caveat no vacíos; sin evidencia tx directa entre las dos wallets, solo `weak` | 3-03 | `src/domain/link.test.ts › accepts a non-weak level only with a tx that moves value between both wallets` |
| **R2** | Link de fondeo con el caveat de que un funder común no prueba dueño común; nada deriva dueño común de fondeo | 3-03 | `src/domain/link.test.ts › a funding link carries the common-funder caveat and no owner claim` |
| **R3** | Servicio compartido o timing crea `weak`; ningún Group con links `weak` | 3-04 | `src/domain/group.test.ts › rejects a weak link and service-only links stay weak` |
| **R4** | Toda falla parcial produce un Gap persistido y devuelto; el módulo responde `partial`, nunca tira el caso | 5-03 | `src/jobs/module-runner.test.ts › a failing source ends the module partial with a persisted gap` |
| **R5** | Todo dato leído lleva `read_at`; un Snapshot guarda `taken_at` y nunca se pisa | 3-06 | `src/domain/persistence/snapshot.test.ts › every read has read_at and a snapshot cannot be updated` |
| **R6** | Sin puntaje propio ni veredicto; ningún texto generado presenta scam, rug o insider como hecho | 3-07 | `src/domain/text/wording.test.ts › generated text never states scam, rug or insider and no own score exists` |
| **R7** | Etiqueta de wallet y conclusión de terceros con su fuente; sin fuente no se persiste | 3-08 | `src/domain/persistence/labels.test.ts › rejects a label or third-party score without its source` |

## Etapa 3 · Dominio y persistencia

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 3-01 | Como backend, tengo tipos de dominio para direcciones, firmas, instantes y montos | `Address` y `Signature` rechazan base58 inválido o de largo incorrecto; `Amount` no acepta `number`; `Instant` rechaza fechas sin `Z` | `src/domain/primitives.test.ts › rejects truncated addresses, short signatures and zone-less dates` |
| 3-02 | Como backend, guardo el esquema de `domain-model.md` en Postgres con migraciones | `drizzle-kit migrate` sobre una base vacía crea todas las tablas; la migración inversa la deja vacía | `src/db/migrations.test.ts › migrates an empty database up and down` |
| 3-03 | Como motor, construyo Links que cumplen las reglas 1 y 2 | un `fact` sin tx directa falla con `LinkLevelError`; un `funding` sin caveat falla; razón o caveat vacíos fallan | `src/domain/link.test.ts › accepts a non-weak level only with a tx that moves value between both wallets` |
| 3-04 | Como motor, construyo Groups solo con links no débiles y conexos | un link `weak` o una wallet suelta hacen fallar el constructor; `shared_service` con nivel `fact` falla | `src/domain/group.test.ts › rejects a weak link and service-only links stay weak` |
| 3-05 | Como backend, la persistencia rechaza Link, Finding y Alert sin evidencia ni gap | el insert falla en el repositorio y, si se saltea el repositorio, en la base (trigger diferido) | `src/domain/persistence/golden-rule.test.ts › rejects a link, a finding or an alert with neither evidence nor gap` |
| 3-06 | Como backend, toda lectura lleva `read_at` y los snapshots son inmutables | un insert sin `read_at` no compila; un `UPDATE snapshot` falla por permisos | `src/domain/persistence/snapshot.test.ts › every read has read_at and a snapshot cannot be updated` |
| 3-07 | Como backend, el texto generado no emite veredictos | las plantillas rechazan `scam`, `rug`, `insider` y sus variantes; no existe ningún campo de puntaje propio en el esquema | `src/domain/text/wording.test.ts › generated text never states scam, rug or insider and no own score exists` |
| 3-08 | Como backend, etiquetas y puntajes de terceros se guardan con su fuente | sin `label_source` o sin `provider` el insert falla; dos etiquetas de fuentes distintas para la misma dirección se guardan las dos | `src/domain/persistence/labels.test.ts › rejects a label or third-party score without its source` |
| 3-09 | Como backend, la evidencia tiene hash global y alias estable por caso | la misma firma en dos casos es una fila; los alias se asignan en orden cronológico y no cambian al rearmar | `src/domain/evidence.test.ts › hashes by content and keeps aliases stable across rebuilds` |
| 3-10 | Como equipo, los casos B y C de `cases.md` se cargan en el dominio y cumplen todas las reglas | cargar los dos casos no dispara ningún rechazo y reproducir sus transacciones no deja saldos negativos | `src/domain/fixtures/cases-bc.test.ts › loads cases B and C and every invariant holds` |

## Etapa 4 · API HTTP y presenters

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 4-01 | Como front, recibo el sobre del contrato en toda respuesta | toda ruta valida con `successEnvelopeOf` o `errorEnvelopeOf` de `src/contract/`; `meta.read_at` siempre presente en éxito | `src/http/envelope.test.ts › every route answers the contract envelope` |
| 4-02 | Como equipo, GRAIN vive en el dominio | un seed carga el caso 0142 con direcciones y firmas completas sintéticas y todas sus entidades | `src/domain/fixtures/grain-seed.test.ts › seeds case 0142 with every invariant holding` |
| 4-03 | Como front, `GET /cases/{id}/modules/{module}` devuelve lo mismo que el mock para GRAIN | para los nueve módulos el payload es igual a `FIXTURE[mod]` sin `sources`, y `meta.sources` igual a `sources` | `src/presenters/grain-parity.test.ts › each module presenter reproduces data.js for case 0142` |
| 4-04 | Como front, links, evidencia, share y caso responden como el mock | `getLink`, `getEvidence` (con `cited_in`), `getShare` y `getCase` iguales al mock para GRAIN | `src/http/routes-parity.test.ts › link, evidence, share and case routes match the mock` |
| 4-05 | Como front, los errores tienen los códigos del contrato | cada código de `errorCodeSchema` sale de su ruta con el mensaje del mock; caso inexistente en `getLink`, `getEvidence` y `getShare` responde `not_found` en vez de romper | `src/http/errors.test.ts › every error code comes back from its route` |
| 4-06 | Como front, los inputs se validan con los schemas del contrato | `POST /cases` con un mint inválido responde `invalid_mint`; un body con campos de más responde error de validación | `src/http/validation.test.ts › rejects invalid mints and unknown body fields` |
| 4-07 | Como backend, ningún presenter produce algo fuera del contrato | cada presenter valida su salida contra el schema del módulo y falla el test si no valida | `src/presenters/contract-guard.test.ts › every presenter output parses with its module schema` |

## Etapa 5 · Jobs y stream

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 5-01 | Como usuario, `POST /cases` encola un job por módulo y vuelve enseguida | la respuesta llega con los nueve en `queued` antes de que corra ningún job | `src/jobs/enqueue.test.ts › creating a case queues nine module jobs and answers queued` |
| 5-02 | Como front, recibo el estado por SSE | `GET /cases/{id}/events` emite el estado actual al conectar, un evento por cambio y `done` al final; con `Last-Event-ID` reenvía lo que falta | `src/stream/sse.test.ts › streams current state, each change and done, and resumes from last event id` |
| 5-03 | Como usuario, un módulo con una fuente caída responde `partial` con sus gaps | una fuente fake que da timeout deja el módulo en `partial` con un Gap `source_unavailable` persistido y devuelto; los otros módulos no se enteran | `src/jobs/module-runner.test.ts › a failing source ends the module partial with a persisted gap` |
| 5-04 | Como usuario, un módulo que no puede armarse queda `failed` sin tirar el caso | un error no recuperable deja ese módulo en `failed` con su Gap y el resto `ready`; `getModule` responde `module_building` hasta que se apruebe `module_failed` | `src/jobs/module-failed.test.ts › a failed module keeps the case alive and explains itself` |
| 5-05 | Como usuario, el summary se arma cuando terminan los otros | el job `summary` corre después de los seis de datos, también si alguno quedó `partial` | `src/jobs/flow.test.ts › summary runs after the data modules even when one is partial` |
| 5-06 | Como backend, cada proveedor tiene un solo límite de tasa | dos módulos que llaman a la misma fuente comparten el limitador; un 429 respeta `Retry-After` | `src/sources/rate-limit.test.ts › modules share one limiter per provider and honour retry-after` |

## Etapa 6 · Fuentes onchain: overview y security

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 6-01 | Como motor, leo el token desde la chain | con las transacciones de `research/shapes/` (create v1, migrate v2) se obtienen creador, fecha, curva, pool y `lp_burned` | `src/sources/pump/decode.test.ts › decodes create and migrate transactions from the recorded shapes` |
| 6-02 | Como motor, un discriminador desconocido no se adivina | una instrucción pump con discriminador fuera del IDL produce un Gap `check_failed` y el módulo `partial` | `src/sources/pump/unknown-instruction.test.ts › an unknown discriminator becomes a gap` |
| 6-03 | Como usuario, veo los chequeos de seguridad con su fuente y su fecha | autoridades y mutabilidad desde las cuentas, con evidencia `account`; una lectura que falla deja el chequeo `unverified` con su Gap (caso C) | `src/modules/security.test.ts › failed reads leave the check unverified with a gap` |
| 6-04 | Como usuario, un puntaje de terceros se muestra con su fuente y qué mide | el check `context` lleva proveedor, qué mide y fecha; si el proveedor no responde no hay puntaje y hay Gap | `src/modules/security-score.test.ts › a third-party score carries provider and scope or is absent with a gap` |
| 6-05 | Como usuario, veo datos de mercado con su fuente y su lectura | cada cifra de mercado es una `MarketReading` con fuente y `read_at`; dos fuentes que difieren se muestran las dos | `src/modules/overview-market.test.ts › keeps each market reading with its source and both when they disagree` |
| 6-06 | Como equipo, sé cuánto cuesta un caso | un armado real cuenta llamadas y créditos por fuente y lo deja en el log del armado | `src/sources/cost-meter.test.ts › counts calls and credits per source for one build` |

## Etapa 7 · Holders, vínculos y grupos

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 7-01 | Como motor, obtengo la distribución completa | las cuentas de token se resuelven a dueños y se pagina hasta `cursor` nulo; el total coincide con el supply menos lo quemado | `src/modules/holders-distribution.test.ts › resolves owners across pages and sums to supply` |
| 7-02 | Como motor, creo links con las heurísticas del ADR 0008 | sobre el caso C: `funding` X → deployer `fact`; K1–K2 y K2–K3 `shared_service` `weak`; nada más | `src/engine/links.test.ts › case C yields exactly the expected links and levels` |
| 7-03 | Como motor, no armo grupos donde no los hay | sobre el caso B no hay ningún Group y el link entre holders 3 y 6 es `weak` | `src/engine/groups.test.ts › case B has no group` |
| 7-04 | Como motor, armo grupos donde los hay | sobre GRAIN, cluster A tiene cuatro wallets y 18,4 % con los mismos links del fixture | `src/engine/groups-grain.test.ts › case 0142 yields cluster A with four wallets and 18.4%` |
| 7-05 | Como front, recibo posiciones estables para el mapa | el mismo grafo da las mismas `x`/`y`; ningún nodo sale del lienzo de 760 × 460 ni se superpone con otro | `src/presenters/holders-layout.test.ts › layout is deterministic, in bounds and without overlaps` |
| 7-06 | Como usuario, una etiqueta contradictoria se ve con sus dos fuentes | el hot wallet del caso C tiene dos `WalletLabel` y un Gap `conflicting_sources` | `src/engine/labels-conflict.test.ts › conflicting labels are both kept with a gap` |

## Etapa 8 · Deployer, funding, social y summary

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 8-01 | Como usuario, veo los lanzamientos previos del deployer y qué hizo con cada asignación | caso B: un lanzamiento (PIPIT), 0 % vendido; `pattern` dice que no hay base para un patrón | `src/modules/deployer.test.ts › case B shows one earlier launch and no pattern` |
| 8-02 | Como usuario, el funding trace se corta donde tiene que cortarse | caso C: el trace termina en X con Gap `trace_end` que nombra el swap de TOKO; ningún texto dice que X es el origen | `src/modules/funding-trace.test.ts › case C stops at wallet X and says why` |
| 8-03 | Como usuario, el trace respeta la profundidad del ADR 0012 | a 3 saltos hacia atrás se corta con Gap; las entradas no seguidas quedan como Gap con monto y origen | `src/modules/funding-depth.test.ts › stops at depth and lists unfollowed inflows as gaps` |
| 8-04 | Como usuario, un post inaccesible no se presenta como borrado | caso C: `state = inaccessible`, Gap `unconfirmed_deletion`, sin `gone` en el timeline; con un evento `post.delete`, `deleted` y `gone` | `src/modules/social-deletion.test.ts › deletion needs a delete event, otherwise inaccessible` |
| 8-05 | Como usuario, la fuente social que no responde deja el módulo `partial` | caso C: X API 429 en todos los reintentos → Gap `source_unavailable` y `social` en `partial`, con lo que sí vino de Wayback | `src/modules/social-partial.test.ts › X API down leaves social partial with archive data` |
| 8-06 | Como usuario, el summary separa hecho, indicio, hipótesis y falta | todo `indication` lleva alternativa, toda `hypothesis` lleva `confirm_with`; los gaps abiertos de todos los módulos aparecen | `src/modules/summary.test.ts › every indication has an alternative and every hypothesis what would confirm it` |

## Etapa 9 · Watches, alertas, notas, snapshots, share y auth

| Id | Historia | Criterio verificable | Test |
| --- | --- | --- | --- |
| 9-01 | Como usuario, entro con mi email | el enlace mágico crea una sesión en cookie `HttpOnly`; vencido o usado, responde error; sin sesión, las rutas privadas responden `unauthenticated` | `src/auth/magic-link.test.ts › a magic link opens one session once and expires` |
| 9-02 | Como usuario, mis notas son mías | otro usuario no lee ni escribe notas de mi caso; la vista compartida nunca trae notas | `src/http/notes-privacy.test.ts › notes are private to their owner and never shared` |
| 9-03 | Como usuario, un snapshot congela el caso | `POST /snapshots` guarda los valores actuales con su `read_at`; un rearmado posterior no lo cambia | `src/http/snapshots.test.ts › a snapshot keeps its values after a rebuild` |
| 9-04 | Como usuario, vigilo con reglas del catálogo | `POST /watches` acepta los textos de `WATCH_RULES` y los resuelve a `rule_id`; un duplicado por `target` + `rule_id` + `params` responde `duplicate` | `src/http/watches.test.ts › resolves rule texts to rule ids and rejects duplicates` |
| 9-05 | Como usuario, recibo alertas con su evidencia en menos de 5 minutos | un webhook de una transferencia de más de 5 SOL de una wallet vigilada crea una Alert con evidencia tx, `watch_id` y `rule_id` | `src/watch/alerts.test.ts › a webhook event fires an alert with evidence for the matching rule` |
| 9-06 | Como usuario, comparto un caso sin exponer nada privado | `GET /share` responde con un token revocable; revocado, responde `not_found`; nunca trae notas ni el email del dueño | `src/http/share.test.ts › share needs a live token and never exposes notes or the owner` |
| 9-07 | Como operador, el uso público tiene límite | por usuario y por IP; al pasarlo, `rate_limited` con `retry_after` | `src/http/rate-limit.test.ts › limits by user and by ip` |
