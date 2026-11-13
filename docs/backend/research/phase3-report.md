# Fase 3: social, chequeo de terceros y vigilancia con datos reales (20 tokens de pump.fun)

Fecha de las corridas: 2026-11-13. Código: rama `api/phase-3` (ADR 0019, 0020 y 0021). Los 20 tokens son
los mismos de los informes de las fases 1 y 2. Cuando un número no sale de la medición, se dice.

## Resumen

| Criterio | Objetivo | Medido | |
| --- | --- | --- | --- |
| Caso completo (nueve módulos) | < 60 s (PRD) | p50 14,8 s · p95 37,0 s · máx. 50,1 s | cumple |
| Social terminado | dentro del caso | p50 12,0 s · p95 31,5 s · máx. 50,0 s (ANSEM: social espera la lista de holders) | cumple |
| Costo de social por caso | | **0 créditos, 0 USD**; 1 a 9 pedidos (p50 3, p95 9) a la metadata y a Wayback | |
| Costo total por caso | | p50 609 créditos · p95 880 · máx. 881, igual que la fase 2: social y GoPlus no cobran | |
| Ninguna respuesta dice "deleted" sin captura | ninguna | ninguna en los 20 casos (solo aparece la nota fija del módulo); test `presenters/social-deleted.test.ts` | cumple |
| Puntaje o chequeo de terceros sin proveedor y fuente | ninguno | 14 filas de GoPlus con proveedor, qué mide, página y fecha; 6 "Not available" por límite de GoPlus, con el módulo `partial` | cumple |
| Discrepancia GoPlus contra el RPC | finding, la cadena como hecho | 1 real (BURNIE, supply); test que la fuerza en mint authority | cumple |
| Webhook a alerta en `GET /alerts` | holgadamente < 5 min | 21 a 27 ms en el test de integración (tres corridas) | cumple |
| Mismo webhook dos veces | una alerta | una alerta; el proceso `watcher` real devuelve `repeated: 1` | cumple |
| Respuestas 500 | ninguna | ninguna (solo 200 y 201) | cumple |
| Key en logs, respuestas y filas guardadas | ninguna | ninguna en 1 GB de respuestas crudas, la base, el log de la API y las salidas | cumple |

Lo más importante:

- **Social cuesta cero y aporta poco con las fuentes que se pueden usar hoy.** La metadata linkea una
  cuenta en 7 de 20 tokens, un post (casi siempre de otra cuenta) en 10, nada en 2, y en 1 no se pudo
  leer. De las 7 cuentas, Wayback tiene capturas del perfil de 4; el id numérico salió de una captura
  en 1 (BURNIE), y hubo un cambio de bio en 1. Ningún post que nombre el token: el listado de posts
  capturados no terminó en ninguna de las 7 cuentas.
- **Wayback es lento e inestable.** 16 de 48 listados CDX fallaron (11 por error de red, 5 cortados
  en el límite de 30 s). Los listados por prefijo (`status/`) son los que fallan. Social queda
  `partial` en 9 de 20 casos, siempre por Wayback, y cada vez lo dice como gap. Social agrega tiempo
  al caso solo cuando hay una cuenta: p50 0,1 s y p95 14,6 s por encima del resto de los módulos.
- **X es la pieza que haría útil al módulo** (id estable, renombres, post fijado, menciones) y está
  apagado: los términos piden aprobación escrita (ADR 0019). Encendido costaría unos 0,025 USD por
  caso con cuenta.
- **GoPlus sin key limita rápido.** Respondió 4029 ("too many requests", con HTTP 200) en 6 de 20
  casos, con un solo pedido por caso (separados por 4 a 50 s) y dos reintentos. Esos casos muestran la fila como "Not
  available" y dejan security `partial`.

## Cómo se midió

- **API.** La API real en `DATA_MODE=live` con Postgres y Redis de `docker compose`, sobre una base
  nueva (`threadline_p3final`) y con la caché vacía. Un caso a la vez, como lo pediría un usuario.
  Script: `api/src/phase3-report.ts` (abre el caso, sigue el estado hasta que terminan los nueve
  módulos, lee social y security, social en modo explain y el diagnóstico).
