# API · changelog para el front

Cada versión publicada del contrato (`api/openapi/published/<versión>.json`, ADR 0026), qué cambia para
el front y cómo usarlo. El documento vigente es `api/openapi/openapi.json`; se genera del contrato y CI
falla si hay un cambio que rompe sin subir la versión mayor.

Reglas: una versión **mayor** rompe algo (un campo que desaparece, un valor nuevo en un conjunto
cerrado, un campo obligatorio nuevo en un pedido): se avisa acá antes de publicarla. Una **menor** solo
agrega (rutas, campos opcionales, códigos de error). Los códigos de error son un conjunto abierto: ante
uno desconocido, mostrar `error.message`.

## 1.15.0 · 2026-12-15 · whitelist (additive)

`POST /whitelist` with `{ email, wallet }` joins the whitelist (C40, ADR 0044): `201 { joined: true }`,
the same answer for a wallet already on it; `bad_request` names the wrong field. The browser client has
`joinWhitelist({ email, wallet })`. Nothing reads the list back.

## 1.14.0 · 2026-12-15 · mint archive and evaluator (additive)

An exact `mint` filter on `GET /recent-cases` returns finished public matches with their `build_id`.
The web evaluator uses `POST /cases?evaluate=true` to require a signed-in wallet even for cached cases.

## 1.13.0 · 2026-12-13 · report snapshot and reconciliation (additive)

Case reads can pin `build_id`. Overview may include original metadata, account provenance and a
dated CoinGecko market path. Creator SOL ledgers optionally expose protocol settlements, WSOL
balance effects, ordered comparisons and history coverage separately.

## 1.12.0 · 2026-12-12 · limitations in every module (additive)

Every module can return optional `gaps` using the existing `{tag, text, ev?}` shape. New live builds
return their own limitations, including open questions that do not change a module's readiness.
Legacy live modules without `gaps` return their stored module limitations. The screen and PDF can
show a module's limitations even if the summary has not finished. Existing required gap arrays stay
required; no existing field is removed. Optional movement `market_operation_unverified` flags an
observed transfer whose enclosing market action is unsupported. Custody may include `account_reads`
with separate account addresses, slots and read timestamps; these do not imply an atomic snapshot.

## 1.10.0 · 2026-12-03 · el estudio de supervivencia por launchpad y los mini-gráficos (aditiva)

Dos rutas públicas nuevas (C34, ADR 0038): cuánto siguen operándose los tokens de cada launchpad. Son
lecturas sobre nadie: no abren sesión, no devuelven `x-csrf-token` y llevan `Cache-Control: public,
max-age=60`.

- `GET /launch-survival[?at=YYYY-MM-DD]`: la foto más reciente del estudio, o la última de ese día (un
  link compartido no cambia sus números). Por launchpad: lanzados (pump.fun, contados en cadena), seguidos,
  listados, con al menos un día de operación, graduados, operando a 1, 7 y 30 días (sobre todos y sobre los
  que operaron), la curva día 0 a 30 y el pico. Además el corte por lanzamientos previos del creador
  (`deployers`, pump.fun) y la semana. Cada tasa es `{told, count, pct, low, high}`: `pct`, `low` y `high`
  (intervalo de Wilson al 95 %) son null con menos de 30 casos. 404 `not_found` si todavía no hay foto.
- `GET /launch-survival/tokens?launchpad&outcome&deployers&cursor&limit`: los tokens detrás de una cifra,
  del más nuevo al más viejo, cada uno con su forma (`path`), su pool en GeckoTerminal (`pool_url`) y el
  caso público si hay uno (`case_id`). `outcome` es `d1`, `d7`, `d30` o `faded7`; `deployers`, `0`, `1-9` o
  `10+`. 400 `bad_request` ante un filtro desconocido.

Cada fila de `launches` en `GET /cases/{id}/modules/deployer` puede sumar `chart` (C35): la forma de los
primeros 30 días del lanzamiento, `points` como `[día, milésimas del pico]`, más `peak_day`,
`last_active_day`, `pool_url` y `read_at`. Falta sin CoinGecko, en la fila del token del caso y en payloads
anteriores. El Profile del deployer suma la fila "Still trading after 30 days" cuando CoinGecko está prendido.

Todas las demás respuestas pasan a llevar `Cache-Control: no-store` (un proxy que cachea por defecto no sirve
la respuesta de un visitante a otro, ADR 0039).

Qué hacer en la UI:

- Página pública del estudio con las cifras, su intervalo, fuente y fecha, y "Powered by CoinGecko" con link,
  en tamaño 10 o más, junto al dato (`attribution`).
