# 0003 · BullMQ para los jobs de módulo

Fecha: 2026-11-12 · Estado: propuesta

## Contexto

El PRD propone un job por módulo para que un módulo lento no frene a los demás. Los jobs leen fuentes
con límites de tasa distintos (la API de X responde 429 con `x-rate-limit-reset`; Helius, con
`Retry-After`; el `getTokenLargestAccounts` del RPC público está deshabilitado con
`x-ratelimit-method-limit: 0`, ver `research/shapes/`). El summary depende de que terminen los otros
seis. La vigilancia corre jobs periódicos y recibe webhooks.

Alternativa considerada: pg-boss (cola en Postgres, sin Redis). Ahorra una pieza de infraestructura,
pero no tiene limitador por grupo ni flujos padre-hijo, y los dos hacen falta acá.

## Decisión

BullMQ sobre Redis.

- Una cola por módulo y un `FlowProducer` por armado: el job `summary` es padre de los seis módulos de
  datos y corre cuando terminan, bien o `partial`.
- Limitador por proveedor (no por cola): todas las llamadas a X pasan por el mismo grupo, con el
  límite que publica la fuente.
- Reintentos con backoff exponencial y tope. Cuando se agotan, el job no tira el caso: termina el
  módulo como `partial` o `failed` con un Gap `source_unavailable` (regla 4).
- Cada cambio de estado de un job escribe `ModuleRun` en Postgres y publica el evento del stream
  (ADR 0006). Redis no es fuente de verdad: si se pierde, el caso se rearma desde Postgres.
- La vigilancia usa repeatable jobs de BullMQ y una cola para los webhooks entrantes.

## Consecuencias

- Hace falta Redis en desarrollo y en producción.
- Los tests de jobs usan un Redis real en contenedor; el dominio no depende de BullMQ.
- El límite de tasa queda en un solo lugar por proveedor, que es donde se mide el costo por caso.
