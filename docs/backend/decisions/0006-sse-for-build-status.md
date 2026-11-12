# 0006 · SSE para el estado de armado

Fecha: 2026-11-12 · Estado: aceptada (2026-11-12, al construir la API demo por pedido explícito) · Responde la pregunta 8 del PRD ("¿Polling o SSE?").

## Contexto

El mock expone `onStatus(fn)`: un evento `{ case_id, modules }` con el mapa completo de los nueve
estados en cada cambio, más uno al encolar (`inventory.md`). El front ya está escrito contra eventos
empujados. Un caso típico tarda hasta 60 s (objetivo del PRD) y cambia de estado unas 19 veces.

## Decisión

Server-Sent Events.

- Ruta: `GET /cases/{id}/events`, `Content-Type: text/event-stream`. Por caso, no global (el mock es
  global; esto es más restrictivo y el front ya filtra por `case_id`).
- Evento `status` con el mismo payload que `onStatus`, validado con `statusEventSchema`. Al conectar,
  el servidor manda primero el estado actual: el cliente nunca arranca a ciegas.
- `id:` de cada evento = número de secuencia del armado; con `Last-Event-ID` el servidor reenvía lo
  que falta. `retry: 2000`.
- Evento `done` cuando los nueve módulos están en `ready`, `partial` o `failed`; el servidor cierra.
- Los procesos de jobs publican por Redis pub/sub; el proceso HTTP reenvía.
- Fallback: `GET /cases/{id}` devuelve el mismo mapa de estados. Polling cada 2 s funciona sin
  cambios si un proxy corta SSE.

## Consecuencias

- `EventSource` no manda headers propios: la autenticación tiene que ir por cookie (ADR 0011).
- Hay que configurar el proxy para no bufferear `text/event-stream`.
- El evento `done` es un agregado al contrato: va a `contract-changes.md` cuando se implemente la
  etapa 5.

## Al implementarla

- Además del estado actual, el stream reenvía cada cambio que el cliente no vio, guardado en
  `build_events`: un cliente que conecta tarde ve los mismos eventos que `onStatus` en el mock (una
  carrera real que encontró el test de stream).
- El evento `done` y los status HTTP quedan propuestos en `contract-changes.md` (C17).
- `api/clients/http-api.js` implementa `onStatus` sobre este stream, con polling cada 2 s si no hay
  `EventSource` o si el stream se corta.
