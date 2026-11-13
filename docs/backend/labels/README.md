# Etiquetas de verdad para el mapa de holders

Pares de wallets etiquetados a mano para medir el motor de evidencia contra la realidad: para cada par,
si el mapa de holders debería unir esas dos wallets o no. Son 10 tokens reales de la fase 3 y 131 pares
(59 `link`, 72 `no_link`). **Todas están en `status: "proposed"`: son propuestas con su evidencia, no
la última palabra.** Las tiene que revisar una persona antes de usarlas para decidir algo.

`api/src/tools/labels-eval.ts` (`pnpm labels:eval`) compara las etiquetas con lo que predijo el motor y
da precisión y recall.

## Los 10 tokens

| Caso | Token | Pares (link / no_link) | Por qué |
| --- | --- | --- | --- |
| 1001 | $21 | 9 (2 / 7) | Sin cluster. Dos exchanges (F7p3, HBQ2) fondean a varios top holders; una sola transferencia directa de SOL entre top holders y el fondeo del deployer. |
| 1002 | $mihao | 17 (10 / 7) | Sin cluster (16 links, todos débiles). El deployer reparte 0,53 % del supply a una docena de wallets; 7jMx manda polvo a decenas de holders (revisado en la fase 1); un envío de polvo desde una dirección que imita a otra. |
| 1003 | $ANSEM | 20 (10 / 10) | El cluster más grande (84 miembros, 60,2 %), armado sobre todo con polvo. Tiene el bridge revisado en la fase 2 y, en esta base, una orden de deBridge que le llega a un holder. |
| 1006 | $updog | 8 (2 / 6) | Cluster chico (2 wallets) con SOL y token entre ellas; un exchange (5tzF) fondea a tres top holders. |
| 1007 | $BURNIE | 20 (12 / 8) | Tres clusters: uno con transferencias reales, otro que mezcla SOL real y polvo. Dos exchanges y bridges en el trace. |
| 1010 | $FOOD | 9 (3 / 6) | Dos clusters chicos; uno pasa por el deployer (SOL real a una wallet, polvo a otra). |
| 1012 | $Pockyify | 10 (1 / 9) | Sin cluster. **El caso del exchange:** siete top holders retiraron SOL de 5tzF; tres, 5 SOL cada uno en cuatro minutos, y compraron en el mismo slot. |
| 1013 | $UTANG | 9 (2 / 7) | Token en curva con un cluster de 2 sostenido por SOL de un top holder; 5tzF fondea a cuatro top holders. |
| 1014 | $Figure | 9 (4 / 5) | Cluster de 3 con su fondeador, revisado a mano contra el RPC público en la fase 1: el positivo más firme. |
| 1017 | $ROOMCON | 20 (13 / 7) | **El fondeador común fuera de los holders:** 9aun mandó 5 SOL a tres top holders en 45 segundos y 7 SOL a cuatro el 07-17, sin tener el token. Además, el deployer reparte supply real y una dirección imita a 9aun. |

Quedaron afuera 1004, 1005, 1008, 1009, 1011, 1015, 1016 y 1018 a 1020 (estos tres tienen 1 a 4
holders: no hay pares que etiquetar). El demo 0142 no se usa.

## Formato

Un archivo por caso, `<case_id>.json`:

| Campo | Qué es |
| --- | --- |
| `case_id`, `mint`, `symbol` | El caso. |
| `status` | `proposed` (como salió de acá) o `reviewed` (una persona lo revisó). |
| `criteria_version` | `labels-v1`: los criterios de abajo. Si cambian, se sube la versión. |
| `supply_raw`, `decimals`, `deployer`, `created_at` | Leídos de la cuenta del mint y de la transacción de create. |
| `picked_because` | Por qué se eligió el token. |
| `notes` | Lo que conviene saber al revisar. |
| `left_out` | Pares que se miraron y **no** se etiquetaron porque los datos no alcanzan para decidir, con el motivo. |
| `short_collisions` | Formas cortas de este archivo que comparten otra dirección en los datos (ver advertencias). |
| `pairs` | Los pares. |

