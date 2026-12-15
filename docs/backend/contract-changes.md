# Cambios aditivos al contrato

Estado: **propuesta, sin aprobar**. Nada de esto está implementado, salvo:

- lo que C16 y C17 marcan como "Estado en la API demo" (errores del servidor y de la red, y el stream de
  estado, que no agregan campos a ningún payload);
- C06, C10, C12 y C19, implementados en la fase 3 porque la tarea los pidió (reglas por id, alertas con
  evidencia, puntaje de terceros con proveedor, cobertura de social). Son campos **opcionales**: el
  front no los lee, la paridad y el cliente HTTP comprueban que existan y después los sacan para
  comparar el resto con el mock, campo por campo. Cada sección dice qué quedó implementado.
- C16, C17 y C18 están implementados pero **pendientes de ratificar por Thiago**: el auditor señaló que
  funcionaban sin aprobación. Siguen como están hasta que responda; cada sección lo dice.
- C23, implementado en la etapa de hardening (OpenAPI 1.1.0 y 1.2.0): códigos de error nuevos y el token CSRF.
- C24 (análisis pagos, ADR 0027): **sin aprobar**, sin código.
- C26 (señales del caso, ADR 0029): **aprobado por la autoridad técnica** e implementado en OpenAPI 1.6.0.
- C27 a C30 (auditoría de producto del 2026-11-17, etapa 1 "confianza"): **aprobados por la autoridad
  técnica** e implementados en OpenAPI 1.4.0. Son aditivos: un valor real donde había un marcador (C27),
  dos campos opcionales (C28, C30) y un código de error (C29).

- C31 y C32 (etapa 2 "embudo"): **aprobados por la autoridad técnica** e implementados en OpenAPI 1.5.0.
  Son dos rutas que el mock no tiene: `GET /recent-cases` y `POST /events`.

**Quién aprueba (desde el 2026-11-17).** Los cambios del contrato son técnicos: los aprueba la autoridad
técnica, no Thiago. Lo que más abajo dice "pendiente de ratificar por Thiago" o "Para Thiago" es histórico y
pasa a decisión de la autoridad técnica.
- C20, C21 y C22, implementados en la etapa de producción (acceso con wallet, cola de la semana gratis
  y errores nuevos): rutas que el mock no tiene, un campo opcional y códigos de error que solo da el
  servidor real. El contrato publicado (OpenAPI 1.0.0) los incluye; `api-changelog.md` dice cómo usarlos.

Para el resto, `api/src/contract/` describe el contrato actual tal cual y sus schemas son estrictos, así
que rechazan cualquiera de estos campos. Cuando la autoridad técnica aprueba un cambio, se extiende el schema y se
agrega al fixture en el mismo PR.

Cada cambio dice qué problema del dominio resuelve (`domain-model.md`), cómo queda antes y después, y
por qué no rompe la UI actual.

## Cómo se comprobó que no rompen la UI

Se leyeron las vistas de `web/src/` (React). Leen los campos por nombre (`d.token`, `link.reason`,
`h.when`), así que un campo nuevo al lado de uno existente no cambia nada en pantalla. Hay cuatro
lugares que recorren claves y donde una clave nueva **sí** aparecería:

| Dónde | Qué recorre | Consecuencia |
| --- | --- | --- |
| `web/src/views/Holders.jsx:31` | `Object.entries(d.nodes)` | un nodo nuevo se dibuja; un campo nuevo **dentro** de un nodo, no |
| `web/src/views/Cases.jsx:83` | `Object.keys(d.live)` | una clave nueva en `live` agrega una fila a la comparación |
| `web/src/hooks/useCaseApp.js:66` | `Object.values(e.modules)` | un módulo nuevo cambia cuándo el caso figura armado |
| `web/js/mock-api.js:114` | `JSON.stringify(FIXTURE[m])` buscando `"E-xx"` | un campo nuevo que repita un alias suma ese módulo a `cited_in` |

Regla para todos los cambios de abajo: **ninguno agrega claves a `nodes`, `live`, `snapshot.values`
ni `modules`**. Lo nuevo va como campo hermano o como campo dentro de un objeto existente. Los
cambios que agregan alias de evidencia (C10) solo los repiten donde el módulo ya los cita.

## C01 · Direcciones completas al lado de las cortas

**Estado (2026-11-18):** la autoridad técnica aprobó **el mapa `addresses`** y está implementado en OpenAPI
1.8.0, en cada payload de módulo (`presenters/addresses.ts`). Los campos por objeto (`address`,
`from_address`, `to_address`, `address_full`) siguen sin aprobar: el mapa ya cubre copiar cualquier wallet,
también dentro de la prosa.

**Problema.** Las direcciones viajan truncadas (`D3a9…7e2c`). El dominio guarda la completa; sin ella
el usuario no puede abrir la wallet en un explorador ni copiarla, y dos direcciones distintas pueden
compartir la forma corta.

**Antes / después** (kv con `addr`, nodo, link, hop, deployer):

```jsonc
// overview.token[]
{ "k": "Deployer", "v": "D3a9…7e2c", "addr": true }
{ "k": "Deployer", "v": "D3a9…7e2c", "addr": true, "address": "D3a9…(44 caracteres)…7e2c" }

// holders.nodes.dep
{ "x": 330, "y": 400, "pct": 0, "label": "D3a9…7e2c (deployer, 0%)", "kind": "zero" }
{ "x": 330, "y": 400, "pct": 0, "label": "D3a9…7e2c (deployer, 0%)", "kind": "zero", "address": "<completa>" }

// holders.links[] y GET /links/{id}
{ "id": "dep-f", "from": "dep", "to": "funder", … }
{ "id": "dep-f", "from": "dep", "to": "funder", "from_address": "<completa>", "to_address": "<completa>", … }

// funding.groups[].hops[]
{ "from": "5Lf1…a9F3", "to": "D3a9…7e2c", … }
{ "from": "5Lf1…a9F3", "to": "D3a9…7e2c", "from_address": "<completa>", "to_address": "<completa>", … }

// deployer
{ "address": "D3a9…7e2c", … }
{ "address": "D3a9…7e2c", "address_full": "<completa>", … }
```

Para las direcciones que van dentro de la prosa (`reason`, `text`, `title`, alertas), cada payload
suma un mapa `addresses` de forma corta a completa: `{ "D3a9…7e2c": "<completa>" }`. Si dos
direcciones del mismo payload chocan en la forma corta, el presenter alarga ambas a 6 + 6.

**No rompe la UI.** Campos nuevos dentro de objetos que las vistas leen por nombre. `addresses` es un
campo nuevo del payload, no una clave de `nodes`.

## C02 · Firmas completas y URLs en la evidencia

**Estado (2026-11-17): implementado para transacciones (OpenAPI 1.7.0), aprobado por la autoridad técnica.**
`GET /cases/{id}/evidence/{evidence_id}` suma `signatures` (opcional) con las firmas completas de una
evidencia `tx`. Solo aparece donde se guardaron: casos live armados desde este cambio, no el caso de ejemplo
ni las filas viejas, que se completan al rearmar. La web abre cada una en Solscan (solo links: los términos de
su API no aplican y sus páginas no se pueden embeber). Sigue pendiente la parte social (`post_url`,
`capture_url`) y C01 (direcciones completas en los módulos).

**Problema.** `evidence.ref` es una firma truncada o un texto (`"3 transactions"`, `"archive capture
1 of 23"`). No se puede abrir ni verificar, y `E-08` agrupa tres transacciones sin decir cuáles.

**Antes / después** (`EVIDENCE[id]` y `GET /evidence/{id}`):

