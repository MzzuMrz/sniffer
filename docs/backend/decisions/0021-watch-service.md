# 0021 · Watch service: proceso aparte, webhooks de Helius, jobs y reglas por id

Fecha: 2026-11-13 · Estado: propuesta · Implementa C06 y C10 de `contract-changes.md`.

## Contexto

El PRD pide que la vigilancia sea un proceso aparte de la API, con alertas en menos de 5 minutos desde
el evento. Hasta la fase 2, las reglas eran texto libre (los labels de `WATCH_RULES` de `data.js`) y
las alertas eran filas del seed. El riesgo es alertar un evento que no pasó, o alertarlo dos veces.

## Decisión

**Un proceso que solo escribe alertas.** `dist/watcher.js` (`pnpm watcher`) corre aparte de la API y
de los workers de módulos. Escribe alertas y su propia contabilidad (eventos recibidos, estado entre
corridas), nada más. La API sigue sirviendo `GET /alerts` desde la misma tabla. Necesita
`WATCH_WEBHOOK_AUTH` (16 caracteres o más); sin `WATCH_PUBLIC_URL` no registra el webhook y lo dice en
el log.

**Webhooks de Helius para wallets y tokens.** Un solo webhook `enhanced` cubre todas las direcciones y
mints vigilados. Un job lo sincroniza cada minuto (`WATCH_SYNC_INTERVAL_MS`) y solo lo edita cuando
cambia la lista (100 créditos por alta o edición). Helius manda de vuelta `authHeader` en cada entrega:
sin él la entrega se rechaza con 401. La respuesta de Helius trae ese secreto, así que de ella se guarda
solo el id del webhook, y el secreto se redacta como la key. Cada transacción se guarda una vez por
firma (`webhook_events`, firma única): una reentrega no se evalúa de nuevo. La respuesta sale apenas se
guardan los eventos y la evaluación sigue después; lo recibido y no evaluado (una caída en el medio) se
evalúa al arrancar.

**Jobs para lo que ningún webhook cubre.**

- Cuentas (`WATCH_SOCIAL_INTERVAL_MS`, 1 h): capturas nuevas de Wayback del perfil, cambios de
  username o bio entre dos capturas (con las dos como evidencia) y capturas de posts que nombran el
  mint.
- Concentración (`WATCH_CLUSTER_INTERVAL_MS`, 1 h): los grupos de wallets relacionadas del token
  (lectura de holders y motor, como en el módulo holders), comparados con la lectura anterior. Un grupo
  es el mismo si comparte al menos la mitad de sus miembros.
- La primera corrida de cada job solo anota dónde están las cosas: nada anterior a la vigilancia se
  alerta.

**Reglas por id con parámetros (C06).** El catálogo inicial es `WATCH_RULES`: cada label es una regla
con id y parámetros por defecto. Los textos libres del seed se resuelven a esas reglas (alias
explícitos; un texto que no nombra ninguna no se adivina). `POST /watches` acepta el label, como hasta
ahora, o `rule_id` y `params`. Cada watch guarda su destino resuelto (`target_ref`: dirección, mint o
handle).

| rule_id | Fuente | Dispara cuando |
| --- | --- | --- |
| `wallet.sends_sol_over` (`min_lamports`, 5 SOL) | webhook | La wallet manda en una transacción más que el mínimo |
| `wallet.creates_token` | webhook | Un `create` o `create_v2` de pump.fun cuyo `user` es la wallet |
| `wallet.funds_fresh_wallet` | webhook | Manda 0,01 SOL o más (`minFundingLamports`, ADR 0008) a una wallet cuya primera firma es esa transacción. Si eso no se puede leer, no alerta |
| `token.authority_or_metadata_change` | webhook | `SetAuthority` sobre el mint, o una actualización de metadata (Metaplex o Token-2022) |
| `token.new_pool` | webhook | Creación de pool con el mint en PumpSwap, Raydium CPMM, Raydium AMM v4 o Meteora DAMM v2 |
| `token.cluster_change_over` (`min_pct`, 0,5) | job | La participación de un grupo cambia más que el umbral, o aparece un grupo nuevo por encima |
| `account.new_capture` | job | Una captura nueva del perfil en Wayback |
| `account.profile_change` | job | Username o bio distintos entre la última captura y la anterior |
| `account.posts_about_mint` | job | Una captura nueva de un post de la cuenta que nombra el mint |

**Cada alerta lleva evidencia o un gap (C10).** La evidencia es la transacción, la captura o las dos
lecturas comparadas. Los textos describen el evento y nunca concluyen ("No conclusion is drawn from
it"). Lo que no se pudo leer no se alerta como si hubiera pasado.

**El mismo evento nunca dispara dos alertas.** Hay dos barreras: la firma única de los eventos y una
clave por alerta (`dedup_key`: regla, destino y firma o captura o lectura) única por sesión. Dos
instrucciones que coinciden en una misma transacción también dan una sola alerta.

**Medición.** Cada alerta guarda la hora del evento (block time, captura o lectura), la de llegada y la
de escritura. `GET /internal/alerts/latency` (con `INTERNAL_DIAGNOSTICS=true`) da p50, p95 y máximo de
las últimas 24 horas desde el evento y desde la llegada, contra el objetivo de 300.000 ms. Cada alerta
deja además una línea de log con los dos tiempos. En el test de integración, de la entrega del webhook a
la alerta en `GET /alerts`, el tiempo es de decenas de milisegundos.

## Consecuencias

- Webhooks: hace falta una URL pública con TLS y el `authHeader`. Sin URL, el servicio corre solo los
  jobs.
- Social sin X: las cuentas se vigilan solo por lo que archiva Wayback, cuando alguien lo archiva.
  Snapshots propios necesitan claves de SPN2; un snapshot de x.com sin la API sería scraping (ADR
  0019). Con X aprobado, la Activity API de X reemplaza al job de cuentas.
- Costo: cada lectura de concentración es un armado de holders (decenas a cientos de créditos por token
  vigilado y hora). Se mide al tener usuarios; el intervalo se configura.
- Un solo proceso: los jobs no se reparten entre réplicas. Con varias, hace falta un lock (Redis) por
  job.