Cada par:

| Campo | Qué es |
| --- | --- |
| `id` | `<case_id>-NN`. |
| `a`, `b` | Direcciones completas. El orden no importa. |
| `a_short`, `b_short` | Las formas cortas (`XXXX…YYYY`), que son las claves de los nodos del mapa. El script las valida contra `a` y `b`. |
| `expect` | `link` o `no_link`. |
| `type` | Solo en `link`: `funding`, `token_transfer`, `mixed` (los tipos del dominio, ADR 0008). |
| `min_level` | Solo en `link`: el nivel más bajo que una persona aceptaría (`fact` o `indication`). |
| `category` | De dónde sale la etiqueta (abajo). |
| `why` | Una línea. Es lo que imprime el script en cada FP y FN. |
| `context` | Cuánto del supply tiene hoy cada wallet (de la lista de holders leída). |
| `evidence` | Las transacciones: firma, hora, slot, de quién a quién, monto (SOL, o % del supply con las unidades crudas), de qué historial salió (`read_from`) y otros programas que invoca la transacción, si hay. Más, según el caso, lecturas de actividad (firmas por hora), qué historial se leyó de cada wallet y qué es la cuenta (pool, curva). |

## Criterios (`labels-v1`)

Todo sale de `raw_responses` de `threadline_p3final`: las respuestas crudas de Helius
(`getTransactionsForAddress`, `getProgramAccountsV2`, `getMultipleAccounts`). `module_results`, que es
la predicción, no se usó para proponer etiquetas. Las transferencias se leyeron con un parser propio,
distinto del de `live/transactions.ts`: el SOL, de las instrucciones `transfer` del System Program
(externas e internas); el token, de los balances de token antes y después de cada transacción.

**Qué wallets entran.** Los 20 mayores holders sin pools, curvas ni cuentas de programa; el deployer;
las wallets que mandaron o recibieron de ellas 0,1 % del supply o más; los que les mandaron SOL
directo. Para el SOL entre dos wallets, cualquier holder actual.

**`link`** (se espera un vínculo):

- `direct_sol` → `funding`, `fact`: una transferencia directa de 0,01 SOL o más de una wallet a otra,
  en una transacción que no es un swap. Ninguna de las dos es un servicio, un pool o una cuenta de
  programa.
- `direct_token` → `token_transfer`, `indication`: una transferencia directa del token del caso de
  0,1 % del supply o más, sin pool, curva, AMM ni agregador en la transacción.
- `mixed` → `mixed`, `fact`: las dos cosas entre el mismo par.
- `deployer_funding` → `funding`, `fact`: SOL al deployer antes del create.
- `outside_funder` → `funding`, `fact`: SOL de una wallet que no tiene el token a un holder (1017).

**`no_link`** (no debería haber un vínculo que una grupos):

- `dust`: transferencias del token por debajo del 0,1 % del supply, sin ninguna transferencia real
  entre el par.
- `address_poisoning`: polvo desde una dirección que imita a otra con la que la wallet sí operó.
- `shared_service`: las dos recibieron SOL del mismo servicio y no hay transferencia entre ellas.
- `program_account`: un pool o una curva y una wallet que operó con él.
- `bridge`: SOL que llega en una transacción de un programa de bridge.
- `no_transfer_seen`: dos top holders sin ninguna transferencia entre ellos en las ~54.000
  transacciones guardadas. Quiere decir "en lo que se leyó", no "nunca".

**Servicio.** Una wallet con 100 firmas o más en una ventana de una hora guardada, o con una página de
100 transacciones que abarca menos de una hora (el umbral de `highActivityPerHour`, ADR 0017). Sin
datos de actividad, una wallet cuenta como persona, salvo que fondee holders de otros tokens sin
relación: ahí no se puede decidir y el par queda en `left_out`.

