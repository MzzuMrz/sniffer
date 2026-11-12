# Inventario del contrato

Qué expone hoy `web/js/mock-api.js` y qué partes de `web/js/data.js` usa cada método. Es una lectura
del contrato tal cual está en el commit `e3d4a6c`, no una propuesta. Es la entrada de la etapa 2.

Cuando este documento y el código del mock difieran, gana el código del mock.

## Sobre común

Todo método devuelve una promesa que resuelve a un sobre; ninguno lanza excepciones a propósito.

```
éxito: { ok: true,  data: <payload>, error: null, meta: { read_at, sources, route } }
error: { ok: false, data: null, error: { code, message }, meta: { route } }
```

- `meta.read_at`: ISO 8601 en UTC con milisegundos (`new Date().toISOString()`) o, para lecturas del
  caso cacheado, `2026-10-19T14:22:00Z`. El front lo corta con `slice(0, 16)` y `slice(0, 10)`.
- `meta.sources`: array de strings, puede estar vacío. El front lo muestra unido por comas.
- `meta.route`: string `"MÉTODO /ruta"` con los ids ya interpolados. El front lo muestra en pantalla.
- El sobre de error no trae `read_at` ni `sources`.
- `error.message` se muestra al usuario tal cual (en inglés). `error.code` solo se compara en un
  lugar: `module_building` contra cualquier otro código.
- El mock no modela HTTP: no hay códigos de estado, headers ni cuerpo de request.

Estados de módulo: `queued`, `building`, `ready`, `partial`, `failed`. El mock nunca produce `failed`.

Ids de módulo (`MODULES` en `data.js`): `overview`, `holders`, `security`, `deployer`, `funding`,
`social`, `summary`, `watchlists`, `cases`.

## Métodos

### `onStatus(fn)` · stream (SSE en el real)

- **Recibe:** un callback. Devuelve una función para desuscribirse.
- **Emite:** `{ case_id, modules }`, donde `modules` es el mapa completo `{ [moduleId]: status }` de
  los nueve módulos. Un evento por cada cambio de estado de un módulo, más uno al encolar el caso.
- **Errores:** ninguno.
- **Usa de `data.js`:** `MODULES` (ids).
- **Notas:** la suscripción es global, no por caso. No hay evento de fin ni de error.

### `createCase(mint)` · `POST /cases`

- **Recibe:** `mint`, string. Se le hace `trim`. Válido si cumple
  `/^[1-9A-HJ-NP-Za-km-z]{32,44}$/`.
- **Devuelve:** `{ case_id, mint, demo, modules }`. `mint` es el valor recibido ya recortado; `demo`
  es `true` cuando ese valor no es el mint del fixture; `modules` trae los nueve en `queued`.
  `meta.sources` vacío, `meta.read_at` = ahora.
- **Errores:** `invalid_mint`.
- **Usa de `data.js`:** `A.mint`, `MODULES`, `FIXTURE[m].partial` (decide `partial` o `ready`).
- **Notas:** cualquier mint válido devuelve el caso `0142` y lo rearma entero: todos los módulos
  pasan a `queued`, después `building`, después `ready` o `partial`, cada uno a su tiempo (entre 0,4 y
  3,7 s). No distingue crear de reabrir.

### `getCase(id)` · `GET /cases/{id}`

- **Recibe:** `id` del caso.
- **Devuelve:** `{ id, mint, input, opened_at, modules }`. `mint` es el del caso, `input` lo último
  que se pegó en `createCase`, `opened_at` ISO 8601 (`2026-03-14T10:30:00Z`). `meta.read_at` es la
  fecha de lectura del caso; `meta.sources` vacío.
- **Errores:** `not_found`.
- **Usa de `data.js`:** `A.mint`, `MODULES`.

### `getModule(id, mod)` · `GET /cases/{id}/modules/{module}`

- **Recibe:** `id` del caso e id de módulo.
- **Devuelve:** `{ module, status, ...payload }`, con `status` = `ready` o `partial`. El payload es
  `FIXTURE[mod]` sin `sources`, que pasa a `meta.sources`. `meta.read_at` = fecha de lectura del caso.
- **Errores:** `not_found` (caso o módulo inexistente), `module_building` (el módulo está en
  cualquier estado que no sea `ready` ni `partial`, incluido `failed`).