- **Tiempos.** "Caso completo" del lado del cliente, como en las fases 1 y 2. Los tiempos por módulo
  son `ended_ms` del diagnóstico. Percentiles por rango más cercano sobre 20 valores.
- **Costo.** Lo que anota el medidor por pedido: créditos de Helius y dólares de los proveedores que
  cobran por pedido (X). La metadata (IPFS), Wayback y GoPlus no cobran. El reparto por módulo es
  aproximado (una lectura compartida se anota en el módulo que la empezó); el total por caso es exacto.
- **Corridas.** Dos. La primera encontró lo que está en "Lo que la corrida encontró y se corrigió";
  los números de este informe son de la segunda, con el código final.

## Los 20 casos

| Caso | Token | Qué linkea la metadata | Wayback | Id de cuenta | Social | Pedidos |
| --- | --- | --- | --- | --- | --- | --- |
| 1001 | $21 | un post de @ThePhantom1206 | sin capturas del post | — | ready, 9,0 s | 3 |
| 1002 | $mihao | la cuenta @iamnihaocat | 0 capturas del perfil; posts: sin respuesta en 30 s | no leído | **partial**, 31,1 s | 5 |
| 1003 | $ANSEM | un post de @Donnieonchain | 1 captura del post | — | ready, 50,0 s | 3 |
| 1004 | $Max | nada en X | — | — | ready, 16,1 s | 1 |
| 1005 | $Huang | un post de @humanevolvd | sin capturas del post | — | ready, 8,7 s | 3 |
| 1006 | $updog | un post de @texashedge17154 | sin capturas del post | — | ready, 12,0 s | 3 |
| 1007 | $BURNIE | la cuenta @BurnieSendersX | 9 capturas del perfil, 4 leídas; posts: sin respuesta en 30 s | **2037254626060234752** | **partial**, 31,5 s | 9 |
| 1008 | $Movember | un post de @porkpopsan | sin capturas del post | — | ready, 12,7 s | 4 |
| 1009 | $Desk | un post de @usedeskfun | sin capturas del post | — | ready, 10,5 s | 4 |
| 1010 | $FOOD | un post de @foodcoinpf | sin capturas del post | — | ready, 10,5 s | 4 |
| 1011 | $DCC | la cuenta @DacityCoin_DCC | los dos listados: error de red | no leído | **partial**, 7,7 s | 5 |
| 1012 | $Pockyify | un post de @Lalosalamx | sin capturas del post | — | ready, 7,7 s | 3 |
| 1013 | $UTANG | un post de @onlyreatz | 1 captura del post | — | ready, 7,8 s | 3 |
| 1014 | $Figure | nada en X | — | — | ready, 10,1 s | 1 |
| 1015 | $CNYX | la cuenta @CNYXVC | 3 capturas del perfil, 2 leídas; posts: error de red | no leído | **partial**, 23,2 s | 7 |
| 1016 | $POGE | no se pudo leer (`rapidlaunch.io` responde 403) | — | — | **partial**, 12,2 s | 1 |
| 1017 | $ROOMCON | la cuenta @roomconglobal | 5 capturas del perfil, 4 leídas; posts: sin respuesta en 30 s | no leído | **partial**, 30,5 s | 9 |
| 1018 | $BARCORE | la cuenta @BarboneCo | los dos listados: error de red | no leído | **partial**, 14,3 s | 5 |
| 1019 | $dwud | la cuenta @dwudfun | 1 captura del perfil; posts: sin respuesta en 30 s | no leído | **partial**, 30,2 s | 6 |
| 1020 | $SUNPERP | un post de @justinsuntron | error de red | — | **partial**, 3,9 s | 3 |

"Pedidos" cuenta los de la metadata (1, o 2 cuando el primer gateway la rechaza) y los de Wayback, sin
la caché. En los casos 1008 a 1010 la metadata se leyó en el segundo gateway (ver abajo).

Cada respuesta declara su cobertura: X "not queried (no X API key in this deployment)", archive.today
"not integrated…", la metadata con lo que linkea, y Wayback con la ventana, cuántas capturas listó y
leyó, y qué no respondió. Ejemplo real en `contract-changes.md` (C19, caso 1007).

