# Fase 2: deployer, funding trace y summary con datos reales (20 tokens de pump.fun)

Fecha de las corridas: 2026-11-12. Código: rama `api/phase-2`, commit `7a26322` (ADR 0018). Todo lo que
sigue está medido sobre estos 20 tokens, los mismos del informe de la fase 1. Cuando un número no sale
de la medición, se dice.

## Resumen

| Criterio | Objetivo | Medido | |
| --- | --- | --- | --- |
| Caso completo (los nueve módulos terminados) | < 60 s (PRD) | p50 13,5 s · p95 38,2 s · máx. 45,6 s | cumple |
| Costo por caso | contra 20 USD de fee | p50 609 créditos · p95 881 · máx. 946 (unos 0,003 USD el p50) | 0,015 % del fee |
| Presupuesto por caso | 2.000 créditos, nunca un error | ningún caso llegó (el máximo usó el 47 %); el test lo agota y verifica `partial` | cumple |
| Respuestas 500 | ninguna | ninguna (solo 200 y 201) | cumple |
| Trazas cortadas que aparecen completas | ninguna | ninguna: 174 cortes, todos como gap con su razón; funding `partial` en los 18 casos con un corte propio | cumple |
| Key en logs, respuestas y filas guardadas | ninguna | ninguna en 1,12 GB de respuestas crudas, el resto de las tablas, los logs y las salidas | cumple |

Lo más importante:

- **El trace casi nunca termina por sí solo.** Funding queda `partial` en 18 de 20 casos. Solo 2
  trazas terminan completas, en servicios (actividad de servicio). Las otras se cortan por profundidad
  (11 casos) o por historial no leído (14), y el límite que corta es el de lecturas: 40 páginas por
  caso y 3 por wallet. Detrás de los 23 gaps `not_read` hay 211 wallets cuyo historial hacía falta.
- **Los grupos grandes inflan el trace hacia adelante.** 200 de las 211 wallets sin leer son salidas
  de miembros de grupo, porque el trace hacia adelante sale de cada uno. 110 son de un solo token
  (ANSEM, caso 1003), donde 228 de los 231 links del mapa son transferencias directas del token, los
  repartos de 0,0 % del supply que señaló la fase 1. Le siguen 1007 (30) y 1002 (16: el deployer
  repartió 0,5 % a cada una de unas 20 wallets).
- **Los deployers seriales son la norma en esta muestra.** 10 de 20 deployers tienen 3 lanzamientos
  previos o más, y 8 de ellos tienen 29 o más. En 8 de esos 10 el motor describe el patrón de salida
  completa en 24 h (`indication`), de 8 de 20 a 20 de 20.
- **Los bridges aparecen.** 7 cortes en bridges en 6 casos (deBridge DlnSource, Mayan Swift), uno de
  ellos en el fondeo del deployer (caso 1007: la plata del deployer entra por Mayan).

## Cómo se midió

- **API.** La API real en `DATA_MODE=live`, en una máquina de desarrollo, con Postgres y Redis de
  `docker compose`, sobre una base nueva (`threadline_p2final`) y con la caché vacía. Los tiempos son
  de un primer armado. Presupuesto por caso de 2.000 créditos, profundidad 3 y 3.
- **Orden.** Un caso a la vez, como lo pediría un usuario: abrir el caso, seguir el estado hasta que
  terminan los nueve módulos, y leer cada módulo, el diagnóstico y los módulos funding y deployer en
  modo explain. Script: `api/src/phase2-report.ts`.
- **Tiempo hasta caso completo.** Del lado del cliente: desde el `POST /cases` hasta que
  `GET /cases/{id}` muestra los nueve módulos terminados (`ready`, `partial` o `failed`), consultando
  cada 100 ms. Del lado del servidor, `ended_ms` del diagnóstico da lo mismo con 0,1 s de diferencia.
- **Percentiles.** Por rango más cercano sobre 20 valores, como en la fase 1: p50 es el 10.º valor
  ordenado y p95 el 19.º. Con 20 muestras, el p95 es casi el máximo.