- Un mini-gráfico por lanzamiento en Deployer research cuando la fila trae `chart`; sin `chart`, el texto de hoy.

## 1.9.0 · 2026-12-02 · hasta cuándo se operó cada lanzamiento (aditiva)

Cada fila de `launches` en `GET /cases/{id}/modules/deployer` puede sumar `active` (C33, ADR 0037): cuánto
tiempo siguió operándose ese lanzamiento, leído de las velas diarias de CoinGecko. Valores: "still trading",
"last active on launch day", "last active 2026-03-04 · 3 days after launch" o "no day of real trading".
Falta sin CoinGecko, en la fila del token del caso y en payloads guardados antes de este cambio.

Con CoinGecko encendido también cambian valores, no formas:

- `peak` y `now` de cada lanzamiento dejan de decir "not read".
- El Profile del deployer suma dos filas `kv`: "Earlier launches' best peak" y "Still trading after 7 days".
- La nota del pico en el overview nombra a CoinGecko.
- `meta.sources` del módulo incluye `coingecko`.

Qué hacer en la UI:

- Mostrar `active` donde se muestra la fila (hoy, el PDF).
- Si `meta.sources` incluye `coingecko`, mostrar "Powered by CoinGecko" con link a coingecko.com junto al
  módulo, en tamaño 10 o más (términos de CoinGecko 4.3).

## 1.8.1 · 2026-11-18 · la semana gratis contra muchas wallets (sin cambio de forma)

Rutas, campos y códigos no cambian (ADR 0035). `POST /cases` rechaza en dos casos nuevos, con códigos que ya
existían:

- `wallet_not_eligible` también cuando la primera transacción de la wallet es del inicio de la semana gratis en
  adelante. El mensaje dice la fecha. `/auth/me` ya da `eligible: false` desde que firma.
- `free_analysis_used` también cuando la conexión ya tomó sus análisis gratis (3 por defecto). El mensaje
  sugiere probar sin VPN.

Qué hacer en la UI: mostrar `error.message`, como con cualquier error. La línea de la wallet con
`eligible: false` ya no dice "sin transacciones": dice que hace falta una transacción anterior a la semana gratis.

## 1.8.0 · 2026-11-18 · las wallets se copian enteras (aditiva)

Cada payload de `GET /cases/{id}/modules/{module}` suma `addresses` (C01, la parte del mapa): cada forma corta
que el payload muestra (`5Lf1…a9F3`), con la dirección completa. Una forma que comparten dos direcciones
(address poisoning) nunca aparece: solo sus formas largas, distintas. Falta en payloads guardados antes de este
cambio y en módulos que no muestran direcciones. Qué hacer en la UI: juntar los mapas de los módulos leídos y
volver copiable cada forma corta que aparezca en un mapa (la web lo hace al hacer clic sobre la wallet).

## 1.7.1 · 2026-11-18 · el producto se llama Sniffer (sin cambio de forma)

El título del documento pasa a "Sniffer API" (ADR 0034). Rutas, campos y códigos no cambian. Cambian algunos
textos que devuelve la API: el mensaje para firmar dice "Sign in to Sniffer.", la nota del resumen empieza con
"Sniffer explains", la memoria entre casos dice "earlier Sniffer case" y el link de ejemplo usa
`sniffer.example`. Qué hacer en la UI: nada. Ningún texto se compara literalmente.

## 1.7.0 · 2026-11-17 · firmas completas en la evidencia (aditiva)

`GET /cases/{id}/evidence/{evidence_id}` suma `signatures` (C02): las firmas completas de una evidencia de tipo
`tx`, para abrirlas en un explorador. No aparece en el caso de ejemplo ni en evidencia guardada antes de este
cambio. Qué hacer en la UI: un link por firma (la web usa `https://solscan.io/tx/<firma>`).

## 1.6.0 · 2026-11-17 · el caso en corto (aditiva)

`GET /cases/{id}/signals` (C26, ADR 0029): qué llama la atención, qué da tranquilidad y qué no se pudo
chequear, cada línea con su nivel, su evidencia y el módulo donde está el detalle; un gist de hasta tres líneas.
`counts` cuenta líneas, no es un puntaje. Qué hacer en la UI: usarla cuando `complete` es `true` (antes,
derivar o esperar), mostrar los conteos como rótulos y llevar cada línea a su módulo. `http-api.js` suma
`getSignals(id)`.

## 1.5.0 · 2026-11-17 · embudo (aditiva)