## Tiempo

| Módulo | p50 | p95 | Máx. |
| --- | --- | --- | --- |
| overview | 1,4 s | 6,2 s | 8,3 s |
| security | 3,1 s | 11,4 s | 34,7 s |
| deployer | 4,1 s | 11,4 s | 34,7 s |
| holders | 9,0 s | 22,2 s | 50,0 s |
| social | 12,0 s | 31,5 s | 50,0 s |
| funding y summary | 14,1 s | 36,9 s | 50,0 s |

Social reúne holders y deployer para la línea de tiempo onchain, así que nunca termina antes que
holders. Sus lecturas propias se cortan a los 30 s del inicio del módulo, incluso un pedido en vuelo:
el máximo fuera de ANSEM fue 31,5 s. Por encima del último de los otros módulos, social agrega p50 0,1
s, p95 14,6 s y 22,2 s como máximo; solo en 5 casos más de 1 s, todos con una cuenta linkeada.

Frente a la fase 2 (p50 13,5 s, p95 38,2 s, máx. 45,6 s), el caso completo quedó parecido. Helius hizo
la misma cantidad de pedidos por caso; en algunos tardó el doble que en la fase 2 (latencia del día, no
del código: en la primera corrida, el caso 1004 hizo los mismos 55 pedidos a Helius y su lista de
holders tardó 32,0 s contra 12,7 s).

## Costo de social por caso

| | Pedidos | Créditos | USD |
| --- | --- | --- | --- |
| Metadata (IPFS o la URL del creador) | 1, o 2 si el primer gateway la rechaza | 0 | 0 |
| Wayback (CDX y capturas) | 0 a 8 (p50 2) | 0 | 0 |
| X API | 0 (apagado) | — | 0 |
| **Social, total** | p50 3 · p95 9 · máx. 9 | **0** | **0** |
| GoPlus (security y summary, una vez por armado) | 1, hasta 3 con reintentos | 0 | 0 |

Wayback: 59 pedidos en los 20 casos. 32 listados CDX bien, 11 con error de red, 5 cortados en el
límite; 11 capturas leídas. Tiempo por pedido: p50 2,2 s, p95 28,8 s.

**Si X estuviera encendido** (estimación con los precios publicados, no medida): para cada cuenta
linkeada, un pedido de usuario con el post fijado (0,010 USD más 0,005 si tiene post fijado) y un conteo
full archive (0,010). Unos 0,025 USD por caso con cuenta y nada en los demás: en esta muestra, 7 de 20,
0,175 USD en total, unos 0,009 USD por caso en promedio. Contra un fee de 20 USD es el 0,125 % en el peor
caso. El costo no es el problema; los términos sí (abajo).

## Chequeo de terceros (GoPlus)

