# 0033 · Ventana de lanzamiento (v0)

Fecha: 2026-11-17 · Estado: aceptada (autoridad técnica, 2026-11-17).

## Contexto

La auditoría de producto del 2026-11-17 encontró que la ventana de lanzamiento estaba en los datos que ya se
leen y no se usaba. Para encontrar el create, `readToken` lee las primeras 10 transacciones de la bonding
curve, con `slot` y `transactionIndex`, y solo se quedaba con el create. Ahí se ve qué pasó en el bloque de la
creación y en los siguientes: lo que buscan los launches "bundleados" (`docs/signals/research/`).

## Decisión

- **Sin pedidos ni créditos nuevos.** `readLaunchWindow` (`live/launch-window.ts`) lee la misma página, con el
  mismo pedido. Así las respuestas grabadas siguen sirviendo.
- **Hechos.** `launch_window` en `CaseFacts`, solo en live:
  - el slot del create;
  - compras co-firmadas por el creador;
  - compras cuyo fee pagó el creador;
  - compradores en el bloque del create y en los dos siguientes;
  - si la página quedó llena (`complete: false`).

  Las transacciones de lo que se marca se suman a los hechos, para que los hallazgos las citen.
- **Tres reglas:**
  - `finding.launch_cosigned` (fact): el creador firmó compras de otras wallets.
  - `finding.launch_fee_payer` (fact): el creador pagó el fee de compras de otras wallets.
  - `finding.launch_same_block` (indication): wallets distintas del creador compraron en el bloque de la
    creación, siempre con la alternativa de un bot de sniping.
- **Lo que no se afirma.** Ningún texto dice "bundle" ni "dueño". Una compra en los bloques siguientes no es
  una línea: hay snipers en casi todo lanzamiento.
- **Las propinas de Jito quedan afuera.** Identificar las tip accounts es una fuente nueva, y antes hay que
  revisar sus términos (proceso del ADR 0020).

## Consecuencias y lo que sigue

- Con 10 transacciones se ve el create y la primera ola. En 9XUC la página trajo el create y las nueve
  compras de los dos slots siguientes, así que hay más sin leer. La v1 lee la segunda página (unos 10
  créditos por caso) y el primer fondeo de los compradores tempranos.
- Con la memoria entre casos (ADR 0032), un comprador que aparece temprano en lanzamientos de muchos
  creadores es un dato propio, con su fuente.