```jsonc
{ "kind": "tx", "at": "2026-03-12 17:07 to 17:10", "text": "three bonding-curve buys, 18.4% of supply", "ref": "3 transactions" }
{ "kind": "tx", "at": "2026-03-12 17:07 to 17:10", "text": "three bonding-curve buys, 18.4% of supply", "ref": "3 transactions",
  "signatures": ["<firma 1>", "<firma 2>", "<firma 3>"], "source": "helius-rpc", "read_at": "2026-10-19T14:22:00Z" }

{ "kind": "social", …, "ref": "archive capture 1 of 23" }
{ "kind": "social", …, "ref": "archive capture 1 of 23",
  "post_url": "https://x.com/…/status/…", "capture_url": "https://web.archive.org/web/2026…/https://x.com/…", "captured_at": "2026-03-12T17:40:02Z" }
```

**No rompe la UI.** El drawer (`web/src/components/Evidence.jsx`) lee `id`, `at`, `text`, `ref` y
`kind`; los campos nuevos no se muestran hasta que el front los use.

## C03 · ISO 8601 al lado de las fechas de pantalla

**Problema.** Conviven cinco formatos de pantalla, tres sin año y ninguno con zona. Un caso que cruza
de año no se puede ordenar, y `"03-11 ??:??"` no dice qué se sabe.

**Antes / después.** Cada fecha de pantalla gana un hermano ISO en UTC; cuando solo se conoce el día,
se dice con `*_precision`:

| Dónde | Campo existente | Campo nuevo |
| --- | --- | --- |
| evidencia | `at` | `at_iso`, y `at_end_iso` si es un rango |
| notas, snapshots | `at` | `at_iso` |
| alertas | `at` (`MM-DD HH:MM`) | `at_iso` (cuándo se disparó), `event_at_iso` (cuándo pasó) |
| hops | `when` | `when_iso`, `when_precision: "minute" \| "day"` |
| timeline social | `when` | `when_iso` |
| handles | `date` (`MM-DD`) | `date_iso` (`2026-03-11`) |
| launches | `created` | `created_iso` |
| casos guardados | `opened`, `last` | `opened_at`, `last_read_at` |
| kv con fecha en `v` | `v: "2026-03-12 17:05 UTC"` | `value` (C04) con `{ "type": "instant", "iso": … }` |

```jsonc
{ "when": "03-11 ??:??", "from": "Ua4r…Tx61", … }
{ "when": "03-11 ??:??", "when_iso": "2026-03-11T00:00:00Z", "when_precision": "day", "from": "Ua4r…Tx61", … }
```

**No rompe la UI.** Las vistas siguen mostrando `at`, `when` y `date`; `Cases.jsx:98` hace
`n.at.slice(5, 10)` sobre el campo viejo, que no cambia.

## C04 · Valores numéricos al lado de los formateados

**Problema.** Montos y conteos viajan como texto (`"120.00 SOL"`, `"$1.84M"`, `"2.0% -> 38.40 SOL"`,
`"2,317 holders"`). El dominio los tiene como `Amount` y `Usd`; el front no puede ordenar, sumar ni
comparar con un snapshot sin parsear texto.

**Antes / después.**

```jsonc
// funding hop: un monto por movimiento, con su dirección
{ "amount": "2.0% -> 38.40 SOL", … }
{ "amount": "2.0% -> 38.40 SOL", "amounts": [
    { "side": "out", "raw": "20000000000000", "decimals": 6, "asset": "<mint>", "share_of_supply": 2.0 },
    { "side": "in",  "raw": "38400000000",    "decimals": 9, "asset": "SOL" } ], … }

// kv con valor tipado
{ "k": "Market cap", "v": "$1.84M", "note": "peak $3.2M on 2026-03-16" }
{ "k": "Market cap", "v": "$1.84M", "note": "peak $3.2M on 2026-03-16",
  "value": { "type": "usd", "value": "1840000.00", "source": "market-aggregator", "read_at": "2026-10-19T14:22:00Z" } }

// holders y casos guardados
{ "holders": "2,317 holders", … }          → + "holder_count": 2317
{ "evidence": "9 items · 2 notes", … }      → + "evidence_count": 9, "note_count": 2
{ "peak": "$310K", "now": "$4.1K", … }      → + "peak_usd": "310000.00", "now_usd": "4100.00"

// cases.live y snapshot.values: lista hermana, no claves nuevas en el mapa
{ "live": { "Market cap": "$1.84M", … } }
{ "live": { "Market cap": "$1.84M", … },
  "live_fields": [ { "field": "market_cap_usd", "label": "Market cap", "display": "$1.84M", "value": "1840000.00", "read_at": "…" }, … ] }
```

`value` de kv es una unión discriminada por `type`: `instant`, `amount`, `usd`, `count`, `pct`,
`address`.

**No rompe la UI.** `live_fields` es hermano de `live`: `Cases.jsx:83` sigue recorriendo `live`, que
no cambia. El resto son campos nuevos en objetos leídos por nombre.

## C05 · Id en las notas, y evidencia al crearlas

**Problema.** Las notas no tienen id ni autor: no se pueden editar, borrar ni referenciar, y `addNote`
siempre devuelve `ev: []` aunque las notas del seed citan evidencia.

**Antes / después.**

```jsonc
{ "at": "2026-03-14 09:50", "text": "Funder pays the subject again…", "ev": ["E-12"] }
{ "id": "n_01JC…", "at": "2026-03-14 09:50", "at_iso": "2026-03-14T09:50:00Z", "text": "Funder pays the subject again…", "ev": ["E-12"] }
```

`POST /cases/{id}/notes` acepta `{ "text": …, "ev"?: ["E-12"] }`; un alias que no existe en el caso
responde `not_found`. Sin `author`: las notas son privadas del dueño del caso.

**No rompe la UI.** `Cases.jsx:98` usa `${i} ${n.at}` como key y no lee `id`.

## C06 · `rule_id` con parámetros en los watches

**Problema.** `rule` es texto: un watch del seed junta tres reglas en un string con ` · `, con textos
que no están en `WATCH_RULES`, y "duplicado" se decide con `includes` sobre texto. El motor de
vigilancia necesita saber qué regla evaluar y con qué umbral.

**Antes / después.**

```jsonc
{ "id": "w2", "kind": "wallet", "target": "D3a9…7e2c", "rule": "creates a token · sends more than 5 SOL" }
{ "id": "w2", "kind": "wallet", "target": "D3a9…7e2c", "rule": "creates a token · sends more than 5 SOL",
  "target_ref": { "address": "<completa>" },
  "rules": [ { "rule_id": "wallet.creates_token", "params": {}, "label": "creates a token" },
             { "rule_id": "wallet.sends_sol_over", "params": { "min_lamports": "5000000000" }, "label": "sends more than 5 SOL" } ] }
```

`WATCH_RULES` gana un hermano `WATCH_RULE_CATALOG` con `{ rule_id, kind, label, params }`.
`POST /watches` acepta además `rule_id` + `params`; si llega solo `rule` (texto), se resuelve contra el
catálogo como hoy. El catálogo completo está en `domain-model.md` (Watch).

**No rompe la UI.** `rule` sigue siendo el texto unido por ` · `. `Watchlists.jsx:49` recorre
`WATCH_RULES`, que no cambia.

**Estado: implementado (fase 3, ADR 0021).** `target_ref` y `rules` en cada watch, opcionales. El
catálogo vive en la API (`api/src/watch/catalog.ts`), no en `data.js`: cada label de `WATCH_RULES` es
una regla. `POST /watches` acepta `rule` (texto, como antes) o `rule_id` + `params`. Los textos del seed
que no están en `WATCH_RULES` se resuelven con alias explícitos; un texto que no nombra ninguna regla
no se adivina. "Duplicado" sigue decidiéndose como antes, para que la respuesta sea igual a la del
mock.

## C07 · `kind` semántico en `holders.supply`

**Problema.** `supply[].cls` son clases CSS (`"oth faded"`). El backend no debería elegir estilos, y
con datos reales necesita decir qué es cada tramo.

**Antes / después.**