- **Usa de `data.js`:** `FIXTURE[mod]` completo. Payload por módulo:

| Módulo | Campos de `data` (además de `module` y `status`) | `meta.sources` |
| --- | --- | --- |
| `overview` | `name`, `symbol`, `chips[]`, `intro`, `token[]` (kv), `findings[]`, `gaps[]` | `solana-rpc`, `metaplex`, `market-aggregator` |
| `holders` | `holders` (texto), `supply[]` `{ cls, pct, label }`, `nodes{}` `{ x, y, pct, label, kind? }`, `links[]`, `groups[]` (kv) | `indexer`, `solana-rpc`, `service-labels` |
| `security` | `checks[]` `{ state, name, result, text, source, ev? }` | `solana-rpc`, `demo-score-provider` |
| `deployer` | `address`, `profile[]` (kv), `pattern` `{ level, text, criterion }`, `launches[]` `{ token, created, peak, now, dev, by, current? }`, `attribution`, `connections[]` (findings) | `indexer`, `solana-rpc` |
| `funding` | `groups[]` `{ label, hops[] }`; hop = `{ when, from, to, amount, tags[], ev?, note?, fromNote?, toNote? }` | `indexer`, `service-labels` |
| `social` | `partial: true`, `account_id`, `account[]` (kv), `handles[]` `{ date, text, chip? }`, `timeline[]` `{ when, onchain?, onEv?, account?, accEv?, accNote?, gone? }`, `gaps[]`, `note` | `x-account`, `wayback`, `archive-today` |
| `summary` | `blocks[]` `{ level, title, items[] }`; item = `{ text, ev?, why? }`; `gaps[]`, `note` | `derived from modules 01-06` |
| `watchlists` | nada | `watch-service` |
| `cases` | `cases[]` `{ id, subject, opened, last, evidence, status, current? }`, `live{}` (etiqueta a texto) | `case-store` |

Formas compartidas:

- **kv:** `{ k, v, note?, ev?, noteEv?, code?, addr? }`.
- **finding:** `{ level, text, ev? }`, con `level` = `fact`, `indication`, `hypothesis` o `weak`.
- **gap:** `{ tag, text, ev? }`. Tags que aparecen: `open`, `partial`, `trace`, `link`, `social`,
  `off-chain`.
- **link:** `{ id, from, to, level, type, title, ev[], reason, caveat }`. `from` y `to` son claves de
  `nodes`, no direcciones. `type` es texto para mostrar (`"Shared funding source"`, `"Timing only"`).
- Valores de `security.checks[].state`: `clear`, `detected`, `context`, `unverified`.
- Valores de `nodes[].kind`: `known`, `clu`, `fund`, `zero`, o ausente.
- Valores de `supply[].cls`: `pool`, `clu`, `oth`, `oth faded`, `rest` (son clases CSS).
- Tags de hop: `transfer`, `swap`, `liquidity`, `end`.
- Estados de `cases[].status`: `open`, `closed`, `archived`.

### `getLink(id, linkId)` · `GET /cases/{id}/links/{link_id}`

- **Recibe:** `id` del caso e id del vínculo (`f-subj`, `w2-w4`, `b7-c22`, etc.).
- **Devuelve:** el objeto link, igual al que viaja en `holders.links`. `meta.sources` =
  `["indexer"]`, `meta.read_at` = fecha de lectura del caso.
- **Errores:** `not_found` (vínculo inexistente).
- **Usa de `data.js`:** `FIXTURE.holders.links`.
- **Notas:** no valida el caso. Con un caso inexistente y un vínculo válido el mock rompe con una
  excepción (lee `read_at` de `undefined`); no hay sobre de error para eso.

### `getEvidence(id, evId)` · `GET /cases/{id}/evidence/{evidence_id}`

- **Recibe:** `id` del caso e id de evidencia (`E-01` a `E-16`, `S-01`, `S-02`).
- **Devuelve:** `{ id, kind, at, text, ref, cited_in }`. `kind` = `tx` o `social`. `cited_in` es un
  array con los nombres para mostrar de los módulos que la citan (`"Token overview"`), no sus ids.
  `meta.sources` = `["solana-rpc"]` si es `tx`, `["archive"]` si es `social`.
