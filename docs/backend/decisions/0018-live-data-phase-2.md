# 0018 · Datos reales, fase 2: deployer, funding trace y summary

Fecha: 2026-11-12 · Estado: propuesta · Sigue al ADR 0017. Precisa el ADR 0012 (profundidad y cortes del
trace) y el 0008 (polvo).

## Contexto

La fase 2 pone datos reales en deployer research, funding trace y summary, y suma un tope de costo por
caso. El motor de la etapa 4 trata sus hechos como un mundo cerrado: si una wallet no tiene entradas en
los hechos, "no recibió SOL". Con datos reales eso es falso cuando no se leyó su historial. Por eso la
fase 1 descartaba el trace en vivo.

La key de Helius no tiene la Wallet API (`funded-by` e `identity` responden 403). Parsed Events sí
responde: los scans de historial por programa o por mint y las transacciones decodificadas. Parsed
Events no nombra los programas de bridge: Wormhole y deBridge vuelven con `programName: null`.

## Decisión

**Historial leído.** Los hechos live dicen qué tramo del historial de cada wallet se leyó completo
(`history_reads`: desde, hasta). Una página de `getTransactionsForAddress` con menos transacciones que
las pedidas llega al final del historial en su sentido; una página llena cubre solo de su primera a su
última transacción. Helius devuelve `paginationToken` también al final (visto en vivo), así que el
token no sirve para eso. Los hechos de prueba (GRAIN, B y C) no traen esa lista y siguen siendo un
mundo cerrado: salen iguales.

**El motor concluye solo sobre lo leído.** "No recibió SOL por transferencia" exige el historial leído
hasta su primera transacción. Si no, el corte es `not_read` y el motor anota el tramo que le falta
(`needs`: wallet, entradas hasta un instante o salidas desde un instante).

**El trace en vivo va por rondas.** El motor decide adónde va el trace; live lee lo que pide. En cada
ronda corre el motor, toma los tramos que le faltan, revisa qué wallets controla un programa
(`getMultipleAccounts`, esas no se leen), lee una página de 100 transacciones por tramo y vuelve a
correr. Para cuando no pide nada nuevo o llega a un límite: 40 páginas por caso, 3 por wallet, 40 s
desde que empezó el módulo o el presupuesto. Lo que falta sigue siendo un gap `not_read`, y el límite
que lo cortó también es un gap.

**Cada corte es un gap con su razón, y el estado dice si el trace está completo:**

| Razón | Cuándo | Módulo |
| --- | --- | --- |
| `service_exchange` | Exchange con etiqueta de terceros: su cliente no se ve | `ready` |
| `service_bridge` | Programa de bridge: la visibilidad termina ahí | `ready` |
| `service_activity` | Wallet sin etiqueta con ritmo de servicio (`high_activity`) | `ready` |
| `program` | Cuenta que controla un programa (PDA o de otro programa) | `ready` |
| `coverage` | Entradas o salidas que no se siguen (cobertura del 90 %, 5 por wallet) | `ready` |
| `no_inflow` | Sin entradas de SOL, con el historial leído completo | `ready` |
| `depth` | Se llegó a la profundidad | `partial` |
| `non_sol_asset` | La plata entró como otro token | `partial` |
| `not_read` | El tramo que hacía falta no se leyó | `partial` |

Varias transferencias de una wallet al mismo servicio o programa son un solo corte, con cantidad y total.
Hacia adelante se siguen las 5 transferencias más grandes de cada wallet (`traceMaxOutflows`); el resto
es un gap con cantidad y total. El último salto que permite la profundidad se muestra y su destino es
el corte.

**Profundidad.** 3 saltos hacia atrás y 3 hacia adelante (`research/prd-answers.md`, pregunta 9), por
entorno con `TRACE_DEPTH_BACKWARD` y `TRACE_DEPTH_FORWARD`. Se cuentan desde el deployer, como el ADR
0012; prd-answers.md cuenta desde el funder del deployer (sería 4 desde el deployer). El ADR 0012
fijaba 2 hacia adelante; GRAIN, B y C salen iguales con 2 o con 3.

**Bridges.** Una transacción que invoca un programa de bridge mueve SOL a otra cadena (o la trae). Se
reconocen por su programa, con una lista fija y la página de cada proyecto como fuente
(`live/bridges.ts`, etiqueta con fuente `bridge-registry`): Wormhole Core y Wrapped Token Transfers
(wormhole.com/docs/reference/contract-addresses), deBridge DlnSource y DlnDestination
(docs.debridge.com), Mayan Swift actual y anterior (docs.mayan.finance) y Circle CCTP V2
(developers.circle.com/cctp/solana-programs). Lo que el bridge movió es el cambio de saldo de la wallet,
con el fee devuelto si lo pagó ella: un depósito va al programa del bridge y corta el trace con
"visibility ends at the bridge". Allbridge Core y CCTP V1 no están: sus páginas no listan una dirección
de Solana.