```jsonc
{ "cls": "clu",       "pct": 18.4, "label": "cluster A (4 wallets)" }
{ "cls": "clu",       "pct": 18.4, "label": "cluster A (4 wallets)", "kind": "group", "group_id": "G1" }
{ "cls": "oth faded", "pct": 2.5,  "label": "funder + exchange" }
{ "cls": "oth faded", "pct": 2.5,  "label": "funder + exchange", "kind": "excluded" }
```

`kind` en `pool | group | top_other | excluded | rest`. El backend sigue mandando `cls` (derivado de
`kind` con una tabla fija) hasta que el front lo calcule. Lo mismo para los nodos: suma `role`
(`pool | service | group_member | funder | deployer | holder | former_holder`) y `group_id` al lado de
`kind`, que hoy también es una clase CSS (`Holders.jsx:35`).

**No rompe la UI.** `cls` y `kind` de nodos no cambian.

## C08 · Quién calcula `x` e `y` de los nodos

**Problema.** `holders.nodes` trae coordenadas para un lienzo de 760 × 460. Es presentación, pero el
contrato las exige y no se pueden quitar sin romper la UI.

**Propuesta.** En la v1, el backend las calcula: un layout determinista (mismo grafo, mismas
posiciones), con grupos juntos, cuentas conocidas a un costado y el tamaño ya usado por el front
(`7 + √pct × 8`) para evitar solapamientos. El payload suma la descripción del espacio:

```jsonc
{ "nodes": { … } }
{ "nodes": { … }, "layout": { "width": 760, "height": 460, "algorithm": "threadline-layered-v1" } }
```

Si más adelante el front quiere su propio layout, ignora `x`/`y`; quitarlos sería un cambio que rompe
y necesita versión. Las claves de `nodes` pasan a ser la dirección completa (no cambia la forma: hoy
son strings arbitrarios como `subj`).

**No rompe la UI.** `layout` es un campo del payload, no un nodo.

## C09 · Gaps con id, módulo y tipo

**Problema.** Los gaps no tienen id ni módulo de origen: un finding, una alerta o el summary no pueden
apuntar a un gap, y la regla de oro ("o un Gap que explique por qué falta") no se puede mostrar.

```jsonc
{ "tag": "trace", "text": "40 SOL into 8eZ1…44dQ from Ua4r…Tx61." }
{ "tag": "trace", "text": "40 SOL into 8eZ1…44dQ from Ua4r…Tx61.", "id": "G-03", "module": "funding", "kind": "trace_end" }
```

Findings, items de summary, links y alertas suman `gaps: ["G-03"]` cuando no tienen evidencia.

**No rompe la UI.** `GapList` usa `g.text` como key y muestra `tag` y `text`.

## C10 · Alertas con su watch y su evidencia

**Problema.** Una alerta no dice qué watch ni qué regla la disparó, y tres del fixture (`a4`, `a2`,
`a1`) no tienen evidencia ni gap.

```jsonc
{ "id": "a4", "at": "10-19 08:14", "text": "D3a9…7e2c funded a new wallet…", "seen": false }
{ "id": "a4", "at": "10-19 08:14", "text": "D3a9…7e2c funded a new wallet…", "seen": false,
  "watch_id": "w2", "rule_id": "wallet.funds_fresh_wallet", "case_id": "0142", "at_iso": "2026-10-19T08:14:00Z", "ev": ["E-17"] }
```

Los alias de `ev` son los del caso `case_id`. Una alerta sobre una wallet que no está en ningún caso
no lleva alias: lleva `signatures` (C02) directo.

**No rompe la UI.** `ev` ya es opcional en el contrato; el resto son campos nuevos.

**Estado: implementado (fase 3, ADR 0021), con otra forma para la evidencia.** Las alertas que escribe
el watch service traen `watch_id`, `rule_id`, `at_iso` y `evidence`, todos opcionales. La evidencia no
son alias de un caso: una alerta puede no tener caso. Es una lista de `{ kind: "tx", signature }`,
`{ kind: "capture", url, captured_at }` o `{ kind: "read", source, read_at }`, y `gap` (texto) cuando no
hay evidencia. Las alertas del seed siguen como en el fixture.

```jsonc
{ "id": "a1763000000000-3f9a1c", "at": "11-13 01:31", "text": "D3a9…7e2c sent 6.00 SOL to Rt5k…2mNa.", "seen": false,
  "watch_id": "w2", "rule_id": "wallet.sends_sol_over", "at_iso": "2026-11-13T01:31:07Z",
  "evidence": [ { "kind": "tx", "signature": "<completa>" } ] }
```

## C11 · Fuente de cada etiqueta

**Problema.** Regla 7: una etiqueta se devuelve con su fuente. Hoy las etiquetas de servicios viajan
como `fromNote: "known service"` y la fuente solo aparece como `service-labels` en `meta.sources`.

```jsonc
{ "from": "Exchange hot wallet 7", "fromNote": "known service", … }
{ "from": "Exchange hot wallet 7", "fromNote": "known service",
  "from_labels": [ { "label": "Exchange hot wallet 7", "category": "exchange", "source": "helius-wallet-identity", "read_at": "…" } ], … }
```

Igual en nodos (`labels`) y en kv con `addr`. Es una lista porque una dirección puede tener etiquetas
de varias fuentes que no coinciden (caso C).

**No rompe la UI.** Campos nuevos; `fromNote` sigue igual.

## C12 · Puntaje de terceros estructurado

**Problema.** Regla 6: el puntaje ajeno va con su fuente y qué mide; hoy es texto libre en `source`.

```jsonc
{ "state": "context", "name": "Provider score", "result": "82 / 100 from a demo provider", …, "source": "external provider (demo) · fetched 2026-10-19 · shown with its source" }
{ …lo mismo…, "provider": { "id": "rugcheck", "measures": ["authorities", "lp_status", "top_holder_share"], "value": 82, "scale": 100, "fetched_at": "2026-10-19T14:20:11Z", "url": "https://…" } }
```

**No rompe la UI.** Campo nuevo en el check.

**Estado: implementado (fase 3, ADR 0020)** para el chequeo de GoPlus, que no es un puntaje:
`provider: { id, name, url, measures, fetched_at }`, con `value` y `scale` opcionales para un proveedor
que sí dé un número. La fila sigue diciendo de quién es en `name` y `source`, como en `data.js`.

```jsonc
// caso 1001 de research/phase3-report.md
{ "state": "context", "name": "GoPlus check",
  "result": "per the provider: no mint authority · no freeze authority · metadata immutable · no transfer fee",
  "text": "GoPlus reports which token functions an authority can still use (…). It gives no score, … never combined with them.",
  "source": "GoPlus · fetched 2026-11-13 04:55 · shown with its source",
  "provider": { "id": "goplus", "name": "GoPlus", "url": "https://gopluslabs.io/token-security/solana/3tM2…pump",
                "measures": ["which token functions an authority can still use (…)", "the top holders", "the supply"],
                "fetched_at": "2026-11-13T04:55:47Z" } }
```

## C13 · Findings con id, alternativas y lo que falta

**Problema.** Un `indication` tiene que nombrar su alternativa y un `hypothesis` el dato que falta;
hoy eso viaja como prosa en `why` (summary) o no viaja (findings de overview y deployer).

```jsonc
{ "text": "Cluster A acted in coordination…", "why": "Alternative: a payout service…" }
{ "text": "Cluster A acted in coordination…", "why": "Alternative: a payout service…",
  "id": "F-07", "level": "indication", "alternatives": ["a payout service or OTC desk funding unrelated clients"] }
```

`confirm_with` para las hipótesis. Aplica a `findings[]`, `connections[]` y `summary.blocks[].items[]`.

**No rompe la UI.** `FindingList` usa `f.text` como key; `why` no cambia.

## C14 · Estado del caso y del módulo

**Problema.** `getCase` no devuelve `status` ni `last_read_at` del PRD, y un módulo `failed` hoy se
contesta como `module_building`, sin decir qué pasó.

- `GET /cases/{id}` suma `status` (`open | closed | archived`) y `last_read_at` (igual a
  `meta.read_at`).