**`no_link` y los links débiles.** `no_link` dice que el par no debería tener un link que pueda unir
grupos. Un link `weak` en un par `no_link` es correcto según las reglas (regla 3: servicio compartido
o timing), así que en la variante "non-weak" no cuenta como error; en la variante "any" sí, porque
esa variante mide cuánto ruido muestra el mapa.

**Qué no se etiqueta.** Dos wallets fondeadas por el mismo fondeador que no es un servicio (DSPw y 4onF
en 1017, 72wU y E8GB en 1013): el vínculo pasa por el fondeador y el mapa las une a través de él, no
directo. Se etiqueta cada par fondeador–wallet. Tampoco lo que no se puede decidir con los datos
guardados; cada archivo lo lista en `left_out`. En resumen:

- Fondeadores sin datos de actividad que aparecen en más de un token: D8cJ (1007, fondea al deployer y
  a dos holders antes del create, y a un holder de 1004), 8DfH (1001 y 1012), BmFd (1012 y 1003), FWzn
  (1014 y 1003), u6PJ (1007 y 1014), is6M (1017).
- Wallets con ritmo de servicio que mandan mucho SOL a un holder: GV6U → BrV2 y DQ5J → 77v5 (1003).
- Los depósitos de E2jU en deBridge DlnSource (1003, revisados en la fase 2): no están en las páginas
  guardadas en esta base.
- Polvo de ida y vuelta repetido (8mVv ↔ 97UD en 1003) y una transacción que pasa por un programa
  desconocido (8aVY → 6ooV en 1010).
- El reparto del deployer de 1002: se etiquetaron 7 de los 15 envíos de 0,2 a 0,53 %.

## Cómo revisar

1. Abrí `<case_id>.json`. Para cada par, mirá las firmas de `evidence` en un explorador (o en el RPC
   público, como en las revisiones de las fases 1 y 2) y decidí si estás de acuerdo con `expect`,
   `type` y `min_level`.
2. Si no, editá el par (y su `why`), o borralo. Podés agregar pares con el mismo formato: `a_short` y
   `b_short` tienen que ser la forma corta de `a` y `b`, y un `link` necesita `type` y `min_level`.
3. Mirá `left_out` y `short_collisions`: ahí está lo que no se decidió.
4. Cuando termines un archivo, cambiá `status` a `"reviewed"`.
5. `pnpm test` dentro de `api/` parsea todos los archivos (`labels-eval.test.ts`): si un archivo quedó
   mal formado, falla y dice cuál y por qué.

Si cambiás un criterio para todos los archivos, subí `criteria_version` y anotalo acá.

## Cómo correr el script

Dentro de `api/`:

```bash
# Desde la base: el payload de holders del último armado de cada caso
pnpm labels:eval --db postgres://threadline:threadline@127.0.0.1:54329/threadline_p3final

# Desde una API corriendo: GET /cases/{id}/modules/holders (lo guardado; no re-arma)
pnpm labels:eval --api http://127.0.0.1:8787

# Solo los archivos revisados, o solo algunos casos
pnpm labels:eval --db <url> --reviewed-only
pnpm labels:eval --db <url> --case 1017 --case 1014
```

Otras opciones: `--labels <carpeta>` (por defecto, esta) y `--cookie <valor>` para la API. Para cada
caso imprime precisión = TP / (TP + FP) y recall = TP / (TP + FN), contadas solo sobre los pares
etiquetados, en dos variantes: **any** (cualquier link predicho) y **non-weak** (solo links que no son
`weak`, que son los que unen grupos). Después lista cada FP y FN con su `why`, el link predicho si hay,
y qué wallet no está en el mapa. También lista los aciertos con un nivel por debajo de `min_level` o
con otro tipo (el tipo del payload es texto para mostrar: "Timing only" vale por `timing` y
`shared_service`). Arriba dice cuántos archivos y pares están `reviewed` y cuántos `proposed`. Sale con
código 1 si algún caso no tiene predicción, y 2 si los argumentos o un archivo están mal.