- **Errores:** `not_found` (evidencia inexistente).
- **Usa de `data.js`:** `EVIDENCE`, `MODULES` (nombres), `FIXTURE` entero (busca el id como texto).
- **Notas:** no valida el caso (misma excepción que `getLink`). `cited_in` no mira notas ni alertas.
  El front arma la cita como `id · at UTC · text · tx ref · case N, read AAAA-MM-DD`.

### `listNotes(id)` · `GET /cases/{id}/notes`

- **Recibe:** `id` del caso. Lo ignora: devuelve siempre la misma lista.
- **Devuelve:** array de `{ at, text, ev[] }`, de la más vieja a la más nueva. `meta.read_at` = ahora.
- **Errores:** ninguno.
- **Usa de `data.js`:** `SEED.notes`.

### `addNote(id, text)` · `POST /cases/{id}/notes`

- **Recibe:** `id` del caso (ignorado) y `text`. Se le hace `trim`; máximo 1.000 caracteres después
  del `trim`.
- **Devuelve:** la nota creada, `{ at, text, ev: [] }`, con `at` en `AAAA-MM-DD HH:MM` (UTC).
- **Errores:** `empty_note`, `note_too_long`.
- **Usa de `data.js`:** `SEED.notes` (estado inicial).
- **Notas:** no hay forma de adjuntar evidencia a una nota nueva, aunque las del seed la traen.

### `listSnapshots(id)` · `GET /cases/{id}/snapshots`

- **Recibe:** `id` del caso (ignorado).
- **Devuelve:** array de `{ id, at, by, values }`. `values` es un mapa de etiqueta para mostrar a
  texto para mostrar (`"Market cap": "$640K"`).
- **Errores:** ninguno.
- **Usa de `data.js`:** `SEED.snapshots`.

### `takeSnapshot(id)` · `POST /cases/{id}/snapshots`

- **Recibe:** `id` del caso (ignorado). Sin cuerpo.
- **Devuelve:** `{ id, at, by, values }`, con `id` = `snap-N`, `at` en `AAAA-MM-DD HH:MM`, `by` =
  `"you"` y `values` = copia de `FIXTURE.cases.live`. El front usa `data.id` para elegir el snapshot.
- **Errores:** ninguno.
- **Usa de `data.js`:** `FIXTURE.cases.live`, `SEED.snapshots`.

### `getShare(id)` · `GET /cases/{id}/share`

- **Recibe:** `id` del caso.
- **Devuelve:** `{ case_id, link, blocks, gaps, sources }`. `link` =
  `threadline.example/case/{id}?view=findings`; `blocks` y `gaps` son los del módulo `summary`;
  `sources` es la unión de las fuentes de los nueve módulos, y se repite en `meta.sources`.
  Nunca incluye notas.
- **Errores:** ninguno definido. Con un caso inexistente rompe con una excepción.
- **Usa de `data.js`:** `FIXTURE.summary.blocks`, `FIXTURE.summary.gaps`, `FIXTURE[*].sources`,
  `MODULES`.

### `listWatches()` · `GET /watches`

- **Recibe:** nada.
- **Devuelve:** array de `{ id, kind, target, rule }`. `kind` = `token`, `wallet` o `account`.
- **Errores:** ninguno.
- **Usa de `data.js`:** `SEED.watches`.

### `createWatch({ kind, target, rule })` · `POST /watches`

- **Recibe:** `kind`, `target` (se le hace `trim`) y `rule` (uno de los textos de
  `WATCH_RULES[kind]`).
- **Devuelve:** el watch creado, `{ id, kind, target, rule }`, con `id` = `w{timestamp}-{n}`.
- **Errores:** en este orden: `bad_kind`, `empty_target`, `bad_rule`, `duplicate`.
- **Usa de `data.js`:** `WATCH_RULES`, `SEED.watches`.
- **Notas:** es duplicado si ya hay un watch con el mismo `target` cuyo `rule` contiene el texto
  pedido (no compara `kind`). Los watches del seed traen varias reglas en un solo string, separadas
  por ` · `, con textos que no están en `WATCH_RULES`.

### `deleteWatch(watchId)` · `DELETE /watches/{id}`

- **Recibe:** id del watch.
- **Devuelve:** `{ id }`.
- **Errores:** `not_found`.
- **Usa de `data.js`:** `SEED.watches`.