- Error nuevo `module_failed` para un módulo en `failed`, con `error.gaps` (los gaps que explican la
  falla) y `error.retry_after` si se va a reintentar.

**No rompe la UI.** Campos nuevos. El front solo compara `error.code` contra `module_building`
(`docs/backend/inventory.md`); cualquier otro código muestra `error.message`, que es lo que tiene que
pasar con `module_failed`.

## C15 · Evidencia de lectura de cuenta (kind `account`)

**Problema.** "Mint and freeze authorities are revoked" es un `fact` sin `ev` en el fixture: lo prueba
una lectura del mint en un slot, no una transacción. El dominio la guarda como evidencia `account`.

**Propuesta.** `EVIDENCE[id].kind` admite `account`, con `account` y `slot`; alias `E-xx`.

**Rompe la UI a medias.** El drawer muestra `"Capture"` para todo lo que no es `tx`
(`Evidence.jsx:67`): se vería mal etiquetado. **No se emite hasta que el front lo soporte**; mientras
tanto el presenter manda esos findings sin `ev`, como el fixture.

## C16 · Errores que el mock no produce

**Estado: implementado, pendiente de ratificar por Thiago.**

**Problema.** Con la API real aparecen tres situaciones que el mock no tiene: un caso inexistente en
`getShare` (el mock se rompe leyendo `cases[id].read_at`), un error del servidor y un error de red.

**Propuesta.**

- `GET /cases/{id}/share` puede responder `not_found` (`No case {id}.`), como ya lo hacen `getLink` y
  `getEvidence`.
- Código `internal` (HTTP 500): el servidor no pudo armar una respuesta válida. Mensaje fijo, sin
  detalles; el detalle queda en el log.
