# 0023 · La semana gratis: cola con cupo, FIFO, uno por wallet, cinco a la vez

Fecha: 2026-11-13 · Estado: propuesta · Implementa la sección 1 de `docs/tokenomics.md`.

Revisión del 2026-12-15 (autoridad técnica, para la evaluación de la hackatón Long Tail): el tope por wallet
pasa a ser configurable con `FREE_PER_WALLET` (1 por defecto; 0: sin tope por wallet). El índice único parcial
`analysis_queue_one_free_per_user` se reemplaza por uno común (migración 0017): el tope se cuenta bajo el mismo
lock de admisión que el cupo y el tope por conexión, así que dos pedidos a la vez no lo pasan. Con el tope
apagado siguen valiendo el cupo total, el tope por conexión (`FREE_PER_IP`), la wallet con historial, los límites
por minuto y `DAILY_CREDIT_CAP`.

## Contexto

100 análisis gratis en total durante la primera semana, FIFO con la posición visible, uno por wallet,
un mint repetido no gasta cupo, cinco análisis en paralelo como máximo y anti-bot (firma + una
transacción previa). Hasta la fase 3, `POST /cases` en modo live armaba enseguida y, pasado un minuto,
cualquier visitante volvía a armar un caso ya analizado.

## Decisión

**Qué hace `POST /cases` en live.**

| Pedido | Respuesta | Cupo |
| --- | --- | --- |
| Mint con caso (esperando, armándose o armado) | El caso tal como está, con su lugar en la cola si espera | no gasta |
| Mint con caso y `Cache-Control: no-cache` | Un rearmado a la cola (sin cupo); pide wallet | no gasta |
| Mint nuevo sin sesión de wallet | 401 `unauthenticated` | — |
| Wallet sin transacciones previas | 403 `wallet_not_eligible`; no entra a la cola | — |
| Historial de la wallet ilegible | 503 `history_unavailable`; no entra sobre una suposición | — |
| Wallet que ya usó su análisis gratis | 403 `free_analysis_used` | — |
| Cupo lleno o semana terminada | 403 `quota_exhausted` (el mensaje dice cuál) | — |
| Mint nuevo, wallet habilitada | 201, el caso con `queue: { state: "waiting", position }` | 1 |

Reabrir ya no rearma solo: un caso analizado se sirve desde la base (PRD: reabrir en menos de 1 s); los
datos frescos son un rearmado explícito, que después de la semana gratis es lo que se paga.

**Atomicidad.** Reservar el lugar, abrir el caso y crear el build pasan en una sola transacción bajo un
advisory lock de Postgres: dos pedidos nunca toman el último lugar (un test lo prueba con dos wallets a
la vez), y si dos personas piden el mismo mint nuevo, la segunda recibe el caso de la primera. Un
índice único parcial asegura un análisis gratis por usuario.

**Despacho.** Cada build de live espera en `analysis_queue`. Un despachador (en cada réplica de la API;
uno despacha a la vez con `pg_try_advisory_xact_lock`) libera los lugares de los builds terminados y
encola los módulos de los que esperan, por orden de llegada, hasta `BUILD_CONCURRENCY` (5) armándose en
todo el cluster. Corre cada `QUEUE_TICK_MS` (1 s) y apenas entra un pedido. Un build que pasa
`QUEUE_BUILD_TIMEOUT_MS` (10 min) libera su lugar (un worker que murió).

**Posición visible.** `GET /cases/{id}` y `POST /cases` traen `queue: { state, position, free }`
mientras espera o se arma (C21). `GET /queue` da el cupo total, usado, libre, el cierre, cuántos
esperan y cuántos se arman.

**Anti-bot.** "Al menos una transacción previa" se lee en Helius (una página de una firma, 10 créditos)
la primera vez que la wallet pide un análisis. Un sí queda guardado; un no se vuelve a mirar después de
10 minutos.

**Configuración.** `FREE_QUOTA_TOTAL` (100), `FREE_WEEK_ENDS_AT` (ISO; sin él, la semana termina solo por
cupo), `FREE_PER_WALLET` (1; 0: sin tope por wallet, revisión del 2026-12-15), `BUILD_CONCURRENCY` (5).

## Consecuencias

- Con p50 de 14,8 s por caso (fase 3) y 5 a la vez, la cola procesa unos 20 casos por minuto: los 100
  gratis, pedidos de golpe, terminan en unos 5 minutos y el último espera eso (estimación, no medida).
- Después de la semana, un mint nuevo responde `quota_exhausted` hasta que exista el pago (fuera de esta
  etapa). Los casos analizados siguen abriendo gratis para todos, con o sin wallet.
- El demo no usa cola ni pide wallet: sigue igual al mock.