Dos rutas que el mock no tiene (C31, C32). Nada se rompe.

- **`GET /recent-cases?limit=N`** (1 a 50, 20 por defecto). Devuelve los casos que cualquiera puede abrir,
  del más nuevo al más viejo: `{ case_id, mint, name, symbol, read_at, status }`.
  - `name` y `symbol` son texto del creador del token: mostralos como tales (entre comillas, por ejemplo).
    Pueden venir en `null`.
  - `status` es `complete` o `partial`.
  - En el cliente: `api.listRecentCases(limit)`.
  - Qué hacer en la UI: ofrecer esta lista a quien no tiene cupo, ni wallet, ni un contrato en la mano.
- **`POST /events`** registra eventos anónimos del embudo (ADR 0030). Responde 202 `{ accepted }`. No usa
  sesión ni cookie, y no pide token CSRF.
  - En el cliente: `api.recordEvents({ visit, mode, events }, { beacon })`. Con `beacon: true` usa
    `navigator.sendBeacon`, para mandar al cerrar la página.
  - Si falla, nunca tira error: devuelve el sobre `network`.
  - No mandes direcciones, mints ni ids de caso en `props`.

## 1.4.0 · 2026-11-17 · confianza (aditiva)

Lo que pidió la auditoría de producto del 2026-11-17 (C27 a C30). Nada se rompe.

- **`GET /cases/{id}/share`**: en live, `link` es la URL real del caso, `<sitio>/?case={id}&view=findings`
  (C27). En demo no cambia.
- **`POST /auth/verify` y `GET /auth/me`** suman `eligible` (C28), solo en live y con alguien firmado:
  `true`, `false` (la wallet no tiene transacciones anteriores: no puede usar el análisis gratis) o `null`
  (no se pudo leer ahora). Qué hacer en la UI: no prometer el análisis gratis cuando es `false`.
- **`POST /cases`** suma el código **`daily_limit_reached`** (503, con `Retry-After`) cuando el tope diario
  de créditos no alcanza para un armado más (C29). Qué hacer en la UI: mostrar el mensaje (dice a qué hora
  vuelve) y no ofrecer reintentar.
- **`POST /cases` con `Cache-Control: no-cache`** suma `refresh: { state, next_at }` (C30): `queued` o
  `skipped`, con desde cuándo se puede pedir otra vez. `http-api.js` lo expone como `rebuildCase(mint)`.

## 1.3.0 · 2026-11-16 · wallets admin (aditiva)

`GET /auth/me` y `POST /auth/verify` suman `admin: true` cuando la wallet está en `ADMIN_WALLETS` (ADR
0028): analiza sin cupo ni límites, salvo el tope diario. Para cualquier otra wallet el campo no aparece.
La web lo usa para mostrar "admin · no limits" al lado de la wallet.

## 1.2.0 · 2026-11-13 · hardening-2 (aditiva)

`POST /watches` suma **`case_required`** (409): en modo live, un watch de token con la regla de cluster
(`token.cluster_change_over`) solo se acepta sobre un mint que ya tiene caso. Leer los grupos de un token
es un análisis; antes se podía tener gratis a través de un watch. Qué hacer en la UI: mostrar el mensaje
("Open this token's case first…") y ofrecer abrir el caso. En demo no cambia nada.

## 1.1.0 · 2026-11-13 · hardening (aditiva)

Lo que pidió el informe de auditoría (C23). Nada se rompe; dos cosas piden atención del front.

**Token CSRF en las escrituras.** Cada respuesta de una sesión trae el header `x-csrf-token`; todo
`POST` y `DELETE` lo tiene que devolver igual. Sin él la API responde 403 `csrf_invalid`. Con
`api/clients/http-api.js` no hay que hacer nada: lo toma de las respuestas, pide `GET /auth/me` antes de
la primera escritura y reintenta una vez si la sesión cambió. Si el front llama a `fetch` por su cuenta:

```js
const me = await fetch(`${API}/auth/me`, { credentials: "include" });
const csrf = me.headers.get("x-csrf-token");
await fetch(`${API}/cases/${id}/notes`, {
  method: "POST", credentials: "include",
  headers: { "content-type": "application/json", "x-csrf-token": csrf },
  body: JSON.stringify({ text }),
});
```

**La cookie es `SameSite=Lax`.** El sitio y la API tienen que compartir dominio (`threadline.example` y
`api.threadline.example`); desde otro sitio la cookie no viaja.

**Errores nuevos**, con `error.message` listo para mostrar:

| Código | Status | Cuándo | Qué hacer en la UI |
| --- | --- | --- | --- |
| `csrf_invalid` | 403 | Escritura sin el token de su sesión | Lo resuelve el cliente; si persiste, recargar |
| `invalid_mint` | 400 | También: la dirección no es un mint en la cadena (live) | Mostrar el mensaje |
| `chain_unavailable` | 503 | No se pudo leer la cadena para comprobar el mint | Reintentar en un minuto |
| `not_found` | 404 | Nota o snapshot de un caso que no existe | Mostrar el mensaje |
| `limit_reached` | 409 | Tope de notas, snapshots o watches de la sesión | Mostrar el mensaje |
| `target_too_long` | 400 | El objetivo del watch pasa el máximo | Mostrar el mensaje |

**Otros cambios visibles.** Los ids de caso nuevos en live son 12 caracteres al azar. Un caso no se
rearma más de una vez cada 15 minutos aunque se pida con `Cache-Control: no-cache` (responde el armado
en curso). En live, GoPlus, la cuenta de holders de Jupiter y Wayback están apagados hasta tener
permiso escrito: el módulo lo dice como un gap más.

## 1.0.0 · 2026-11-13 · primera versión publicada

El contrato del mock (`web/js/data.js` y `web/js/mock-api.js`) sin cambios, más:

**Campos opcionales** (el front no necesita leerlos): `target_ref` y `rules` en los watches (C06),
`watch_id`, `rule_id`, `at_iso`, `evidence` y `gap` en las alertas (C10), `provider` en el chequeo de
terceros (C12), `coverage` en social (C19), `queue` en un caso (C21).

**Acceso con la wallet** (C20). Para pedir un análisis nuevo en modo live hay que entrar con la wallet.
Lo que ya funciona sin entrar sigue igual: abrir casos analizados, notas, snapshots, watches.

```js
// 1. Pedir el mensaje para la wallet conectada
const { data } = await post("/auth/nonce", { wallet: publicKey.toBase58() });
// 2. Firmarlo: signMessage, nunca signTransaction
const signature = await wallet.signMessage(new TextEncoder().encode(data.message));
// 3. Mandarlo tal cual; la respuesta deja una cookie de sesión nueva (credentials: "include")
const me = await post("/auth/verify", { wallet: publicKey.toBase58(), message: data.message, signature: bs58.encode(signature) });
// me.data = { wallet, free_analysis_used }
```

`GET /auth/me` dice quién entró; `POST /auth/logout` sale. Al entrar, las notas y watches de la sesión
anónima pasan a la wallet. El mensaje vence a los 5 minutos y sirve una vez: si falla con
`nonce_invalid`, pedir otro.

**Cola de la semana gratis** (C21). En modo live, `POST /cases` de un mint nuevo devuelve el caso con
`queue: { state: "waiting", position: 3, free: true }`; `GET /cases/{id}` lo actualiza (el polling cada
2 s o el stream de estado ya existentes alcanzan). Mostrar "You're #3 in line" mientras `state` es
`waiting`; cuando pasa a `building`, los módulos empiezan a cambiar como siempre. `GET /queue` da el
cupo: `free_left`, `closes_at`, `open`.

**Errores nuevos** (C22), todos con `error.message` listo para mostrar:

| Código | Status | Cuándo | Qué hacer en la UI |
| --- | --- | --- | --- |
| `unauthenticated` | 401 | Mint nuevo sin wallet | Pedir conectar la wallet |
| `wallet_not_eligible` | 403 | La wallet no tiene transacciones previas | Mostrar el mensaje |
| `history_unavailable` | 503 | No se pudo leer el historial de la wallet | Reintentar en un minuto |
| `free_analysis_used` | 403 | La wallet ya usó su análisis gratis | Mostrar el mensaje |
| `quota_exhausted` | 403 | Cupo lleno o semana terminada | Mostrar el mensaje |
| `rate_limited` | 429 | Demasiados pedidos | Esperar `Retry-After` segundos |
| `nonce_invalid`, `bad_signature` | 401 | Firma vieja, usada o que no coincide | Volver a firmar |

En modo demo nada de esto cambia: cualquier mint abre el caso 0142 sin entrar.

## 1.11.0 · 2026-12-09

C36 / ADR 0040: `meta.build_id` y parámetro opcional `build_id` en módulos, evidencia y señales; versiones de evidencia por armado con movimientos y posición de instrucción; contabilidad de SOL y actividad del creador en deployer/funding; custodia y vesting con fuente y fecha. Campos anteriores conservados.