- Código `network`: no lo emite la API, lo arma el cliente (`api/clients/http-api.js`) cuando no hay
  respuesta o la respuesta no es el sobre. Ya está pedido en `docs/docs-tecnicos.md` ("Pasar del mock al
  backend real", paso 5); acá solo se registra como código del contrato.

**Estado en la API demo.** `internal` y `network` ya existen, porque son la única forma honesta de
responder un error del servidor o de la red. `getShare` con un caso inexistente responde hoy 500
`internal`: la validación de salida rechaza `not_found` porque el contrato no lo permite en esa ruta.
Con este cambio aprobado pasa a 404 `not_found`.

**No rompe la UI.** El front solo distingue `module_building`; cualquier otro código muestra
`error.message`.

## C17 · Stream de estado y códigos HTTP

**Estado: implementado, pendiente de ratificar por Thiago.**

**Problema.** El mock expone `onStatus(fn)` pero no dice cómo llega el estado en el backend real, ni qué
status HTTP acompaña a cada error (`inventory.md`, "Transporte").

**Propuesta** (implementada en la API demo, ADR 0006):

- `GET /cases/{id}/events`, `text/event-stream`. Eventos `status` con `{ case_id, modules }` (el payload
  de `onStatus`), `id:` = número de cambio del armado, y un evento `done` con el mismo payload cuando los
  nueve módulos están en `ready`, `partial` o `failed`; después el servidor cierra. Reenvía desde el
  primer cambio, o desde `Last-Event-ID`.
- Status HTTP: 200 para lecturas, 201 para lo que crea (`POST /cases`, notas, snapshots, watches); 400
  para `invalid_mint`, `empty_note`, `note_too_long`, `bad_kind`, `empty_target` y `bad_rule`; 404 para
  `not_found`; 409 para `module_building` y `duplicate`; 500 para `internal`. El cuerpo es siempre el
  sobre.

**No rompe la UI.** `http-api.js` traduce el stream a `onStatus` y devuelve el sobre sea cual sea el
status. Efecto visible solo en las herramientas del navegador: la consola registra los 4xx como
"Failed to load resource".

## C18 · Modo explain, herramienta de depuración

**Estado: implementado, pendiente de ratificar por Thiago.**

**Problema.** Con el motor (`engine.md`), cada link, hallazgo, gap y chequeo sale de una regla, de unos
hechos y de unos umbrales. Para revisar un caso hace falta ver eso sin leer el código, y el contrato no
tiene dónde.

**Propuesta** (implementada, fuera del contrato): `GET /cases/{id}/modules/{module}?explain=1` responde
el mismo sobre, con `data` y `meta` idénticos, más un campo `explain` al lado del sobre, nunca dentro de
`data`:

```jsonc
{ "ok": true, "data": { … }, "error": null, "meta": { … },
  "explain": { "module": "holders", "items": [
    { "output": "f-subj", "kind": "link", "rule": "link.funding", "level": "fact",
      "evidence": ["E-05", "E-12"],
      "facts": ["5Lf1… -> 9cTe…", "6sLd…", "7be2…"],
      "thresholds": [{ "name": "minFundingLamports", "value": 10000000, "unit": "lamports" }] } ] } }
```

`output` es el id que el módulo muestra (el del link en la vista, `F-xx`, `G-xx` o el nombre del
chequeo). Tiene su propio schema (`api/src/presenters/explain.ts`) y se valida aparte del contrato.

**No rompe la UI.** Sin `explain=1` la respuesta es la de siempre (lo prueba `explain.test.ts`, y la
paridad sigue comparando todo). El front no lo usa; es para quien revisa un caso.

## C19 · Cobertura del historial social

**Problema.** Un historial social es una búsqueda, y puede ser incompleta: una fuente no respondió, no
se consultó (X sin aprobación) o cubrió solo una ventana. El payload de social no tiene dónde decirlo, y
"no se encontró nada" se confunde con "no se buscó".

**Antes / después.**

```jsonc
{ "account_id": "…", "account": [ … ], "handles": [ … ], "posts": [ … ], "gaps": [ … ], "note": "…" }
{ …lo mismo…,
  // caso 1007 ($BURNIE) de research/phase3-report.md
  "coverage": [
    { "source": "x-api", "what": "Mentions of the mint, the pinned post and renames by account ID are not in this module.",
      "outcome": "not_queried", "from": null, "to": null, "detail": "no X API key in this deployment" },
    { "source": "archive-today", "what": "Its captures are not in this module.", "outcome": "not_queried", "from": null, "to": null,
      "detail": "not integrated: it offers no API and its terms could not be read, see ADR 0019" },
    { "source": "token-metadata", "what": "links to X", "outcome": "answered", "from": null, "to": null, "detail": "links the account @BurnieSendersX" },
    { "source": "wayback", "what": "captures of @BurnieSendersX's profile and of its posts since 2026-03-25", "outcome": "answered",
      "from": "2024-04-15T10:32:13Z", "to": "2026-10-16T18:02:35Z", "count": 9,
      "detail": "9 profile captures, 4 read; captured posts not listed (the archive did not answer within the module's time limit); reading stopped at the module's time limit" } ] }
```

`outcome`: `answered` (con la ventana y la cantidad), `nothing` (respondió vacío), `failed` (no respondió:
además es un gap y el módulo queda `partial`) o `not_queried` (con el motivo). El módulo también lo
muestra como una fila "Sources read" en `account`, así que la UI actual ya lo ve sin leer el campo.

**Estado: implementado (fase 3, ADR 0019).** Opcional; solo en modo live.

**No rompe la UI.** Campo nuevo; la fila de `account` es un kv como los demás.

## C20 · Acceso con la wallet

**Problema.** La semana gratis reparte un análisis por wallet (`docs/tokenomics.md`, sección 1): el
backend tiene que saber qué wallet pide, sin pedirle una transacción (ADR 0022).

**Rutas nuevas** (el mock no las tiene):

```jsonc
// POST /auth/nonce { "wallet": "<base58>" }
{ "ok": true, "data": { "nonce": "<32 hex>", "message": "threadline.example wants you to sign in…", "expires_at": "2026-11-13T07:05:00Z" }, … }
// POST /auth/verify { "wallet": "<base58>", "message": "<el texto recibido, sin cambios>", "signature": "<base58, 64 bytes>" }
{ "ok": true, "data": { "wallet": "<base58>", "free_analysis_used": false }, … }   // y una cookie de sesión nueva
// GET /auth/me
{ "ok": true, "data": { "wallet": null, "free_analysis_used": false }, … }
// POST /auth/logout
{ "ok": true, "data": { "signed_out": true }, … }
```

Errores: `bad_request` (400), `nonce_invalid` (401: vencido, usado, de otra sesión o un mensaje que el
servidor no emitió), `bad_signature` (401).

**Estado: implementado.** **No rompe la UI.** Rutas nuevas; la web sigue funcionando sin entrar.

## C21 · La cola de la semana gratis

**Problema.** Los análisis nuevos esperan en una cola con posición visible ("you're #37 in line").

**Antes / después** (`POST /cases` y `GET /cases/{id}` en modo live, mientras el build espera o se arma):

```jsonc
{ "id": "1007", "mint": "…", "input": "…", "opened_at": "…", "modules": { … "queued" … } }
{ "id": "1007", "mint": "…", "input": "…", "opened_at": "…", "modules": { … "queued" … },
  "queue": { "state": "waiting", "position": 3, "free": true } }
```

`state`: `waiting` (con `position`, 1 es el próximo) o `building` (`position: null`). Desaparece cuando
el build termina. Y una ruta nueva:

```jsonc
// GET /queue
{ "ok": true, "data": { "free_total": 100, "free_used": 37, "free_left": 63, "closes_at": "2026-12-08T00:00:00Z",
  "open": true, "waiting": 4, "building": 5, "concurrency": 5 }, … }
```

**Estado: implementado.** **No rompe la UI.** Campo opcional y ruta nueva.

## C22 · Errores que solo da el servidor real

`POST /cases` (live) suma: `unauthenticated` (401, un mint nuevo sin wallet), `wallet_not_eligible`
(403, wallet sin transacciones previas), `history_unavailable` (503, no se pudo leer su historial),
`free_analysis_used` (403), `quota_exhausted` (403: cupo lleno o semana terminada; el mensaje dice
cuál). Cualquier ruta puede responder `rate_limited` (429, con `Retry-After`) y una escritura desde
otro origen, 403 `bad_request`.

**Estado: implementado.** **No rompe la UI.** El front solo distingue `module_building`; cualquier otro
código muestra `error.message`, que está escrito para el usuario. `errorCodeSchema` sigue siendo
exactamente lo que da el mock; estos códigos van aparte (`serverErrorCodeSchema`).

## C23 · Hardening: errores nuevos y token CSRF

**Problema.** El informe de auditoría (Anexo B) mostró escrituras sin protección CSRF, casos abiertos
para cualquier texto base58, notas y snapshots sobre casos inexistentes y filas sin tope.

**Cambio** (OpenAPI 1.1.0, aditivo):

- Header `x-csrf-token`: la API lo manda en cada respuesta de una sesión; todo `POST` y `DELETE` lo
  devuelve igual. Sin él, 403 `csrf_invalid`. El cliente (`api/clients/http-api.js`) lo hace solo: antes
  de la primera escritura pide `GET /auth/me`, y si una escritura vuelve con `csrf_invalid` reintenta
  una vez con el token nuevo.
- `POST /cases` (live): `invalid_mint` también cuando la dirección no es una cuenta mint en la cadena, y
  `chain_unavailable` (503) si no se pudo leer.
- `POST /cases/{id}/notes` y `POST /cases/{id}/snapshots`: `not_found` (404) si el caso no existe, y
  `limit_reached` (409) pasado el tope por sesión.
- `POST /watches`: `target_too_long` (400) y `limit_reached` (409).
- Los ids de caso nuevos en live son 12 caracteres `[a-z0-9]` al azar (antes, un contador). El front ya
  los trata como texto.

**Estado: implementado.** **No rompe la UI**: el front muestra `error.message` para cualquier código
que no sea `module_building`, y el header lo maneja el cliente.

**Agregado en hardening-2 (OpenAPI 1.2.0).** `POST /watches` responde `case_required` (409) en live
cuando la regla de cluster apunta a un mint sin caso: leer sus grupos es un análisis y no puede salir
gratis por un watch.

## C24 · Análisis pagos (ADR 0027) · sin aprobar, sin implementar

**Problema.** Fuera del cupo gratis, `POST /cases` responde `quota_exhausted` para siempre. Con el
cobro, tiene que decir cuánto, a dónde y con qué referencia pagar, y tiene que haber una forma de
presentar el pago.

**Propuesta** (aditiva, la próxima versión menor). Sigue las recomendaciones del ADR 0027; si se
elige otra opción ahí (por ejemplo, `POST /quotes` aparte), esto cambia:

1. `POST /cases` (live) responde **402 `payment_required`** cuando el mint es nuevo y la wallet no tiene
   cupo gratis, o cuando es un rebuild. El error suma un campo opcional `quote` (solo con ese código):

   ```jsonc
   { "ok": false, "data": null, "meta": { "route": "POST /cases" },
     "error": { "code": "payment_required", "message": "This analysis costs 20 USD. …",
       "quote": {
         "id": "q_8f3k2m9x1a7c", "mint": "…", "kind": "new",
         "treasury": "…", "reference": "…", "expires_at": "2026-11-13T12:02:00Z",
         "options": [
           { "currency": "USDC", "amount": "20.00", "raw": "20000000", "mint": "EPjF…Dt1v", "pay_url": "solana:…" },
           { "currency": "SOL", "amount": "0.1234", "raw": "123400000", "usd_price": "162.07",
             "price_source": "pyth SOL/USD", "price_read_at": "2026-11-13T12:00:00Z", "pay_url": "solana:…" } ] } } }
   ```

   Sin wallet sigue siendo `unauthenticated`; `free_analysis_used` y `quota_exhausted` dejan de salir en
   live después de la semana gratis.
2. **`POST /payments`** `{ quote_id, signature }`. Si el pago verifica, responde 201 con lo mismo que
   `POST /cases` (`case_id`, `mint`, `demo`, `modules`, `queue`). Errores:
   - `payment_pending` (409): la transacción no está finalizada todavía; reintentar con la misma firma.
   - `payment_mismatch` (400): monto, moneda, destino o referencia no coinciden, o la transacción falló.
   - `payment_expired` (410): pagada después del vencimiento (queda registrada para reembolso manual).
   - `signature_used` (409): esa firma ya pagó un análisis.
   - `not_found` (404): no hay cotización con ese id para esta sesión.
3. `GET /cases/{id}` y `POST /cases` de un caso pago: `queue.free` es `false` (ya existe).

**Alternativa considerada.** Un `POST /quotes` aparte, sin tocar el error. Se prefirió la cotización en el
error porque así lo pide el flujo (un pedido, una respuesta con todo); el detector de cambios del ADR 0026
tiene que tratar un campo opcional nuevo en `error` como aditivo, y si no lo hace se cambia el detector, no
el contrato.

**No rompe la UI.** El front muestra `error.message` para cualquier código distinto de `module_building`;
para cobrar de verdad necesita el botón de pago (armar la transferencia con la wallet, a partir de
`pay_url`) y llamar a `POST /payments`.

## C25 · `admin` en `/auth/me` (ADR 0028) · implementado

`GET /auth/me` y `POST /auth/verify` suman el campo opcional `admin: true` para una wallet de
`ADMIN_WALLETS`; para las demás no aparece. Aditivo (OpenAPI 1.3.0). **No rompe la UI**: un campo nuevo al
lado de los que la web ya lee.

## C27 · Link real en la vista compartida · aprobado e implementado (1.4.0)

**Problema.** `GET /cases/{id}/share` devolvía `link: "threadline.example/case/{id}?view=findings"`, el
marcador del mock: un dominio que no existe y una ruta que la web no maneja. Quien copiaba el link no
llevaba a nadie a ningún lado.

**Cambio.** En live, `link` es `<sitio>/?case={id}&view=findings`. El sitio es el host desde el que se
pidió con `AUTH_DOMAIN=auto` (el túnel cambia de URL en cada arranque), o `AUTH_URI` si está configurado.
Se usa `?case=` y no `/case/` porque el sitio es estático: no hace falta ninguna ruta nueva. En demo el
valor sigue siendo el del mock, palabra por palabra (lo compara el test de paridad).

**Esquema.** No cambia: `link` ya era un texto. **Web:** `?view=findings` abre el módulo de casos guardados
con la vista compartida, sin pasar por el gate. El PDF imprime el link del caso en la portada y en el pie.

## C28 · `eligible` en `/auth/verify` y `/auth/me` · aprobado e implementado (1.4.0)

**Problema.** La web prometía "1 free analysis" a cualquier wallet firmada; el chequeo de historial (ADR
0022) recién corría al pedir el análisis y respondía `wallet_not_eligible`, sin salida.

**Cambio.** Campo opcional `eligible: boolean | null` en live, con alguien firmado: `true` si la wallet
tiene una transacción anterior, `false` si no, `null` si no se pudo leer ahora. Una wallet admin: `true`.
No aparece sin sesión ni en demo. El chequeo es el mismo que el de `POST /cases` (cacheado en el usuario),
que sigue siendo el que decide.

**No rompe la UI.** Un campo nuevo al lado de los que la web ya lee; la web lo usa para no prometer lo que
la API va a negar ("new wallet · no free analysis").

## C29 · `daily_limit_reached` · aprobado e implementado (1.4.0)

**Problema.** Con el tope diario de créditos (`DAILY_CREDIT_CAP`) gastado, el chequeo del mint o del
historial fallaba y el usuario leía "Try again in a minute", cuando el tope recién vuelve a las 00:00 UTC.
Además un armado admitido sin margen gastaba un cupo gratis en lecturas que se iban a rechazar.

**Cambio.** `POST /cases` (live) responde **503 `daily_limit_reached`** con `Retry-After` (segundos hasta las
00:00 UTC) en dos casos:

- el tope del día ya está gastado: se chequea antes del chequeo del mint, del historial y del cupo gratis, y
  no se gasta nada;
- el tope rechaza el chequeo del mint o del historial: el error del proveedor dice que fue el tope del día
  (`scope: "day"`), así que no sale como "Try again in a minute".

Vale también para las wallets admin (ADR 0028). Un caso ya pedido sigue abriendo igual. Un día con algo de
margen todavía admite: cada lectura que pasa el tope se rechaza y el módulo lo dice en un gap. Rechazar
antes (por ejemplo, cuando no alcanza para un armado completo) frenaría los pedidos en la puerta, y el test
adversarial de inundación exige que el tope lo haga cumplir la capa de proveedores.

**No rompe la UI.** Los códigos de error son un conjunto abierto; el mensaje dice cuándo vuelve. La web no
ofrece "Try again" para este código.

## C30 · Qué pasó con un rearmado (`refresh`) · aprobado e implementado (1.4.0)

**Problema.** Un módulo `failed` decía "rebuilding the case reads it again", pero no había forma de
pedirlo desde la web, y `POST /cases` con `Cache-Control: no-cache` no decía si se iba a rearmar o no.

**Cambio.** Con `Cache-Control: no-cache`, `POST /cases` (live) suma el campo opcional
`refresh: { state: "queued" | "skipped", next_at }`. `queued`: se vuelve a leer. `skipped`: no, porque hay un
armado en curso (`next_at` null, ese armado es la respuesta) o el último es muy reciente (`next_at`: desde
cuándo se puede pedir, `REBUILD_MIN_INTERVAL_MS`). Sin el header, el campo no aparece. El cliente
`api/clients/http-api.js` suma `rebuildCase(mint)` (el mock no lo tiene: la web lo ofrece solo en live).

## C31 · `GET /recent-cases` · aprobado e implementado (1.5.0)

**Problema.** Sin cupo o sin una wallet con historial, no quedaba nada para hacer: los casos ya armados
eran públicos (se abren por id), pero no había forma de encontrarlos.

**Cambio.** Ruta nueva, sin sesión. Responde los casos que cualquiera puede abrir, del más nuevo al más
viejo: el último armado terminado y sin sesión de cada caso (ADR 0031). `limit` va de 1 a 50, con 20 por
defecto; fuera de ese rango, `bad_request`.

```jsonc
{ "ok": true, "error": null, "meta": { "read_at": "…", "sources": ["case-store"], "route": "GET /recent-cases" },
  "data": [ { "case_id": "k3j9x2m1q8zt", "mint": "9XUC…pump", "name": "Barbone Core", "symbol": "$BARCORE",
              "read_at": "2026-11-17T10:12:09.120Z", "status": "complete" } ] }
```

- **`name` y `symbol`:** texto del creador del token. Llegan sin caracteres de control ni invisibles, en una
  línea, con 40 caracteres como máximo, y `null` si el overview no los pudo leer.
- **`status`:** `partial` cuando algún módulo de ese armado quedó parcial o falló.
- **`read_at`:** la última lectura de sus módulos.

Nunca trae dueño, wallet, sesión ni notas.

**No rompe la UI.** Es una ruta nueva. El mock no la tiene: la web la usa solo si el cliente ofrece
`listRecentCases`.

## C32 · `POST /events` · aprobado e implementado (1.5.0)

**Problema.** No había forma de medir el embudo (auditoría del 2026-11-17).

**Cambio.** Ruta nueva para eventos anónimos (ADR 0030). No lee ni crea sesión, no pone cookie y no pide
token CSRF. Sí pasa por el límite por IP y por la guardia de origen, y acepta `text/plain` para
`navigator.sendBeacon`.

```jsonc
// cuerpo
{ "visit": "a1b2c3d4e5f6a7b8", "mode": "live",
  "events": [ { "name": "module_opened", "props": { "module": "holders" } } ] }
// respuesta 202
{ "ok": true, "data": { "accepted": 1 }, "error": null, "meta": { "read_at": "…", "sources": [], "route": "POST /events" } }
```

Reglas del cuerpo:
- **`visit`:** de 16 a 32 caracteres `a-z0-9`.
- **`events`:** de 1 a 20, con nombres de la lista cerrada del ADR 0030.
- **`props`:** hasta 6 claves `a-z_`, cada una con texto de hasta 64 caracteres, un número o un booleano.
- **Errores:** cualquier otra cosa responde `bad_request`, y un cuerpo de más de 16 KB, también.

La lectura es solo para el admin, fuera del contrato: `GET /internal/events/funnel?days=N`.

**No rompe la UI.** Es una ruta nueva. El cliente suma `recordEvents(body, { beacon })`.

## C26 · El caso en corto: `GET /cases/{id}/signals` · aprobado e implementado (1.6.0)

**Problema.** La vista del caso pone primero qué llama la atención, qué da tranquilidad y qué no se pudo
chequear (`web/mockups/case-simple.html`, variante 3; `docs/signals/prompt.md`). La web lo derivaba de los
payloads, pero sin el análisis del motor no puede leer una regla.

**Cambio.** Ruta nueva `GET /cases/{id}/signals` (ADR 0029):

```
{ gist, counts: { off, ok, na }, complete, items: [{ id, kind: "off"|"ok"|"na", title, why, level|null, ev: [alias], module }], more }
```

- Las líneas se calculan con el resumen y se guardan con él.
- Un módulo que falló aparece como línea `na`.
- `complete: false` mientras algo se arma.
- Hasta 15 líneas, el resto en `more`.
- Responde `not_found` si el caso no existe.
- El cliente expone `getSignals(id)`. El mock no la tiene: la web deriva.

**No rompe la UI.** Ruta nueva; la web la usa solo si existe y el caso está completo.

## Lo que el dominio necesita y no es un campo

- **El panel de vínculos lee el fixture.** `Holders.jsx:55` muestra `EVIDENCE[id].at` y `.text`
  importando `EVIDENCE` de `data.js`, no de la API. Con datos reales eso no existe en el cliente.
  Propuesta: `GET /cases/{id}/links/{link_id}` suma `evidence: [{ id, at, text }]` (aditivo) y el
  front lo usa. No es un cambio de contrato, pero bloquea salir del mock.
- **`deployer.pattern` es obligatorio.** Con menos de tres lanzamientos previos no hay patrón que
  describir (caso B). El presenter manda un `pattern` que lo dice ("1 earlier launch; no pattern is
  described below 3"), con `level: "fact"`. Hacer el campo opcional rompería la UI.
- **`meta.sources` mezcla ids y frases** (`derived from modules 01-06`). Propuesta: solo ids
  (`derived`), y `meta.source_names` con los nombres para mostrar.

## Para Thiago (histórico)

Desde el 2026-11-17 estas decisiones técnicas son de la autoridad técnica, no de Thiago. La lista queda como
registro de lo que se había pedido.

Lo que necesito que apruebes, en orden de urgencia (los primeros bloquean la etapa 4):

1. **C01 y C02**: direcciones y firmas completas. Sin esto no hay forma de verificar nada desde la UI.
2. **C03 y C04**: ISO y valores numéricos al lado de los de pantalla. Los textos de pantalla siguen
   igual; ¿preferís que el backend deje de mandarlos más adelante y el front formatee? (eso sí rompe).
3. **C08**: el backend calcula `x`/`y` en la v1. ¿Te sirve, o el front prefiere su propio layout?
4. **C05, C06, C09, C10**: ids en notas y gaps, `rule_id` en watches, alertas con su watch. Incluye
   que `POST /notes` acepte `ev` y que `POST /watches` acepte `rule_id` + `params`.
5. **C07**: `kind` semántico en `supply` y `role` en nodos; `cls` queda por compatibilidad.
6. **C11, C12, C13, C14**: fuentes de etiquetas y puntajes, alternativas de los findings, estado del
   caso y error `module_failed`.
7. **C15**: evidencia `account`. Requiere un cambio en el drawer antes de emitirse.
8. **Front, fuera del contrato**: que el panel de vínculos tome la evidencia de la API y no de
   `data.js`.
9. **Decisiones tuyas**: ¿`meta.route` es parte del contrato real o ayuda del mock? ¿El share es
   público por link o lleva token revocable?
10. **C16 y C17**: errores que el mock no produce (`not_found` en share, `internal`, `network`) y el
    stream de estado con sus status HTTP. Ya funcionan en la API demo (`docs/backend/for-thiago.md`).
11. **C18**: modo explain, fuera del contrato. Solo para avisarte que existe; no necesita nada del front.
12. **C06, C10, C12 y C19**: ya implementados como campos opcionales en la fase 3 (lo pidió la tarea).
    Si no los querés en el contrato, se sacan sin tocar el front.
13. **C20, C21 y C22**: acceso con wallet, cola y errores nuevos. Hacen falta en el front: el botón de
    conectar la wallet, la posición en la cola y mostrar los mensajes nuevos (`api-changelog.md`).
14. **C16, C17, C18 y la enmienda del ADR 0008**: ya implementados; el auditor marcó que nadie los
    ratificó. Necesito un sí o un no.
15. **C23**: token CSRF y errores nuevos del hardening (y `case_required` en watches); el cliente ya lo maneja.
16. **C24 y ADR 0027**: análisis pagos. Sin aprobar y sin código: es un documento de opciones.

Hasta que respondas, el backend implementa el contrato actual sin estos campos.

## C33 · `launches[].active`: cuánto tiempo siguió operando cada lanzamiento · aprobado e implementado (1.9.0)

**Problema.** El módulo 04 tenía `peak` y `now` por lanzamiento, pero en live siempre decían "not read" (ADR 0037).
Con CoinGecko se llenan. Falta lo que más dice de un lanzamiento anterior: hasta cuándo se operó de verdad.

**Cambio.** Campo opcional `active` en cada fila de `launches` (texto de pantalla), con CoinGecko encendido:

```jsonc
{ "token": "MOSS", "created": "2026-03-01", "peak": "$310K", "now": "$4.1K",
  "active": "last active 2026-03-04 · 3 days after launch", "dev": "sold 100% in 6 h", "by": "" }
```

- **Valores:** "still trading", "last active on launch day", "last active DATE · N days after launch" o
  "no day of real trading".
- **Día activo:** uno cuyo volumen llega al 1 % del día de más volumen del lanzamiento.
- **Cuándo falta:** sin CoinGecko, en la fila del token del caso y en payloads guardados antes de este cambio.

El Profile del deployer suma dos filas `kv`. Es el mismo esquema, así que no cambia el contrato:

- "Earlier launches' best peak" (`$310K`), con nota "MOSS on 2026-03-02 · daily high times today's supply · data
  provided by CoinGecko".
- "Still trading after 7 days" ("3 of 12 earlier launches"), con el criterio del día activo en la nota.

**No rompe la UI.** Es un campo opcional nuevo. El PDF lo suma a la línea de cada lanzamiento.

## C34 · `GET /launch-survival` y `GET /launch-survival/tokens`: el estudio de supervivencia · aprobado (1.10.0)

**Problema.** Sniffer dice qué pasó con los lanzamientos de **un** deployer (ADR 0037). No dice cuánto duran los
tokens en general por launchpad, ni si los de un lanzador en serie duran menos. El finding de lanzamientos usa como
alternativa una afirmación sin fuente.

**Cambio.** Dos rutas nuevas, sin sesión ni CSRF, con caché pública corta (ADR 0038).

- **`GET /launch-survival[?at=YYYY-MM-DD]`.**
  - Responde la última foto del estudio, o la de ese día. Un link compartido muestra siempre los mismos números.
  - `meta.read_at` es el momento de la foto; el payload trae la ventana de lectura.
  - Errores: `not_found` si no hay foto de ese día o todavía no hay ninguna, y `bad_request` si `at` no es una fecha.

```jsonc
{ "taken_at": "2026-12-09T00:30:00Z",
  "method": { "version": "1", "active_volume_pct": 1, "read_from": "2026-11-01T00:00:00Z", "read_to": "2026-12-09T00:00:00Z" },
  "launchpads": [ { "id": "pump.fun", "label": "pump.fun", "cohort": "chain", "launched": 1234567, "followed": 30120,
      "listed": 30001, "traded": 28410, "graduated": { "told": 30001, "count": 271, "pct": 0.9, "low": 0.8, "high": 1.0 },
      "trading": { "d1": { "told": 30001, "count": 2100, "pct": 7.0, "low": 6.7, "high": 7.3 }, "d7": …, "d30": … },
      "trading_traded": { "d1": …, "d7": …, "d30": … },
      "curve": [ { "day": 0, "told": 28410, "count": 28410 }, … ],
      "peak": { "median_usd": "4100", "p90_usd": "21000", "over_100k": { … } },
      "sample_permille": 25, "source": "coingecko", "launched_source": "helius-history" } ],
  "deployers": [ { "bucket": "0", "label": "first launch in 7 days", "followed": 5120, "trading": { "d1": …, "d7": … } } ],
  "weeks": [ { "week": "2026-11-02", "launchpad": "pump.fun", "followed": 7010, "d7": { … } } ],
  "coverage": [ { "launchpad": "meteora-dbc", "note": "launches CoinGecko lists; launches with no trade are not in it" } ] }
```

- **Tasas.** Cada una es `{ told, count, pct, low, high }`:
  - `told`: los tokens que se pueden juzgar;
  - `count`: los que cumplen;
  - `pct`: el porcentaje;
  - `low` y `high`: el intervalo Wilson al 95 %.
  - Con menos de 30 juzgados, `pct`, `low` y `high` son `null`.
- **`launched`:** el conteo en cadena (solo pump.fun), `null` para los demás.
- **`trading_traded`:** la base pareja entre launchpads, que son los tokens con al menos un día con volumen.
- **`curve`:** del día 0 al 30, sobre esa misma base.

- **`GET /launch-survival/tokens?launchpad=&outcome=&deployers=&cursor=&limit=`.** El drill-down de una cifra: los
  tokens seguidos, del más nuevo al más viejo, con `limit` de 1 a 50 (20 por defecto).
  - `outcome` es `d1|d7|d30` (siguió operando) o `faded7`.
  - `deployers` es `0|1-9|10+`.

```jsonc
{ "items": [ { "mint": "…pump", "name": "…", "symbol": "…", "launchpad": "pump.fun", "created_at": "…",
    "creator": "…", "earlier_launches_7d": 12, "state": "history", "peak_usd": "4100", "peak_at": "2026-11-03T00:00:00Z",
    "last_active_at": "2026-11-04T00:00:00Z", "trading": { "d1": true, "d7": false, "d30": false }, "graduated": false,
    "path": [[0, 1000], [1, 420]], "pool_url": "https://www.geckoterminal.com/solana/pools/…", "case_id": null,
    "source": "coingecko", "read_at": "…" } ],
  "next_cursor": "…" }
```

- **`name` y `symbol`:** se limpian igual que en C31.
- **`state`:** `history` (CoinGecko lista un pool) o `unlisted`.
- **`earlier_launches_7d`:** `null` fuera de pump.fun y en la primera semana del estudio (no hay 7 días contados detrás).
- **`path`:** el `high` de cada día de los primeros 30 en milésimas del pico, como `[día, milésimas]`. El día N son
  las 24 h desde N×24 h después de la creación (velas por hora, ADR 0038).
- **`pool_url`:** lleva cada cifra a su pool en GeckoTerminal.
- **`next_cursor`:** `<created_at en ms>:<mint>`; `null` en la última página.

**Errores.** 400 `bad_request` con un `at` que no es `YYYY-MM-DD` o un filtro desconocido; 404 `not_found` si no
hay foto (o no hay foto de ese día).

**Caché.** Las dos son lecturas públicas sobre nadie: sin sesión, sin cookie y sin `x-csrf-token`, con
`Cache-Control: public, max-age=60` y `CDN-Cache-Control: public, max-age=600`. Todas las demás respuestas de la API
pasan a llevar `Cache-Control: no-store` (ADR 0039).

**No rompe la UI.** Son rutas nuevas. El mock no las tiene: la web las usa solo si el cliente ofrece
`getLaunchSurvival`.

## C35 · `launches[].chart`: la forma de cada lanzamiento en sus primeros 30 días · aprobado (1.10.0)

**Problema.** Desde el rediseño, los lanzamientos anteriores del deployer se ven solo en el PDF y como texto. La
autoridad técnica pidió volver a mostrarlos en pantalla como mini-gráficos (2026-12-03).

**Cambio.** Campo opcional `chart` en cada fila de `launches` de `GET /cases/{id}/modules/deployer`, con CoinGecko
encendido:

```jsonc
{ "token": "MOSS", "created": "2026-03-01", "peak": "$310K", "now": "$4.1K", "active": "…", "dev": "…", "by": "",
  "chart": { "window_days": 30, "points": [[0, 210], [1, 1000], [2, 380]], "peak_day": 1, "last_active_day": 3,
             "pool_url": "https://www.geckoterminal.com/solana/pools/…", "read_at": "2026-12-03T15:00:00Z" } }
```

- **`points`:** pares `[día desde la creación, milésimas del pico]`, solo de los días con trades.
- **`peak_day` y `last_active_day`:** días desde la creación, `null` si no hay.
- **Cuándo falta:** sin CoinGecko, en el demo y en payloads guardados antes de este cambio. Sin `chart`, la fila
  sigue con su texto.

El Profile suma una fila `kv`, "Still trading after 30 days". Es el mismo esquema, así que no cambia el contrato.

**No rompe la UI.** Es un campo opcional nuevo.

## C36 · Consistent evidence and accounting · approved (1.11.0)

Requested 2026-12-09: implement the complete FUD audit correction. Additive fields only:

- `meta.build_id` on case reads; optional `build_id` query on module, evidence and signals reads pins the selected build. Existing callers continue to read their current build.
- Evidence may include canonical `movements` (signature, instruction, from, to, asset, raw), with one transaction alias per new transaction. Legacy grouped aliases remain readable.
- Holder custody details carry account/authority/program, classification, source, read time, vesting conditions and coverage. Unknown control is never an exchange or a proven lock.
- Structured concentration, creator activity and SOL reconciliation expose raw quantities, denominators, coverage and unresolved amounts alongside existing display fields.
- New builds store their evidence presentation separately from case-wide alias identity. Old snapshots and evidence stay available; a replay uses the corrected parser without rewriting historical exports.
- A PDF uses one build, lists missing sections/evidence, and uses only a public site URL.

No provider is enabled by this change. Targeted missing reads use existing provider budgets.

## Forensic audit follow-up · 2026-12-12

Internal facts will retain fee-only and failed transactions, their execution status, parsing gaps,
account-level token balances, and whether a history read includes failed transactions. Existing API
fields remain unchanged: limitations are returned through the existing gaps, completeness flags and
evidence text. No balance delta will be synthesized into a bridge transfer. An activity-rate label is
not an identified service for concentration exclusions. Native/token amounts must preserve nonzero
fractions and signs; transaction net balance changes must not be presented as isolated fee revenue.

Legacy history reads do not prove coverage of failed transactions. Legacy owner aggregates do not
prove continuity between different token accounts. Replays produce a new build; saved builds remain
immutable. Tests that assert fabricated bridge transfers must be replaced with assertions on the
observed balances, absence of fabricated movements, and explicit decoding gaps.

## C37 · Every module returns its limitations · approved (1.12.0)

The forensic audit found that some module gaps were persisted but only available through internal
diagnostics or a later summary. Every module may now include optional `gaps: [{tag, text, ev?}]`, using
the existing gap schema. Modules that already require `gaps` retain that requirement. New live builds
include their own analysis gaps, even when a limitation does not make the module partial. Existing
stored gaps are returned for legacy live payloads that lack the field. The PDF gathers limitations
from every module, including when the summary is unavailable. No existing field is removed or renamed.

C37 also adds optional `movement.market_operation_unverified: boolean`: an observed transfer whose
enclosing market instruction is unsupported. When true, it is not counted as a wallet transfer or a
trade. Existing operation enum values are unchanged.
Custody may include `account_reads: [{account, slot, read_at}]`, preserving the separate contract and
vault observations. A schedule evaluation does not imply these accounts were read atomically.

## C38 · Report snapshot, metadata and native SOL coverage

- `GET /cases/{id}` accepts the same optional `build_id` as module and evidence reads.
- Overview optionally returns `identity` with the unnormalized chain name and symbol, metadata account, slot, source and read time. Display fields remain compatible. It can also return `market_chart`, using the existing CoinGecko launch chart shape and the same build's captured daily readings.
- The SOL ledger adds optional coverage counts, per-row comparison availability, accounting issue labels, and exact program credits/debits in lamports. Existing rows and numeric fields remain readable. History completeness and arithmetic reconciliation are separate.

## C39 · Public mint archive and wallet-gated evaluator (1.14.0)

- `GET /recent-cases?mint=<address>` searches finished public cases for an exact Solana mint before applying the result limit. It returns an empty list if no finished public case matches. Each match includes the optional `build_id` for that finished build.
- `POST /cases?evaluate=true` requires a signed-in wallet before opening or starting a case. The evaluator uses this flag. Existing clients can continue to use the original `POST /cases` behavior.

## C40 · Whitelist (1.15.0)

- `POST /whitelist` with `{ email, wallet }` stores an email and a Solana wallet (ADR 0044). It answers
  `201` with `{ joined: true }`, also when the wallet was already on the list, and `bad_request` with a
  message that names the wrong field. Only the real API has it; the mock and `web/js/` do not change.