### `listAlerts()` · `GET /alerts`

- **Recibe:** nada.
- **Devuelve:** array de `{ id, at, text, ev?, seen }`, la más nueva primero. `at` en `MM-DD HH:MM`,
  sin año.
- **Errores:** ninguno.
- **Usa de `data.js`:** `SEED.alerts`.

### `markAlertsSeen()` · `POST /alerts/seen`

- **Recibe:** nada. Marca todas las alertas como vistas.
- **Devuelve:** `{ unseen: 0 }`.
- **Errores:** ninguno.
- **Usa de `data.js`:** `SEED.alerts`.

### `DEMO_CASE`

Constante `"0142"`. El front la usa como id de caso inicial. No es una ruta.

## Diferencias entre el mock y el PRD

Lo que el mock tiene y la tabla "Contrato de API" del PRD no, o al revés:

- El mock agrega `GET /cases/{id}/notes`, `GET /cases/{id}/snapshots` y `POST /alerts/seen`.
- El PRD escribe `DELETE /watches`; el mock usa `DELETE /watches/{id}`.
- El mock agrega `meta.route` al sobre.
- El modelo de datos del PRD usa `strength` y `evidence_ids`; el contrato usa `level` y `ev`.
- El PRD da tipos de Link como enum (`shared_funding`, `token_transfer`, `timing`, `mixed`); el
  contrato manda `type` como texto para mostrar.
- El PRD pone `status` y `last_read_at` en Case; `getCase` no los devuelve.
- El PRD pone `id`, `author_id` y `created_at` en Note, y `watch_id` y `fired_at` en Alert; el
  contrato no los tiene.

## Lo que el contrato todavía no define

### Identidad y acceso

- Auth: no hay usuario, sesión ni token en ningún método. El ejemplo de `fetch` de los docs técnicos
  usa `credentials: "include"`, que sugiere cookies, pero no está decidido (pregunta abierta del PRD).
- De quién son los casos, notas, watches y alertas. `GET /watches` y `GET /alerts` no reciben nada.
- Quién puede abrir `GET /cases/{id}/share`: si es público, si lleva token, si se puede revocar, y
  cuál es la URL real de `link`.
- Códigos de error para no autenticado, sin permiso y rate limit.

### Transporte

- Códigos de estado HTTP para cada `error.code`, y si un error viaja con 200 o con 4xx/5xx.
- Forma del cuerpo de cada POST (`{ mint }`, `{ text }`): el mock recibe argumentos sueltos.
- El stream de `onStatus`: SSE o polling, ruta, formato del evento, si es por caso, reconexión y
  cuándo termina.
- Paginación y orden de las listas (notas, snapshots, watches, alertas, casos).
- Si `meta.route` es parte del contrato real o una ayuda del mock. El front lo muestra.
- El vocabulario de `meta.sources`: hoy mezcla ids (`solana-rpc`) con frases
  (`derived from modules 01-06`).
- Códigos de error genéricos: error interno, timeout de una fuente, validación de parámetros.

### Ids

- Ids de notas: no tienen. Tampoco autor, ni forma de editarlas o borrarlas.
- Ids de caso: `"0142"` es un string de cuatro dígitos; no se sabe cómo se genera ni si es por usuario.
- Ids de evidencia: si `E-xx` y `S-xx` son por caso o globales, y qué pasa después de `E-99`.
- Ids de vínculo: en el fixture se arman con claves de nodo (`f-subj`); no hay regla.
- Claves de `nodes` (`subj`, `w2`, `dep`): no hay regla para generarlas con wallets reales.
- Ids de snapshot (`snap-N`), watch (`w{timestamp}-{n}`) y alerta (`a4`): formato sin definir.

### Fechas

- Conviven cinco formatos: ISO 8601 (`opened_at`, `meta.read_at`), `AAAA-MM-DD HH:MM` (evidencia,
  notas, snapshots), `MM-DD HH:MM` sin año (alertas, hops, timeline), `AAAA-MM-DD` (launches, casos)
  y `MM-DD` (handles).