- **Costo.** Créditos de Helius que anota el medidor por pedido: 1 por método estándar y por página de
  `getProgramAccountsV2`, 10 por página de `getTransactionsForAddress` (hasta 100 transacciones), 10
  por página de firmas, y en los scans de Parsed Events lo que la respuesta dice que cobró
  (`creditsCharged`: 10 más 1 cada 1.000 transacciones). DexScreener y Jupiter, sin key, cuestan 0.
  En dólares: plan Developer, 49 USD por 10 millones de créditos (4,9 USD el millón).
- **Cortes del trace.** Contados por gap y por razón desde el modo explain del módulo funding, que da
  la regla y la razón de cada gap (`trace_end (depth)`, etc.).
- **Corridas.** Dos sobre los mismos 20 tokens. La primera encontró lo de la sección "Lo que la
  corrida encontró y se corrigió". Los números de este informe son de la segunda, con el código
  final. El "on 07-26" de un texto del caso 1003 es posterior a esa corrida (antes decía "from 07-26
  to 07-26") y no cambia lecturas ni costos.

## Los 20 casos

| Caso | Mint | Símbolo | Estado | Completo (s) | Créditos | Deployer | Funding | Cortes del trace | Lanzamientos previos | Patrón |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1001 | `3tM2…pump` | $21 | graduado | 9,7 | 497 | ready | partial | 2 profundidad, 2 cobertura | 0 | menos de 3 |
| 1002 | `4Cxj…pump` | $mihao | graduado | 38,2 | 878 | partial | partial | 1 actividad, 2 programa, 1 cobertura, 1 no leído | 3 | ninguno de 3 |
| 1003 | `9cRC…pump` | $ANSEM | graduado | 45,6 | 946 | partial | partial | 5 cobertura, 4 no leído, 1 bridge | 100+ (20 leídos) | 16 de 20 |
| 1004 | `5qaP…pump` | $Max | graduado | 15,4 | 480 | ready | **ready** | 1 actividad | 0 | menos de 3 |
| 1005 | `4FP2…pump` | $Huang | graduado | 14,7 | 668 | partial | partial | 14 actividad, 1 profundidad, 2 no leído, 1 otro activo | 100+ (20) | 20 de 20 |
| 1006 | `77Hq…pump` | $updog | graduado | 13,5 | 583 | partial | partial | 1 cobertura, 1 no leído | 100+ (20) | 13 de 20 |
| 1007 | `CGED…pump` | $BURNIE | graduado | 31,1 | 877 | ready | partial | 2 bridge, 6 actividad, 3 programa, 4 cobertura, 3 profundidad, 1 no leído | 1 | menos de 3 |
| 1008 | `AzsR…pump` | $Movember | graduado | 12,6 | 670 | ready | partial | 6 profundidad, 6 cobertura, 1 actividad | 1 | menos de 3 |
| 1009 | `27TZ…pump` | $Desk | en curva | 10,5 | 632 | ready | partial | 4 profundidad, 5 cobertura | 1 | menos de 3 |
| 1010 | `FTu5…pump` | $FOOD | en curva | 9,9 | 581 | partial | partial | 4 profundidad, 5 cobertura, 1 actividad | 100+ (20) | 13 de 20 |
| 1011 | `CPAw…pump` | $DCC | en curva | 10,6 | 540 | ready | **ready** | 7 actividad | 0 | menos de 3 |
| 1012 | `GTPV…pump` | $Pockyify | en curva | 10,1 | 512 | partial | partial | 1 programa, 1 no leído | 100+ (20) | ninguno de 20 |
| 1013 | `96KR…pump` | $UTANG | en curva | 15,1 | 773 | partial | partial | 12 profundidad, 5 cobertura, 2 bridge, 1 actividad, 2 no leído | 46 (20) | 8 de 20 |
| 1014 | `7LSs…pump` | $Figure | graduado | 14,0 | 654 | ready | partial | 2 actividad, 1 cobertura, 2 no leído | 2 | menos de 3 |
| 1015 | `BTyH…pump` | $CNYX | graduado | 15,5 | 609 | ready | partial | 4 profundidad, 1 bridge, 1 programa, 1 no leído | 0 | menos de 3 |
| 1016 | `AbQN…pump` | $POGE | graduado | 23,4 | 881 | partial | partial | 5 profundidad, 5 actividad, 3 cobertura, 2 no leído | 100+ (20) | 20 de 20 |
| 1017 | `BLTH…pump` | $ROOMCON | graduado | 16,9 | 791 | ready | partial | 2 profundidad, 3 actividad, 1 programa, 1 sin entradas, 1 no leído | 0 | menos de 3 |
| 1018 | `9XUC…pump` | $BARCORE | en curva | 5,5 | 157 | ready | partial | 2 actividad, 1 no leído | 0 | menos de 3 |
| 1019 | `6EEE…pump` | $dwud | en curva | 8,1 | 251 | ready | partial | 3 actividad, 1 profundidad, 3 no leído | 3 | 2 de 3 |
| 1020 | `7jSw…pump` | $SUNPERP | en curva | 4,2 | 140 | partial | partial | 5 programa, 1 bridge, 1 no leído | 29 (20) | 20 de 20 |

"100+" es el tope de una respuesta del scan de Parsed Events (100 creates); el deployer tiene al menos
esos. Se leen los 20 más recientes, y el resto es un gap del módulo deployer.

## Tiempo hasta caso completo

p50 13,5 s, p95 38,2 s y máximo 45,6 s, contra los 60 s del PRD. Ningún caso pasó de 60 s. El último
módulo en terminar es siempre funding (y summary, que espera las mismas lecturas): p50 13,5 s y p95
38,1 s del lado del servidor. Los demás:

| Módulo | p50 | p95 | Máx. |
| --- | --- | --- | --- |
| overview | 1,0 s | 1,5 s | 1,5 s |
| security | 1,2 s | 14,5 s | 26,4 s |
| deployer | 3,5 s | 14,6 s | 26,4 s |
| holders | 8,3 s | 24,9 s | 34,5 s |
| funding y summary | 13,5 s | 38,1 s | 45,5 s |

El trace deja de empezar rondas a los 40 s del inicio del módulo. Pasó una vez (caso 1003, ANSEM: su
lista de holders sola tarda 34 s), y el módulo lo dice como gap. Security y deployer esperan la lista
de holders, que en tokens grandes es lo más lento.

## Costo por caso

| | Créditos | USD (plan Developer) | Contra 20 USD de fee |
| --- | --- | --- | --- |
| p50 | 609 | 0,0030 | 0,015 % |
| p95 | 881 | 0,0043 | 0,022 % |
| Máximo | 946 | 0,0046 | 0,023 % |
| Mínimo | 140 | 0,0007 | |

Total de las 20 corridas: 12.120 créditos. La fase 1 costaba p50 423; la fase 2 suma deployer y trace
(p50 +186). Por módulo, sumando los 20 casos: funding 6.146 créditos (51 %), holders 4.646, deployer
1.119 y el resto 209. El medidor anota cada lectura compartida en el módulo que la empezó, así que el
reparto por módulo es aproximado; el total por caso es exacto.

El presupuesto de 2.000 créditos no se alcanzó: el caso más caro usó 946. Un test lo agota con 25
créditos sobre respuestas grabadas: lo que no se leyó deja su módulo `partial` con "was not read: the
case's budget of 25 credits was spent", ningún módulo falla y no se gasta un crédito de más.

Almacenamiento: las respuestas crudas suman 1,12 GB de JSON para los 20 casos (unos 56 MB por caso) y
la base ocupa 347 MB en disco. Las páginas de 100 transacciones del trace son lo más pesado. Sigue
abierta la propuesta de la fase 1: guardar completas solo las respuestas citadas.

## Trazas cortadas y por qué

174 cortes en 20 casos, cada uno como gap con su razón:

| Razón | Cortes | Deja funding partial | Qué es |
| --- | --- | --- | --- |
| `service_activity` | 47 | no | Wallet sin etiqueta con ritmo de servicio (100 transacciones o más por hora) |
| `depth` | 44 | sí | Se llegó a 3 saltos |
| `coverage` | 38 | no | Entradas o salidas que no se siguen (las 5 más grandes por wallet, o el 90 % cubierto) |
| `not_read` | 23 gaps, 211 wallets | sí | El tramo de historial que hacía falta no se leyó |
| `program` | 13 | no | Cuenta que controla un programa |
| `service_bridge` | 7 | no | Programa de bridge: la visibilidad termina ahí |
| `no_inflow` | 1 | no | Sin entradas de SOL, con el historial leído completo |
| `non_sol_asset` | 1 | sí | La plata entró como otro token |

Funding quedó `partial` en 18 casos: 4 solo por profundidad, 7 por historial no leído, 6 por las dos
cosas y 1 por las dos más otro activo. En los 14 con historial no leído el límite fue el de lecturas
(40 páginas por caso, 3 por wallet); en uno, además, el tiempo. Ningún caso llegó al presupuesto.

Los bridges: deBridge DlnSource en los casos 1003 (5 depósitos el mismo día, 334,27 SOL), 1007 y 1020;
Mayan Swift en 1007 (de entrada: el fondeo del deployer viene de Mayan), 1013 (dos) y 1015 (la versión
anterior del programa).

Ningún trace cortado aparece completo: el módulo funding queda `partial` con cada corte propio
(profundidad, no leído, otro activo) como gap; los cortes por visibilidad o cobertura son gaps que no
cambian el estado; cada salto donde termina el trace lleva la etiqueta `end` o la nota de un servicio.
Los tests `engine/trace-open-world.test.ts` y `live/bridge.test.ts` lo comprueban, y el test de
modo live lo mira sobre un caso real grabado.

## Patrones de deployer

| Lanzamientos previos del deployer | Deployers | Qué dice el módulo |
| --- | --- | --- |
| 0 | 6 | "0 earlier launches; no pattern is described below 3." |
| 1 o 2 | 4 | lo mismo, con 1 o 2 |
| 3 | 2 | 1002: ninguno de 3 vendió todo en 24 h (`fact`); 1019: 2 de 3 (`indication`) |
| 29 a 100+ (se leen 20) | 8 | 7 `indication` (de 8 de 20 a 20 de 20) y 1 `fact`: ninguno de 20 (1012) |

El criterio es el de `data.js`: parte de la asignación del dev vendida dentro de las 24 h de la
creación, leída de sus swaps, con un mínimo de 3 lanzamientos. Nivel `indication` con el criterio
escrito y la alternativa ("Each launch had its own market…"). Con 20 lanzamientos, el hallazgo cita
la evidencia de cada salida (hasta 86 alias en un ítem del summary): completa, pero larga.

Tres deployers salen 20 de 20 (1005, 1016, 1020): lanzan en serie y venden todo cada vez. Uno (1012)
lanzó más de 100 tokens y en ninguno de los 20 leídos vendió todo en un día.

## Revisión a mano de tres casos

Los exploradores no cargaron desde la sesión: Solscan responde 403, explorer.solana.com y Orb 429, y
SolanaFM devuelve la página vacía de una aplicación. Como en la fase 1, la revisión se hizo contra el
RPC público de Solana (`api.mainnet-beta.solana.com`, otro proveedor que Helius, sin key), con
`getTransaction` y `getSignaturesForAddress`. Las firmas completas están acá para repetirla en un
explorador.

### Caso 1001 ($21): el fondeo del deployer, tres saltos hacia atrás

**Lo que muestra.** El deployer `5YastnoFsq2qGVxYi32mLBhhYrbQ9XBnSEbYEeASyZ75` recibió 1,94 SOL de
`7HVQZr9DnUXKMAn374HjZCryVRQR9ADxtzasoANgssSq` a las 16:41 del 11-12, 7 minutos antes del create, y es
el primer SOL que recibió ("Funded by", con la nota de que es solo el remitente inmediato). 7HVQ…ssSq
recibió 1,62 SOL de 6jJx…8M5q y 1,00 de 8H7x…ZZ8u; 6jJx, 3,50 de ASTy…iaJZ (y 1,90 que no sigue, por
cobertura); 8H7x, 2,60 de D1i1…X9eY (y 2,00 de 2GjE…nFTo que no sigue). En ASTy y D1i1 el trace se
corta por profundidad, funding queda `partial` y los dos gaps lo dicen.

**Contra el RPC público.** Las ocho transacciones coinciden en monto, hora y remitente:
`2RLexD9BLLBSe8ewRymtKbe73r7EZmdsroaiwLoaovQLYcZr3LYrqB29VbXN1m8wANuMv4T6zRHCFK6VBjp6TEcE` (1,942208488),
`586UkWtrEEtvjbn6dp4EhErWjxknZoQqqnAwn7eFNk5wvVkLH2Vw1aeNqqinFNgBtPHbRwd1KKHyj5TZZYniZsep` (1,622937375),
`4ruNDfXtCif3VBJTHjZu4rR8NUyjUyKqAo5aCko3Qt3ps2UcLX1kucVLvNz5srYaXT5LV3mDT9nMhnN5p52cW6ea` (1),
`4Kc27EaNSzSC8UAP8VoahWs6Q9w2bYvV5EQ9fKSK3VgzQZWTEoVqHibvJZMb7igUUc9YKmbFKYKAtwKPyqH44a8Y` (3,49650672),
`5cwCyWzmdd9syR4mCo1UeRHhdhhqe6LeTS4ioesd12W9Hb7QgZN1V3ysudJVx1cR6SJ1tUMPTYkVx1RRZvhUtSCZ` (1,901963),
`QGeVa8f7r5QoTU2gDKw3xtCqhdVKaiWjyYZSs2N692FPeFg39b6KVcC4zRFSnECdg5izHUBwJWggX7AoJt31onS` (2,6),
`2NXaRU4ADQCahKgs5geo7YJCVMdtBAaDmeqGKvKd5e5FPFb1BPe5T25gRtZLNoL1sp1uds3oTZa5oumG1vWRKZ9B` (1,99992) y
el create `2efKXQFuLH7R4md3VLhY9M5Qd4QrzGwfm7KyppFcvSntqdWrmMJwkmBMSQ2gqszhkFxoPireEi8UtfzKX62HcryM`
(dev buy 1,459349242 SOL a la curva). El deployer tiene dos transacciones hasta el create: esa entrada
y el create. Dos cosas que el trace no muestra:

- 7HVQ…ssSq operaba: entre las 13:44 y las 16:41 firmó 20 transacciones, con ventas que le dejaron
  1,52 y 0,73 SOL. El trace sigue transferencias de SOL (ADR 0012), no lo que una wallet ganó
  operando; no lo afirma ni lo niega.
- D1i1…X9eY recibió su primer SOL de ASTy…iaJZ: 3,2182873 SOL el 11-01
  (`32Q3R4j8KhgJpd3aQMscSASpZHwmtpBwjkA7SgRwefPfPxMoG7RCxdCv9V7wL3fEi2onxphtZJM64vCCvQedWQMY`). Las dos
  ramas del fondeo del deployer salen de ASTy, una wallet con más de 1.000 transacciones en sus
  últimos seis días.

**Conclusión: acertó en todo lo que muestra y se quedó corto por profundidad, con el corte
declarado.** Un salto más (`TRACE_DEPTH_BACKWARD=4`) habría mostrado que las dos ramas se juntan en
ASTy.

### Caso 1019 ($dwud): "en 2 de 3 launches vendió todo en 24 h"

**Lo que muestra.** El deployer `HuEbQp8WMqAG6UjjufVFsfesQ5vboSPk4n88BFZqp79b` tiene tres lanzamientos
previos: CAZGUY (`8Nbj…`) el 08-27, "sold 100% over 2 weeks"; CAZGUY (`5jhx…`) el 09-12, "sold 100% over
24 h"; y 404 (`5aBq…`) el 09-21, "sold 100% in 1 h". Patrón: "In 2 of 3 earlier launches, the deployer
sold its entire allocation within 24 hours" (`indication`, con el criterio y la alternativa).

**Contra el RPC público.** Los tres creates los firma y paga HuEb…p79b
(`55x8YpHqr7G3WEiMafrXKwzsxdp3wSES3SskvpPq9vPZgXN5QNK4xoJtWBrEsiKX5sEW3ipXzUTfpD4p4U3dBzfJ`,
`To6NbpFCdsk5gm7R1MGdETTW2smkUA6PQJGmEfRG5ob6kFkzmXpzvKN5y6BVthiWEGVRfrqyWzLFaCP819DWAcE`,
`66CtDBihMFGbYDLEzU5GpwJR2eAvkAkDfFQCYCuDGPZ95MDBmAZcNYaH84Q9V9h9urzYV3hKpsCF1W4utZQN1nj6`), con dev
buys de 17.418.831.135.929, 10.493.887.520.171 y 2.115.327.738.421 unidades. Las ventas:

- CAZGUY 1: todo (17.761.441.054.237, con una compra más a las 20:09) el 08-28 a las 04:31, 8,4 h
  después (`3EiFUwtquhaCLLPaJxNiYNGvAF2tfuJKDSZBjtA3g2VC6or7oZHnDmM3LQkLqDw1eu9NT6ucNQaHVvQKX1hhK9xU`). Es
  una salida. La venta de dos semanas después
  (`4L6paywqQE4TAU8PoYWtts2C3qrTXoyBbThZQc9KYbRuunEebvGTG3rMULEhDRgvfWSaLNYJ28PEkXiyVwoQvaZq`) es de
  tokens que volvió a comprar.
- CAZGUY 2: mitad a las 23,7 h y la otra mitad a las 24 h 2,6 min
  (`3BnHoYT2MHCYf6p5qLrrbWjfKs9FXcWb5nZz667orVgRxsMdeKfvGxMiLXmyao5hRx6z25N2rxWGknjoLNhVgpyg`,
  `JCwMnYsJHcgUski8Vjv3sjH45nMo2tHexQW7WdC7FzY7tztJvzgmTasq5aJHZJ2M1Ht93HkBuTQi7URNAGyCusL`). Se revisaron
  las 181 firmas de HuEb en los dos días siguientes al create: solo esas dos mueven ese token. No es
  una salida en 24 h, por 2,6 minutos.
- 404: todo a los 44 minutos
  (`7fhn8uQjWSdhYdrec2RcxQgLig9QfjDJrwY4zMg2rXYyjbmxv56Wdi7EmZTtFsqQYcuE7zdSMkV2ZnnWvDYota5`).

**Encontró un error, corregido.** La fila del token actual decía "0% today" y "dev buy 1.7%" sin
ninguna venta. El deployer vendió el dev buy y una compra posterior el mismo 10-09
(`3q2txmDwZd3RGXZ56P2KpSncz9Xicn8Yx62YxQzCVwAYACxdo6W8tHfu8JBZqEP1RQAj6peeWmz1xufhfXC652jF`,
`7ESFie9KNnV4H17nPUGnV4jo85vbAqWe9BwiXWR5JWLDHnTG8SXJgfksgtcGWPp1z5U8QMcw91me6YyL5CgTeTJ`), pero el
módulo leía solo las últimas 100 transacciones de tokens de un deployer que siguió operando. Ahora lee
su historial desde el create (la misma página que lee el trace, sin créditos de más) y, si lo leído no
cierra con lo que tiene hoy, lo dice como gap. Re-armado el caso: "dev buy 1.7% · sold 1.8%", con su
evidencia, y los mismos 251 créditos.

**Conclusión: el patrón acertó** (2 de 3 por el criterio escrito; CAZGUY 2 quedó afuera por 2,6
minutos, y la tabla lo deja ver con "sold 100% over 24 h"). **La fila del token actual se quedó
corta** y se corrigió.

### Caso 1003 ($ANSEM): una traza que llega a un bridge

**Lo que muestra.** "E2jU…NHNd sent 5 transfers (334.27 SOL in total) on 07-26 to deBridge DlnSource
bridge program: visibility ends at the bridge, and the destination chain and address are not read."
El salto más grande, 66,87 SOL a las 12:42, lleva la etiqueta `end` y la nota "destination chain and
address not resolved". Nada se sigue después del bridge. E2jU es miembro de un grupo de holders: el
trace hacia adelante sale de él.

**Contra el RPC público.** `E2jUGJCTuHTgJxePiG5pPuaEkUuFwY4pwgxVA8Q7NHNd` firmó 112 transacciones el
07-26. Exactamente cinco invocan DlnSource (`src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4`, la dirección
que lista docs.debridge.com), y su saldo bajó en cada una:
`5qNioB3R5Xr6VC7v6ab6X1BX2YcQC4nJE4JBo8wkBprNRBEx8rKYCA1dfeNGNnYzETmGMLJfTaATgM7w27HBiQpU` (66,834636),
`23Fct3jxuXQCefN7TNgd1EswU1uMJKXn8URNfSkyMCEjU4VwvU4FxREsmuU1vMTETgoiAfUnsfjidSAZAZA9geYW` (66,844552),
`SvRJA1HNDA6EDgkEBzkgZc3VdjTjRY3nMjW9PtnZCuu4ewapHtxyq5QiWho55RATd9VM6ML3QGk1ESQ9KHxYYz2` (66,844751),
`3ESmJgSvhY7jbEe3AyXkdLgm7U2Dv73koctJPQSPPeQxYWR4ih3cpPAT3oGZimaw9L1VcVa9vtGHvNhVbwLhzfqF` (66,872836) y
`31LxvDdjvfdkPkraQyvw1ANLNkBMKaHzZwBMfHbMnrkdCfTtE9v6EqqSd4GY4xkwH8YTxWgRqNQtQeXCuvjgqZTx` (66,872368):
334,269144 SOL en total, entre las 12:39 y las 12:43. Cada una pasa también por Jupiter: el SOL se
cambia y sale como una orden de DLN hacia otra cadena.

**Conclusión: acertó.** Los cinco depósitos, el total y el corte con su gap. La cadena y la dirección de
destino no se leen, y el texto lo dice.

## Lo que la corrida encontró y se corrigió

La primera corrida y la grabación del fixture encontraron, y se corrigió antes de la corrida final:

- El trace etiquetaba al deployer como wallet con ritmo de servicio: un deployer que lanza en ráfaga
  firma 50 transacciones en 10 minutos. Ahora nunca se etiqueta así a una wallet del caso.
- Una transferencia de 0,00 SOL 38 minutos antes del launch salía como "Funded by" y como conexión.
  El polvo (menos de 0,01 SOL, ADR 0008) ya no es fondeo del deployer.
- El dev buy mostraba 0,00 SOL: el create paga primero un complemento de alquiler a la curva. Ahora es
  la transferencia más grande a la curva.
- 32 transferencias de una wallet al mismo hot wallet eran 32 gaps. Ahora son uno, con cantidad y
  total. Y más de tres wallets con historial no leído son un gap que nombra las tres primeras (el
  caso 1003 tenía 110).
- La redacción de lecturas cortadas ("launches … is not read") y el `stoppedOn: budget` de Parsed
  Events, que es su tope de transacciones escaneadas y se confundía con nuestro presupuesto.

La revisión a mano encontró uno más, corregido después de la corrida final: el módulo deployer no veía
las ventas del token actual de un deployer que siguió operando (caso 1019). Ahora lee su historial
desde el create. Se comprobó re-armando ese caso; no cambia los créditos (la página la lee igual el
trace) y la tabla de arriba es de antes del arreglo.

## InsightX

No se hizo la comparación con InsightX Atlas: no hay key de InsightX en el entorno de `api/`. Queda
para cuando haya una.

## Recomendación

La fase 2 cumple lo pedido con margen: caso completo en p95 38 s contra 60, y 609 créditos por caso
(unos 0,003 USD) contra un fee de 20 USD. El costo no es el problema; la calidad del trace sí, y el
informe muestra por dónde mejora. En orden:

1. **Presupuesto de 2.000 créditos por armado.** Es el doble del caso más caro medido (946). Deja
   margen para lo que sigue y corta un caso patológico antes de que cueste más de 0,01 USD.
2. **Primero, el mínimo para transferencias del token** (abierto desde la fase 1, va por ADR). Los
   repartos de polvo arman los grupos más grandes y el trace hacia adelante sale de cada miembro: en
   un solo token dejaron 110 de las 211 wallets sin leer.
3. **Después, más lecturas de trace dentro del presupuesto**: de 40 a 80 páginas por caso, unos 400
   créditos más en el peor caso medido. Con el reloj de 40 s del trace, el caso sigue bajo 60 s.
4. **Profundidad 4 hacia atrás, a medir.** El caso 1001 muestra dos ramas que se juntan un salto
   después del corte. Cada salto suma unos 10 créditos por wallet.
5. **Guardar completas solo las respuestas citadas** (56 MB de JSON por caso).
6. **Wallet API (plan Developer)** para etiquetas de exchanges, que hoy salen solo del ritmo, y
   `funded-by` como atajo del primer fondeo. Una fuente de precios históricos para el pico de cada
   launch, y una key de InsightX para la segunda fuente de vínculos.
