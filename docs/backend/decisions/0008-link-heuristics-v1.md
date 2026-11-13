# 0008 · Heurísticas de vínculo de la v1 y sus umbrales

Fecha: 2026-11-12 · Estado: propuesta, **pendiente de ratificar por Thiago** (enmendada en la etapa de
hardening, 2026-11-13) · Responde la pregunta 3 del PRD ("¿Qué heurísticas de vínculo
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

## Enmienda de hardening (2026-11-13, pendiente de ratificar por Thiago)

El informe de auditoría (Anexo A, P1, P2 y P8) mostró que con un token y unas centésimas de SOL
cualquiera podía meter wallets ajenas en un cluster o fundir dos clusters. Cambia esto, sin bajar ningún
umbral existente:

- **Una transferencia del token es como mucho `indication`, nunca `fact`.** La transacción prueba que el
  token se movió, no por qué ni que las dos wallets sean de la misma persona. La tabla de arriba decía
  `fact` para `token_transfer` y `mixed`; para `token_transfer` ya no.
- **Polvo: debajo de `minTokenTransferBps` (10 puntos básicos del supply, 0,1 %) el link es `weak` y no
  une grupos.** Por qué 0,1 %: es el piso más bajo que separa los casos del informe. Los envíos de
  polvo de P1 y P2 son de 1 unidad base (un 10⁻¹⁵ del supply). La transferencia más chica que GRAIN
  espera como vínculo es w2 → w4, del 1,2 % del supply: doce veces el piso. Un piso de 1 % la dejaría a
  la par del umbral y un cambio de supply chico la tiraría; 0,1 % deja un orden de magnitud de cada lado.
  Comprar el 0,1 % del supply de un token chico cuesta dinero real, y ese es el punto: que contaminar
  un cluster cueste algo.
- **Una transferencia que nadie usó no arma grupo.** Si la wallet que recibe ya tenía historial propio,
  no movió el token después y no le devolvió nada a quien se lo mandó, el link existe (como
  `indication` o `weak`) pero no une. Una wallet nueva que recibe una parte real del supply sí cuenta.
- **Dos clusters nunca se funden por un solo link.** Si sacar un link entre dos miembros parte el
  componente en dos partes de dos o más miembros cada una, ese link no une (`withoutSingleBridges` en
  `group.components`). El link sigue a la vista; solo no fusiona.
- **Coordinación:** el fondeo de cada wallet tiene que ser anterior a su primera compra y estar dentro de
  la ventana (10 minutos); un intervalo negativo no produce hallazgo. El texto describe lo observado
  (cuántas wallets, de quién recibieron SOL, entre qué horas, cuánto después compró cada una) y nunca
  dice "acted in coordination".

GRAIN sigue dando Cluster A con cuatro wallets y 18,4 %; w4 entra por la transferencia de w2, que ahora
es `indication` (diferencia D-16 de `engine.md`). Los tests de `api/test/adversarial/engine-probes.test.ts`
fijan cada punto.