## Línea base

**Motor de la fase 3, etiquetas propuestas, sin revisar.** Corrida contra
`threadline_p3final` el 2026-11-13 (un armado por caso):

| Caso | Pares | any: precisión | any: recall | non-weak: precisión | non-weak: recall |
| --- | --- | --- | --- | --- | --- |
| 1001 $21 | 9 | 100,0 % | 100,0 % | 100,0 % | 50,0 % |
| 1002 $mihao | 17 | n/a (0 predichos) | 0,0 % | n/a | 0,0 % |
| 1003 $ANSEM | 20 | 62,5 % | 50,0 % | 62,5 % | 50,0 % |
| 1006 $updog | 8 | 100,0 % | 100,0 % | 100,0 % | 100,0 % |
| 1007 $BURNIE | 20 | 80,0 % | 66,7 % | 80,0 % | 66,7 % |
| 1010 $FOOD | 9 | 75,0 % | 100,0 % | 75,0 % | 100,0 % |
| 1012 $Pockyify | 10 | 0,0 % | 0,0 % | n/a (0 predichos) | 0,0 % |
| 1013 $UTANG | 9 | 100,0 % | 100,0 % | 100,0 % | 100,0 % |
| 1014 $Figure | 9 | 100,0 % | 75,0 % | 100,0 % | 75,0 % |
| 1017 $ROOMCON | 20 | 100,0 % | 23,1 % | 100,0 % | 23,1 % |
| **Total** | **131** | **75,7 %** (TP 28, FP 9) | **47,5 %** (FN 31) | **81,8 %** (TP 27, FP 6) | **45,8 %** (FN 32) |

Lo que dice, con la salvedad de que las etiquetas no están revisadas:

- **Los FP non-weak son todos polvo** (6): HuBM y 5KXD en 1003, Hd6p y E87s → 8psN en 1007, y el
  deployer → 8Nvi en 1010. El motor de la fase 3 hacía `fact` cualquier transferencia del token; el
  hardening (ADR 0008 enmendado) lleva eso a `weak` debajo del 0,1 %. Los 3 FP extra de "any" son los
  links `Timing only` entre top holders de 1012 que retiraron de 5tzF: correctos como `weak`.
- **El recall lo limita sobre todo lo que se lee.** 28 de los 32 FN non-weak tienen al menos una
  wallet que no está en el mapa: 10 en 1002 (el reparto del deployer y dos pares más), 10 en 1017 (los
  4 del fondeador de afuera y 6 contrapartes fuera del top 20), 4 en 1003, 3 en 1007 y 1 en 1012.
  Varias de esas transferencias están en páginas que leyó el trace o el historial de otra wallet, no
  en las que lee el módulo de holders. Los otros 4 tienen las dos wallets en el mapa y ningún link (o
  solo uno `weak`): 92bM–5mBz (1001), deployer–GV6U (1003), EdUg–Hv3n (1007) y BKx1–EMNv (1014).
- Los aciertos son los casos con transferencias directas entre top holders (1006, 1013, 1014, 1007-A).

## Medición con el motor actual (2026-11-13)

Los 10 casos se rearmaron con el código de `api/hardening-3` (motor con el hardening: polvo y
transferencias sin uso no unen grupos, y claves de nodo distintas para direcciones imitadoras), en modo
live, sobre una copia de `threadline_p3final` (`threadline_labels`, para conservar los ids). Costo:
6.046 créditos de Helius en 911 llamadas, 91 segundos para los 10. Etiquetas propuestas, **sin revisar**.

| | Fase 3 (línea base) | Motor actual |
| --- | --- | --- |
| Cualquier vínculo: precisión | 75,7 % | 77,4 % |
| Cualquier vínculo: recall | 47,5 % | 40,7 % |
| Vínculos que unen (no `weak`): precisión | 81,8 % | **100 %** |
| Vínculos que unen (no `weak`): recall | 45,8 % | 37,3 % |

Cómo leerlo:

- **Precisión de lo que une: 100 %.** Los 6 falsos positivos de la línea base eran polvo marcado como
  `fact`; ahora es `weak` y no une. En la variante "cualquier vínculo" quedan 7: son esos mismos envíos de
  polvo, ahora `weak` (se ven en el mapa pero no arman grupo).
- **El recall bajó, pero no se puede atribuir solo al motor.** Al rearmar se leyó la cadena de hoy, no la
  de la fase 3: 23 de las 173 wallets etiquetadas estaban en el mapa de la fase 3 y hoy no (vendieron o
  bajaron del umbral), y 1 entró. Además, en 1003 seis historiales no respondieron a tiempo (holders
  quedó `partial`), y el vínculo del fondeador del deployer se perdió por eso.
- **Lo que sí es del motor:** 1007-12 era un acierto de la línea base por la razón equivocada (las
  transferencias de polvo eran `fact`); hoy es `weak` y el vínculo real entre esas wallets, más de diez
  envíos de SOL, no aparece. Lo mismo vale para el reparto del deployer en 1002 y el fondeador de afuera
  en 1017, que ya faltaban: el motor no los ve.
- **Para separar motor de datos** habría que correr el motor actual sobre los mismos hechos de la fase 3
  (reproduciendo las respuestas guardadas en vez de leer la cadena). No está hecho.

Para repetir la medición (sin gastar créditos: lee lo que quedó guardado):

```sh
pnpm labels:eval --db postgres://threadline:threadline@127.0.0.1:54329/threadline_labels
```

## Advertencias

- **Cruce por forma corta.** El payload del mapa usa la forma corta (`XXXX…YYYY`) como clave de nodo y
  los links la usan como extremos; el script no tiene otra forma de cruzar. En 5 de los 10 archivos hay
  formas cortas que comparten otra dirección en los datos: direcciones de address poisoning con los
  mismos cuatro primeros y cuatro últimos caracteres que la real (9tH2, FQpu y 37Gq…hbA5 en 1002; FkCc
  en 1003; EdUg y 7YeC en 1007; 6VuQ en 1010; 45xU y 72wU en 1013). Cada archivo las lista en
  `short_collisions`, con la dirección etiquetada (la que tiene más transacciones) y la otra. El cruce
  no las distingue: un link del motor a la dirección falsa contaría como link a la real. Lo mismo vale
  para el mapa: si las dos entraran, compartirían la clave del nodo.
- **Las predicciones guardadas son del motor de la fase 3, de antes del hardening.** No miden el motor
  de hoy (token transfer como mucho `indication`, polvo `weak`, transferencias sin usar que no unen,
  ningún merge por un solo link). Para medirlo hay que re-armar estos 10 casos con el código actual:
  unos 609 créditos de Helius cada uno al p50 de la fase 2 (unos 6.100 en total; 1003 y 1007 costaron
  946 y 877 en esa fase). **No se hizo**: esta etapa no gasta créditos.
- **Los datos son los que se leyeron.** Por wallet, sus primeras 10 transacciones y las últimas 100 que
  tocaron sus cuentas de token, más las páginas del trace y del deployer. Un `no_transfer_seen` puede
  tener una transferencia en un tramo que no se leyó. La lista de holders de 1003 se cortó en 20
  páginas (80.720 de unos 154.700 holders).
- **Actividad.** El ritmo de un servicio sale solo de las ventanas de firmas y páginas guardadas. La de
  9aun (1017) no está en la base: el informe de la fase 1 la midió en el RPC público (33 transacciones
  en esa hora).
- **El caso más discutible es 1012.** Tres wallets que retiran ~5 SOL del mismo exchange en cuatro
  minutos y compran en el mismo slot, dos segundos después del create, se parecen mucho a una sola
  persona. Las reglas (regla 3) dicen que eso es `weak` y que no forma grupo, y la etiqueta las sigue.
  Si al revisar se decide otra cosa, es un cambio de criterio y de regla, no solo de etiqueta.