- Fechas dentro de texto: `"2026-03-12 17:05 UTC"`, `"read 2026-10-19 14:22"`.
- Rangos y fechas incompletas: `"2026-03-12 17:07 to 17:10"`, `"03-11 ??:??"`.
- La zona horaria no viaja en el dato; el front agrega `UTC` al mostrar evidencia.
- Cómo se resuelve el año en los formatos que no lo traen cuando un caso cruza de año.

### Montos y números

- Los montos son texto para mostrar, sin valor numérico ni unidad aparte: `"120.00 SOL"`, `"$1.84M"`,
  `"1.1% GRAIN"`, `"2.0% -> 38.40 SOL"`, `"0.8% + 20.00 SOL"`.
- Los conteos también: `"2,317 holders"`, `"18 items · 2 notes"`, `"34.6% in the top 10"`.
- Solo `pct` en `holders.supply` y `holders.nodes` es numérico.
- Sin definir: decimales, redondeo, moneda de las cifras de mercado y fecha de cada precio.
- `MODULES[].count` (`"3 findings"`, `"4 alerts"`) vive en la configuración del front, pero depende
  de los datos del caso.

### Direcciones y referencias

- Las direcciones viajan truncadas (`D3a9…7e2c`); solo el mint va completo. No hay campo con la
  dirección entera, y los textos (`reason`, `text`, `title`) la llevan ya truncada adentro.
- `evidence.ref` es una firma truncada (`2pXa…kW7c`) o un texto (`"3 transactions"`,
  `"archive capture 1 of 23"`): no hay firma completa ni URL que se pueda abrir.
- Una evidencia que agrupa varias transacciones (`E-08`) no lista cuáles son.
- Las etiquetas de servicios (`"Exchange hot wallet 7"`, `"Bridge deposit"`) no traen fuente por
  dato; solo `fromNote` / `toNote` = `"known service"` y `service-labels` en `meta.sources`.

### Texto y presentación

- Quién redacta la prosa: `reason`, `caveat`, `text`, `why`, `intro` y `note` son frases en inglés
  escritas a mano. No hay plantillas ni regla de idioma.
- `holders.nodes` trae coordenadas `x`, `y` para un lienzo de 760 x 460: no está dicho si el layout
  lo calcula el backend.
- `holders.supply[].cls` y `handles[].chip` son valores de presentación (clases CSS) en el payload.
- Las claves de `snapshot.values` y `cases.live` son etiquetas para mostrar; no hay esquema de qué
  valores se congelan.
- `MODULES`, `LEVELS` y `WATCH_RULES` son configuración del front; los docs técnicos dejan abierto
  si los sirve el backend.

### Comportamiento

- `POST /cases` sobre un caso existente: reabrir desde cache o rearmar. El mock siempre rearma.
- El campo `demo` en el backend real.
- `failed`: el mock no lo produce y `getModule` lo contesta como `module_building`. Falta su forma,
  si trae gaps y cómo se reintenta.
- Errores de caso inexistente en `getLink`, `getEvidence` y `getShare` (hoy son excepciones), y si
  `listNotes`, `addNote`, `listSnapshots` y `takeSnapshot` validan el caso.
- Notas, snapshots, watches y alertas son globales en el mock; falta su relación con caso y usuario.
- Notas nuevas con evidencia: `ev` siempre sale vacío.
- Watches: si `rule` es un texto libre, un enum o una lista; cómo se resuelve `target` (`$GRAIN`
  contra un mint, una dirección truncada, un `@usuario` contra un id de cuenta); qué es un duplicado.
- Alertas: no dicen qué watch las disparó, y marcar como vistas es todo o nada.
- El módulo `cases` lista todos los casos del usuario dentro de un caso; no existe `GET /cases`.
- El campo `partial: true` del payload de `social` duplica a `status`.

### Choques con las reglas de evidencia

El fixture tiene datos que las reglas del PRD no dejarían guardar. Hay que resolverlos antes de
modelar:

- Alertas sin `ev` y sin gap: `a4`, `a2`, `a1`.
- Findings de nivel `fact` sin `ev`: el segundo de `overview.findings` (autoridades revocadas).
- Findings e items de `summary` de nivel `indication` e `hypothesis` sin `ev` ni gap asociado; la
  alternativa va en `why`, como texto.
- Los gaps no tienen id ni módulo de origen, así que nada puede referenciarlos.
- El puntaje de terceros (`security`, "Provider score") trae su fuente como texto libre en `source`.
