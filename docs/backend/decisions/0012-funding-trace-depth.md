# 0012 · Profundidad del funding trace

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 9 del PRD ("¿Hasta cuántos saltos sigue el
funding trace antes de marcar un gap?").

## Contexto

El fixture sigue tres saltos hacia atrás desde el deployer (exchange → 8eZ1 → funder → deployer) y
marca como gap una entrada no seguida (40 SOL de `Ua4r…Tx61`) y la salida por un bridge. El costo de
seguir saltos crece rápido: cada wallet puede tener cientos de entradas.

## Decisión

- Hacia atrás: hasta **3 saltos** desde el deployer y desde cada funder de un grupo. Hacia adelante:
  hasta 2 saltos desde el deployer y los miembros de grupos.
- Por wallet se siguen las entradas de SOL que suman el 90 % de lo que la wallet movió hacia el caso,
  con un máximo de 5. Las que no se siguen quedan como Gap `trace_end` con monto y origen.
- El trace se corta, siempre con un Gap `trace_end` que dice por qué, cuando:
  - llega a un servicio etiquetado (exchange: "el cliente no es visible onchain"; bridge: "la
    visibilidad termina en el bridge", como pide el PRD);
  - la plata entra como otra cosa que SOL (un swap, como la wallet X del caso C): no se sigue el otro
    token;
  - la wallet no tiene transferencias de SOL entrantes (`funded-by` responde 404);
  - se alcanza la profundidad.
- Un corte nunca se presenta como origen: el texto dice dónde se cortó, no "de dónde salió la plata".

## Consecuencias

- Casos con mucha actividad pueden quedar con varios gaps `trace_end`; es el comportamiento buscado.
- La profundidad es un parámetro; cambiarla es un ADR nuevo, con el costo medido (ADR 0005).

## Notas de implementación (motor, 2026-11-12)

- Cada corte es un gap `trace_end` con `reason`: `service_exchange`, `service_bridge`, `coverage`
  (entradas no seguidas), `depth`, `non_sol_asset` (la plata entró como otro token, caso C) y
  `no_inflow`. El constructor de gaps rechaza un `trace_end` sin razón.
- El módulo funding queda `partial` solo cuando el corte es por un límite propio (`depth`,
  `non_sol_asset`): falta algo que se podría seguir. Un corte por visibilidad (exchange, bridge) o por
  cobertura es el final normal del trace y deja el módulo `ready`. Así salen GRAIN y B `ready` y C
  `partial`, como esperan `data.js` y `cases.md`.
- El salto que sale de un servicio lleva el gap donde termina el trace (`ends`).