**Wallets con ritmo de servicio.** Una wallet a la que llega el trace se etiqueta `high_activity` (fuente
`helius-activity`) si la página leída está llena y abarca menos de una hora al ritmo de 100
transacciones por hora. Nunca el deployer ni un holder: un deployer que lanza en ráfaga firma así y no
es un servicio (se vio en vivo).

**Deployer.** "Funded by" es el primer SOL que recibió la dirección, y el payload aclara que es solo su
remitente inmediato (lo que da `funded-by` de Helius, que no está en el plan). Se calcula con sus
primeras transacciones; si no se leyó hasta la primera, dice "not read". El fondeo justo antes del
create va en su propia fila. Sus otros tokens son los `create` y `create_v2` de pump.fun anteriores a
este, cuyo `user` (la cuenta que firma, crea y paga) es el deployer, leídos con un scan de Parsed
Events sobre su historial. Qué hizo con cada asignación sale de un scan de su historial por esos
mints: lo que vendió (swaps), mandó y recibió. Se leen los 20 más recientes. Lo que hizo con este
token sale de su historial desde el create (la misma página que lee el trace): sus últimas
transacciones de tokens no alcanzan si siguió operando (caso 1019 del informe). El criterio del patrón no
cambia: 3 lanzamientos como mínimo, venta de toda la asignación en 24 h, nivel `indication` con el
criterio escrito. El market cap actual es de DexScreener (hasta 30 mints por llamada). El pico y las
cuentas sociales de cada launch no se leen: son gaps abiertos (las cuentas, hasta la etapa 7).

**Summary.** El motor sobre todo lo leído (holders, deployer y trace), en tres bloques con su evidencia
y su porqué o alternativa, más los gaps del caso. Queda `partial` si alguno de los módulos de los que sale
lo está, y lo dice. Social no es live: el summary lo aclara como gap.

**Lo que muestra cada módulo.** Cada módulo guarda solo los hallazgos y gaps que sus lecturas sostienen:
overview, security y holders, los suyos (como en la fase 1); deployer, los del deployer; funding, los
de holders y funding; summary, todos. Las lecturas compartidas (lista de holders, actividad de holders,
deployer, trace) se hacen una vez por armado.

**Presupuesto por armado.** `CASE_BUDGET_CREDITS` (2.000 por defecto). Cada pedido pago reserva su
costo esperado antes de salir (GTFA completo: 10 cada 100; firmas: 10; scan: 10 más 1 cada 1.000
transacciones; estándar: 1) y lo ajusta a lo que costó. Si no entra, no sale: falla `budget` con 0
créditos, la lectura queda como `SourceRead` con ese resultado y el módulo queda `partial` con la razón
("was not read: the case's budget of 2,000 credits was spent"). Nunca es un error. Las respuestas de la
caché son gratis y siempre se sirven. El contador vive en Redis (`INCRBY`, atómico), así lo comparten
todos los procesos que corren módulos del armado.

**Polvo.** Una entrada de menos de 0,01 SOL no es el fondeo del deployer ni lo hace funder
(`minFundingLamports`, ADR 0008). En vivo, una transferencia de 0,00 SOL 38 minutos antes del launch
aparecía como "Funded by" y como conexión.

## Consecuencias

- Medido en `research/phase2-report.md` sobre 20 tokens: caso completo p50 13,5 s y p95 38,2 s;
  609 créditos por caso (p50), 881 (p95) y 946 de máximo, contra un presupuesto de 2.000.
- Un trace cortado nunca se muestra completo: el módulo funding queda `partial` con cada corte como
  gap. En vivo, la mayoría de los casos quedan así, casi siempre por historial no leído de wallets
  muy activas. Es el comportamiento buscado; el informe cuenta los cortes por razón.
- Sin Wallet API, un exchange se reconoce solo por su ritmo. El primer paso de una cuenta de depósito
  de un exchange, que reenvía al hot wallet, se sigue como una wallet más hasta ese hot wallet.
- Parsed Events da montos de tokens como números JSON, exactos hasta 2^53; el supply de pump.fun (10^15)
  entra.
- No se leen launches de otros launchpads (bonk.fun, Raydium LaunchLab).
- InsightX Atlas (segunda fuente de vínculos) no se integró: no hay key en el entorno de `api/`.