- 14 de 20 casos con la fila de GoPlus: proveedor, qué mide y qué no, página del token y hora de
  lectura (C12). En 13 dice lo mismo que la cadena ("no mint authority · no freeze authority ·
  metadata immutable · no transfer fee").
- 1 discrepancia real: BURNIE (1007), supply según GoPlus 937.805.059,97 y según la cuenta del mint
  935.926.575,83. El caso usa la lectura de la cadena y lo dice como hallazgo `fact` con la cuenta y el
  slot.
- 6 casos limitados (`code 4029`), aun con dos reintentos: fila "Not available", "GoPlus · did not
  answer", security `partial` con el motivo. Nunca se promedia ni se combina con otra cosa.

## Lo que la corrida encontró y se corrigió

La primera corrida encontró, y se corrigió antes de la corrida final:

- **Listados de Wayback colgados.** Dos listados de posts tardaron 47 y 59 s (timeout de 20 s y
  reintentos) y llevaron social a 61 s, el doble de su límite. Ahora todo pedido de social termina en
  el límite del módulo.
- **"Nothing" cuando Wayback no respondió.** Si fallaban los dos listados, la entrada de cobertura
  decía `nothing` y el motor escribía "Wayback Machine has no captures…". Es falso: no respondió. Ahora
  es `failed`; `nothing` solo cuando respondió vacío.
- **Gateway de IPFS.** El gateway de pump.fun responde 403 a lo que no pinneó su cuenta (4 tokens).
  Ahora la metadata se lee en el gateway público de Pinata si el primero la rechaza (mismo CID, mismo
  contenido): resolvió 3 de los 4. El cuarto (1016) usa `rapidlaunch.io`, que responde 403 a clientes
  automáticos.
- **"Metadata links no X account" sin haberla leído.** Cuando la metadata no se podía leer, la fila
  decía que no linkeaba ninguna cuenta. Ahora dice "not read: … could not be read" y el módulo queda
  `partial`.
- **GoPlus limitado leído como "sin datos".** GoPlus contesta su límite con HTTP 200
  (`{"code":4029,…}`). Se guardaba, se cacheaba, se leía como "no tiene chequeo de este token" y la fila
  decía "did not answer". Ahora un error dentro de un 200 es una lectura fallida, reintentada y nunca
  guardada; "sin datos del token" dice "No check of this token".
- **Explain** daba a un gap sin evidencia todas las notas de su regla; ahora, las suyas.

Además, revisando el watch service: la respuesta de Helius al crear o editar el webhook trae el
`authHeader` y se iba a guardar entera. Ahora se guarda solo el id del webhook.

## Términos

- **X**: Developer Agreement XIV.B (versión del 2026-04-27): sin aprobación escrita, nada de
  "investigating or tracking X users". III.L: pay-per-use es para prototipos y un número limitado de
  usuarios finales; más allá, Enterprise (precio no publicado). La Developer Policy pide borrar la
  copia de lo que se borra en X. Por eso X está apagado (ADR 0019).
- **Internet Archive**: "scholarship and research purposes only" y "not to collect or store personal
  data". Se usa guardando lo mínimo y la duda queda escrita (ADR 0019).
- **archive.today**: sin API y sin términos legibles: no se integró.
- **GoPlus**: no publica términos; se integró citado y queda para revisar (ADR 0020). Los demás
  proveedores revisados y por qué no se integraron están en la tabla del ADR 0020.

## Recomendación

**Social entra en la v1, pero acotado y dicho como tal.** No cuesta créditos ni dólares, su tiempo está
acotado a 30 s y nunca afirma lo que no leyó. Lo que da hoy es el vínculo con evidencia (qué linkea la
metadata y si es una cuenta o un post ajeno, algo que confunde a cualquiera que mire el token) y la
cobertura. Como historial de cuenta rinde poco: 4 de 20 casos con capturas del perfil, 1 id y ningún
post. En la v1 conviene mostrarlo como "cuenta vinculada y archivos", no como historial completo. En
orden:

1. **Pedir ya la aprobación escrita de X** para este uso (XIV.B) y preguntar por III.L (cuántos
   usuarios cubre pay-per-use). Con X, social pasa a dar id, renombres, post fijado y menciones por unos
   0,025 USD por caso con cuenta. Antes de encenderlo falta el borrado de copias que pide la Developer
   Policy.
2. **Sacar el listado de posts de Wayback del armado del caso.** No terminó en ninguna de las 7 cuentas
   y es lo que lleva social a 30 s. Puede pasar a un refresco en segundo plano, o reemplazarse por
   consultas por URL cuando X dé los ids de los posts.
3. **Key de GoPlus** y leer los términos que acompañen el registro: sin key limitó 6 de 20 casos. Su
   plan gratuito con key declara 150 CU por minuto (no se probó). Si esos términos no permiten
   mostrarlo, se apaga (ADR 0020).
4. **Gateway de IPFS propio** para producción: el público de Pinata es para uso moderado.
5. **Claves de Save Page Now** para capturar el perfil al abrir el caso y en la vigilancia: así habría
   capturas propias con fecha y no dependeríamos de que alguien haya archivado la cuenta.

El watch service está listo para la v1: alertas por webhook en decenas de milisegundos y jobs cada hora.
Le falta una URL pública con TLS para registrar el webhook de Helius.
