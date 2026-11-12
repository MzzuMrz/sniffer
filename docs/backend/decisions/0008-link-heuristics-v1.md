# 0008 · Heurísticas de vínculo de la v1 y sus umbrales

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 3 del PRD ("¿Qué heurísticas de vínculo
entran en la v1 y con qué umbrales?").

## Contexto

El PRD da cuatro tipos de Link (`shared_funding`, `token_transfer`, `timing`, `mixed`) y las reglas
1 a 3. En el fixture, `shared_funding` se usa para el vínculo directo funder → wallet ("Shared funding
source", nivel `fact`), y `timing` para dos wallets que retiraron del mismo exchange. Son dos cosas
distintas: una transferencia directa es un hecho; compartir un exchange no prueba nada.

## Decisión

Tipos de Link del dominio (cambia el enum del PRD, con esta razón):

| Tipo | Qué lo crea | Nivel máximo |
| --- | --- | --- |
| `funding` | transferencia directa de SOL de una wallet a otra | `fact` |
| `token_transfer` | transferencia directa del token del caso, sin swap | `fact` |
| `mixed` | las dos anteriores entre el mismo par, en cualquier dirección | `fact` |
| `shared_service` | las dos recibieron de una misma cuenta etiquetada como servicio (exchange, bridge) | `weak` |
| `timing` | compras o fondeos dentro de la misma ventana, sin transferencia entre ellas | `weak` |

`shared_funding` del PRD no desaparece: es lo que se dice de un **Group** cuyos links `funding` salen
del mismo funder. El texto para mostrar ("Shared funding source") lo elige el presenter cuando el
funder fondea a dos o más wallets del caso.

Umbrales de la v1:

- Ventana de `timing`: 120 s entre compras, o el mismo slot. Fuera de eso no se crea el link.
- Wallet "fresca": primera transacción menos de 24 h antes de su primera compra del token. Es un dato
  del Finding, nunca un link.
- Group: componente conexa de links no `weak` con al menos dos holders del token. El funder entra al
  grupo solo si también es holder.
- `indication` de coordinación: grupo con funder común + compras en la misma ventana de 10 minutos.
  Lleva siempre la alternativa "un servicio de pagos u OTC fondeando clientes que no se conocen".
- Montos mínimos: una transferencia de menos de 0,01 SOL no crea `funding` (polvo y spam de memo).

## Consecuencias

- El enum de `type` del dominio no es el del PRD; el contrato manda texto para mostrar y no cambia.
- Los umbrales son parámetros con nombre en el código, testeados con los casos B y C de `cases.md`.
  Cambiarlos es un ADR nuevo.

## Notas de implementación (motor, 2026-11-12)

Al construir el motor (`docs/backend/engine.md`) cambiaron tres cosas. Este ADR sigue en propuesta,
así que se corrige acá:

- **El funder no es miembro del grupo**, aunque sea holder. La wallet que fondea a dos o más miembros
  es el vínculo del grupo (`hubs`), y su parte se muestra aparte. Con la regla anterior el funder de
  GRAIN (1,1 %) entraba y el grupo daba 19,5 %; `data.js` dice 18,4 %, con cuatro miembros, y "funder
  + exchange" como barra propia.
- **Ventana de servicio compartido: 60 minutos** (`sharedServiceWindowMinutes`). El caso B espera el
  par de holders a 39 minutos como link `weak` y ningún link para el par a 3 días; GRAIN y C tienen
  pares a 2 minutos y a 98 segundos.
- **Ventana para agrupar evidencia: 10 minutos** (`evidenceGroupWindowMinutes`). Retiros de un mismo
  servicio o compras de una misma ráfaga dentro de diez minutos son una sola evidencia (E-08 de GRAIN,
  E-05 y E-06 de C); más separados, cada uno es la suya (B).
- "Wallet fresca" se mide contra el movimiento que la vincula (el fondeo), no contra su primera
  compra: en GRAIN el fondeo llega antes que la compra y es lo que el link muestra.

Todos los umbrales viven en `api/src/engine/config.ts` y se testean en su borde.
