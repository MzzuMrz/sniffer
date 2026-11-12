# Fase 1: overview, security y holders con datos reales (20 tokens de pump.fun)

Fecha de las corridas: 2026-11-12. Código: rama `api/phase-1` (ADR 0017). Todo lo que sigue es
medido sobre estos 20 tokens. Cuando un número no sale de la medición, se dice.

## Resumen

| Criterio | Objetivo | Medido | |
| --- | --- | --- | --- |
| Overview listo en un caso nuevo | p95 < 5 s (PRD) | p50 1,1 s · p95 2,1 s · máx. 2,2 s | cumple |
| Caso completo en un token típico | < 60 s (PRD) | holders, el último módulo: p50 11,4 s · p95 25,9 s · máx. 40,7 s | cumple |
| Reabrir un caso ya armado | < 1 s (PRD) | p50 67 ms · p95 201 ms · máx. 269 ms | cumple |
| Respuestas 500 | ninguna | ninguna (solo 200 y 201 en las 20 corridas) | cumple |
| Costo variable por caso | contra 20 USD de fee | p50 423 créditos de Helius, unos 0,002 USD | 0,01 % del fee |
| Key en logs, respuestas y filas guardadas | ninguna | ninguna en 745 MB revisados | cumple |

Los módulos de fase 1 quedaron `ready` en 19 de 20 tokens. En ANSEM (154.704 holders según Jupiter),
security y holders quedaron `partial`: la lista de holders se corta en 200.000 cuentas de token, y el
gap lo dice.

Lo más importante no está en los tiempos. Está en la calidad del mapa de holders:

- **El motor se pasó** en los tokens grandes. El 56 % de los links (676 de 1.208) son transferencias
  directas del token que redondean a 0,0 % del supply, casi siempre repartos de una wallet a muchas
  en una sola transacción. Cada una es un link `fact` y arman clusters de 27, 33, 42 y 81 wallets.
  Sin esas transferencias, los clusters de esos tokens quedan en 2 o 3 wallets.
- **El motor se quedó corto** cuando el fondeador común de varios holders no tiene el token. Para el
  motor de la etapa 4 esa wallet no es del caso y no la une a nada. En 22 de los 23 pares medidos el
  fondeador tenía perfil de servicio (100 o más transacciones en la hora del fondeo), así que no unir
  es lo correcto. En uno no: ver el caso 1017.

Las dos cosas son reglas de links y grupos, que esta etapa debía usar sin cambios. Quedan como
propuestas al final.

## Cómo se midió

- **API.** La API real, en `DATA_MODE=live`, en una máquina de desarrollo, con Postgres y Redis de
  `docker compose`, sobre una base nueva y con la caché vacía. Los tiempos son de un primer armado.
- **Orden.** Un caso a la vez, como lo pediría un usuario: abrir el caso, seguir el estado y leer los
  nueve módulos. Después, desde otra sesión, se reabre el caso. Script: `api/src/phase1-report.ts`.
- **Tiempos.** Del lado del servidor: desde que se crea el armado hasta el evento en que el módulo
  termina (`build_events`), según `GET /internal/cases/{id}/diagnostics`. Reabrir se mide en el
  cliente: `GET /cases/{id}` más los nueve módulos, en serie, desde una sesión nueva.
- **Percentiles.** Por rango más cercano sobre 20 valores: p50 es el 10.º valor ordenado y p95 el
  19.º. Con 20 muestras, el p95 es casi el máximo. No es una estimación de la población de tokens.
- **Costo.** Créditos de Helius según su tabla de facturación (`research/notes/helius-rpc.md`), que
  el medidor anota por pedido: 1 por método estándar y por página de `getProgramAccountsV2`, 10 por
  `getTransactionsForAddress`. DexScreener y Jupiter, sin key, cuestan 0. Los pedidos fallidos se
  anotan con 0 créditos.
- **Plan de la key.** La key usada no tiene Wallet API (`identity` y `funded-by` responden 403). No
  hay etiquetas de exchanges; las reemplaza la heurística de actividad del ADR 0017.
- **Corridas.** Se hicieron tres sobre los mismos 20 tokens. La primera y la segunda encontraron los
  problemas de la sección "Lo que la corrida encontró y se corrigió". Los números de este informe son
  de la tercera, con el código final. La corrección de texto del caso 1014 es posterior a esa corrida
  y se comprobó re-armando ese caso.

## Los 20 tokens

Mezcla pedida: graduados y en curva, SPL y Token-2022.

- Los Token-2022 salieron de DexScreener (búsquedas y perfiles recientes, sin key). Todos los tokens
  recientes son Token-2022: pump.fun crea con `create_v2` desde el 2025-11-11.
- Los SPL salieron de la cadena, de antes de esa fecha: creates leídos del historial de la PDA
  `mint-authority` de pump.fun, y migraciones del historial de su `withdraw_authority`. A esto se suma
  la moneda de 2025-03 de `onchain-primitives.md`.

Quedaron 8 Token-2022 graduados, 5 Token-2022 en curva, 4 SPL graduados y 3 SPL en curva. Movember
estaba en curva al elegirlo y migró antes de la corrida; la tabla muestra el estado leído.

| Caso | Mint | Símbolo | Programa | Estado | Holders | Overview (s) | Holders (s) | Módulos de fase 1 en partial | Créditos | Llamadas (de caché) | Reabrir (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1001 | `3tM2…pump` | $21 | Token-2022 | graduado | 106 | 1,6 | 10,4 | ninguno | 433 | 55 (7) | 149 |
| 1002 | `4Cxj…pump` | $mihao | Token-2022 | graduado | 31,470 | 1,4 | 17,6 | ninguno | 399 | 57 (7) | 54 |
| 1003 | `9cRC…pump` | $ANSEM | Token-2022 | graduado | 154,704 | 1,5 | 40,7 | security, holders | 492 | 80 (9) | 67 |
| 1004 | `5qaP…pump` | $Max | Token-2022 | graduado | 13,565 | 1,2 | 25,9 | ninguno | 427 | 58 (7) | 269 |
| 1005 | `4FP2…pump` | $Huang | Token-2022 | graduado | 3,369 | 2,2 | 14,3 | ninguno | 344 | 47 (7) | 111 |
| 1006 | `77Hq…pump` | $updog | Token-2022 | graduado | 3,184 | 1,8 | 12,5 | ninguno | 375 | 57 (13) | 69 |
| 1007 | `CGED…pump` | $BURNIE | Token-2022 | graduado | 10,641 | 1,1 | 17,3 | ninguno | 437 | 59 (7) | 201 |
| 1008 | `AzsR…pump` | $Movember | Token-2022 | graduado | 94 | 1,1 | 13,2 | ninguno | 483 | 60 (7) | 63 |
| 1009 | `27TZ…pump` | $Desk | Token-2022 | en curva | 72 | 0,9 | 14,3 | ninguno | 503 | 60 (5) | 67 |
| 1010 | `FTu5…pump` | $FOOD | Token-2022 | en curva | 212 | 0,7 | 14,1 | ninguno | 423 | 52 (5) | 64 |
| 1011 | `CPAw…pump` | $DCC | Token-2022 | en curva | 20 | 0,9 | 8,1 | ninguno | 414 | 54 (7) | 51 |
| 1012 | `GTPV…pump` | $Pockyify | Token-2022 | en curva | 47 | 0,7 | 8,5 | ninguno | 423 | 52 (5) | 57 |
| 1013 | `96KR…pump` | $UTANG | Token-2022 | en curva | 68 | 2,1 | 13,5 | ninguno | 423 | 52 (5) | 61 |
| 1014 | `7LSs…pump` | $Figure | SPL | graduado | 2,971 | 1,3 | 11,4 | ninguno | 474 | 60 (7) | 57 |
| 1015 | `BTyH…pump` | $CNYX | SPL | graduado | 78 | 1,4 | 8,1 | ninguno | 443 | 56 (7) | 69 |
| 1016 | `AbQN…pump` | $POGE | SPL | graduado | 257 | 1,3 | 8,0 | ninguno | 413 | 55 (9) | 98 |
| 1017 | `BLTH…pump` | $ROOMCON | SPL | graduado | 311 | 1,0 | 7,5 | ninguno | 433 | 55 (7) | 57 |
| 1018 | `9XUC…pump` | $BARCORE | SPL | en curva | 4 | 1,1 | 3,3 | ninguno | 93 | 21 (7) | 71 |
| 1019 | `6EEE…pump` | $dwud | SPL | en curva | 1 | 0,9 | 4,4 | ninguno | 82 | 17 (5) | 121 |
| 1020 | `7jSw…pump` | $SUNPERP | SPL | en curva | 1 | 0,9 | 2,8 | ninguno | 62 | 15 (5) | 43 |

Notas sobre las columnas:

- "Holders" es el conteo del overview, que viene de Jupiter. El módulo de holders cuenta con su
  propio escaneo y puede diferir: en 3tM2 la primera corrida dio 117 por escaneo contra 112 de
  Jupiter, con minutos de diferencia entre las lecturas.
- Los otros seis módulos (deployer, funding, social, summary, watchlists y cases) quedan `partial` en
  todos los casos, con el gap "module not live yet". Es lo pedido para esta fase y no se repite en la
  tabla.
- "Llamadas" son los pedidos a proveedores del armado. "De caché" son los que se sirvieron de
  `raw_responses` o se compartieron con otro módulo en vuelo, sin ir al proveedor.

### Por qué quedó partial cada módulo de fase 1

Solo ANSEM (1003): "The holder list could not be read (error: the holder list stops after 20 pages
of 10,000 token accounts)". El tope de 20 páginas es un parámetro (`maxHolderPages`, ADR 0017). Leer
la lista completa de ANSEM habría llevado más páginas y más de 60 s.

Hay gaps abiertos que no vuelven `partial` el módulo:

- 1015, 1016, 1017, 1018, 1019 y 1020: "Price, volume and liquidity: DexScreener lists no pool for
  this mint". Son tokens viejos o muertos sin pool en DexScreener; el market cap se muestra "not read".
- En todos: "Any team allocation outside the token's own wallets" (off-chain, siempre `unverified`).

## Tiempos contra el PRD

| | p50 | p95 | máx. | Objetivo PRD |
| --- | --- | --- | --- | --- |
| Overview listo | 1.141 ms | 2.128 ms | 2.156 ms | < 5 s |
| Security listo | 1.714 ms | 9.637 ms | 30.349 ms | — |
| Holders listo (= caso completo) | 11.354 ms | 25.901 ms | 40.665 ms | < 60 s |
| Reabrir desde la base | 67 ms | 201 ms | 269 ms | < 1 s |

El caso completo es el tiempo de holders: los otros seis módulos terminan apenas empieza el armado.
Security depende de la lista completa de holders (para la concentración), por eso en tokens grandes
tarda tanto como el escaneo. El PRD no le pone objetivo propio.

Lo que no se midió: casos en paralelo (el tokenomics prevé hasta 5) y armados con la caché ya
caliente. Con 5 en paralelo, el límite de Jupiter sin key (0,5 pedidos por segundo) agregaría hasta
unos 10 s al overview del quinto caso. Es una cuenta, no una medición.

## Costo por caso contra el fee

| | p50 | p95 | máx. | total (20 casos) |
| --- | --- | --- | --- | --- |
| Créditos de Helius | 423 | 492 | 503 | 7.576 |

- **En dólares.** Al precio publicado del crédito extra de Helius (5 USD por millón, el mismo que
  surge del plan Developer: 49 USD por 10 M), 423 créditos son 0,0021 USD y 503 son 0,0025 USD. Contra
  el fee de `docs/tokenomics.md` es el 0,01 % de 20 USD (SOL o USDC) y el 0,02 % de 10 USD ($THREAD).
- **Entra en el plan.** Con 423 créditos por caso, el millón del plan Free alcanza para unos 2.360
  casos y los 10 M del Developer para unos 23.600. Es una división, no una medición de un mes de uso.
- **De dónde salen.** El 98,7 % sale de `getTransactionsForAddress` (10 créditos cada uno): dos por
  wallet del caso, primeras transacciones y última actividad del token, para los 20 mayores holders
  más el deployer. Mint, metadata, curva y pool cuestan 1 crédito, y la lista de holders 1 por cada
  10.000 cuentas.
- **Lo que no incluye.** Ni la X API (social no es live), ni etiquetas pagas (la Wallet API sumaría
  unos 100 créditos por caso con `batch-identity`), ni servidores. Tampoco el almacenamiento: guardar
  cada respuesta cruda ocupó 228 MB en disco para los 20 casos (706 MB de JSON). Unos 11 MB por caso,
  casi todo páginas de 100 transacciones completas.

## Lo que la corrida encontró y se corrigió

Las tres corridas sirvieron para corregir el código. Cada corrección tiene su commit en la rama.

1. **El overview esperaba la lista completa de holders para contarlos.** Primera corrida: p95 11,4 s
   y máximo 31,8 s, fuera del objetivo. Ahora el conteo del overview viene de Jupiter (una llamada,
   citada como "count per Jupiter") y el overview no depende del escaneo.
2. **Los módulos repetían el escaneo.** Las claves de paginación de Helius cambian en cada pedido, así
   que dos módulos que escaneaban a la vez leían cada página dos veces. Ahora hay un escaneo por armado,
   compartido por security y holders.
3. **En SPL Token el escaneo no terminaba.** Sin `dataSize: 165`, `getProgramAccountsV2` recorre todo
   el programa y devuelve páginas vacías con clave de paginación. Un token con 11 cuentas llegó a 20
   páginas. Con el filtro, una página.
4. **Un token migrado se leía como no migrado.** updog cotiza contra otra moneda de pump (mihao), no
   contra SOL, y el pool canónico se derivaba con SOL. Ahora la cotización se lee de la curva.
5. **El fondeo del deployer salía de sus primeras transacciones.** En mihao eso dio un fondeo de hace
   tres años ("1588176 minutes before the create"). Ahora se lee lo que entró justo antes del create.
6. **Un hot wallet de exchange fondeaba al deployer como si fuera una persona.** El chequeo de
   actividad miraba la actividad de hoy, y los hot wallets rotan: `5tzF…uAi9` firmó más de 1.000
   transacciones en la hora del fondeo y hoy firma unas 4 por hora. Ahora se mide en la hora del fondeo.
7. **Una venta en la curva tiraba abajo el módulo.** El SOL de la venta no es una instrucción de
   transferencia, y el presenter de evidencia lo exigía. Ahora describe la venta sin el monto de SOL.
8. **Texto falso en un link mixto** (caso 1014, ver la revisión manual): decía "before launch" para un
   SOL enviado dos meses después.

## Calidad del motor sobre datos reales

### Se pasó: transferencias ínfimas del token como vínculo fuerte

La etapa 4 trata toda transferencia directa del token entre dos wallets del caso como un link `fact`.
Para el SOL hay un mínimo (0,01 SOL); para el token no hay ninguno.

| Caso | Links | Transferencias de token | de 0,0 % del supply | Clusters del motor | Mayor cluster | Sin las de 0,0 % |
| --- | --- | --- | --- | --- | --- | --- |
| 1002 mihao | 458 | 443 | 366 | 3 | 27 | 1 de 2 |
| 1003 ANSEM | 314 | 312 | 134 | 1 | 81 | 2 (3 y 2) |
| 1004 Max | 172 | 165 | 104 | 1 | 42 | 2 (3 y 2) |
| 1005 Huang | 126 | 109 | 64 | 1 | 33 | 1 de 3 |
| 1007 BURNIE | 23 | 22 | 7 | 5 | 5 | 1 de 5 |

Las columnas de clusters salen de recalcular las componentes desde el payload del módulo, con las
transferencias de 0,0 % y sin ellas. En todo el muestreo hay 1.208 links: 676 son transferencias de
0,0 %.

### Se quedó corto: un fondeador común que no tiene el token

Para la etapa 4, una wallet es del caso si es holder, deployer o fondeó al deployer, y los links solo
unen wallets del caso. Se buscaron, entre los 20 mayores holders de cada caso, los que comparten su
primer fondeador (la primera transferencia de 0,01 SOL o más), y se midió la actividad de ese
fondeador en la hora del fondeo:

- 23 pares (caso, fondeador) en 15 de los 20 casos, con 11 fondeadores distintos. Ninguno tiene el
  token. Varios se repiten entre tokens que no tienen nada que ver: `5tzF…uAi9` en 9 casos y
  `AgmL…zN51` en 3.
- 22 de los 23 firmaron 100 transacciones o más en esa hora: perfil de servicio. No unirlos es lo que
  pide la regla 3.
- 1 no: el caso 1017, revisado abajo.

## Revisión manual de tres casos

**No se pudo abrir ningún explorador desde esta sesión.** Solscan respondió 403. explorer.solana.com y
orbmarkets.io respondieron 429 (control antibots). La API de SolanaFM respondió 502. OKLink y
SolanaBeach entregan una aplicación sin datos en el HTML. En su lugar, las transacciones y cuentas que
cita cada caso se releyeron una por una en el RPC público de Solana (`api.mainnet-beta.solana.com`).
Es la fuente de explorer.solana.com y es independiente de Helius. Para repetirlo en un navegador, las
firmas están abajo.

### 1014 · $Figure (SPL, graduado): acertó en el vínculo; el texto se pasó y se corrigió

El motor muestra el Cluster A: D5yy…Sk3M, BKx1…7VCo y EMNv…3aa1, con 11,9 % del supply, "linked by a
shared funder (3boQ…iyYw)". En el RPC público:

- `RjdtHDzh…`: 2025-03-21 19:40, 3boQ manda 37 SOL a EMNv (diez días antes del create, el 2025-03-31).
- `5ZqE4Hdh…`: 2025-05-02, 3boQ manda 35.000.000 Figure (3,5 % del supply) a D5yy.
- `BJ7MWjYU…`: 2025-06-11, 3boQ manda 1 SOL a D5yy.
- `KVKyCpas…` y `39xvECH2…`: 2025-10-11, 3boQ manda 1 % del supply a BKx1 y otro 1 % a D5yy.

Las cinco transferencias existen tal como las cita el motor. Que una wallet reparta SOL y 5,5 % del
supply entre tres holders es un vínculo real. El nivel `fact` y el caveat ("no prueba dueño común")
son correctos.

El texto se pasó: decía "3boQ sent D5yy 1.00 SOL before launch; later sent 4.5%". El SOL fue dos meses
después del create y el primer token, antes que ese SOL. Se corrigió (`link.mixed`). Re-armado bajo
demanda, el caso dice: "3boQ…iyYw sent D5yy…Sk3M 1.00 SOL on 2025-06-11; 3boQ…iyYw also sent 4.5% of
supply to D5yy…Sk3M."

### 1002 · $mihao (Token-2022, graduado): se pasó

El motor muestra tres clusters, de 27, 14 y 13 holders. Los sostienen 366 transferencias de 0,0 % del
supply. En el RPC público:

- `DW9t5qWN…` (2026-11-12 03:27, fee payer HckQ…): `7jMx…ixw5` reparte en una sola transacción
  entre 147.991 y 22.260.009 unidades crudas (de 0,15 a 22 tokens, sobre 1.000 millones) a ocho
  wallets.
- `3ArRLGqB…` (04:14): la misma wallet repite el reparto, con cantidades menores.

Las transferencias existen, pero no son lo que un vínculo de holders quiere decir. Es un reparto
masivo de polvo, como un airdrop o un bot de recompensas. Sin esas transferencias, mihao queda con un
grupo de 2.

### 1017 · $ROOMCON (SPL, graduado): se quedó corto

El mapa muestra dos links débiles de timing (7Yvj…XatB · DSPw…x9MB y DSPw…x9MB · 22m7…w7cv) y ningún
grupo. En el RPC público:

- `2WPrXUf6…`: 2025-07-04 00:00:31, `9aun…P6K` manda 5 SOL a DSPw…x9MB.
- `57RrpQCg…`: 00:00:41, `9aun…P6K` manda 5 SOL a 4onF…KUep.
- `2qovEWMp…`: 00:01:16, `9aun…P6K` manda 5 SOL a 7Yvj…XatB.

Tres montos iguales a tres top holders en 45 segundos, desde una wallet que en esa hora firmó 33
transacciones, por debajo del umbral de servicio. Es el patrón que el PRD llama "Shared funding source",
y el producto no lo muestra: `9aun` no tiene el token ni fondeó al deployer, así que para el motor no
es del caso. El link de timing entre 7Yvj y DSPw es correcto, pero se queda en la superficie.

## Propuestas que salen del informe

Ninguna se aplicó en esta etapa: tocan cómo se arman links y grupos, que debía quedar igual. Van a
ADR antes de cambiar el motor.

1. **Umbral para transferencias del token.** Un mínimo de 0,01 % del supply para crear un link
   `token_transfer`. Debajo, la transferencia queda como contexto. Es el equivalente del mínimo de
   0,01 SOL que ya existe para el fondeo.
2. **Fondeador común fuera del caso.** Si dos o más wallets del caso tienen el mismo primer fondeador
   y ese fondeador no es un servicio, mostrarlo como hub con nivel `indication` y su alternativa, aunque
   no tenga el token.
3. **Etiquetas.** Con el plan Developer, `batch-identity` (unos 100 créditos por caso) reemplaza a la
   heurística de actividad como fuente principal de etiquetas de exchanges.
4. **Almacenamiento.** Guardar completas solo las respuestas que sostienen evidencia citada, y de las
   demás guardar el hash y la consulta. Hoy son unos 11 MB por caso.

## Cómo se reproduce

```bash
cd api && pnpm build
DATA_MODE=live INTERNAL_DIAGNOSTICS=true DATABASE_URL=<base nueva> PORT=8792 node dist/main.js &
node dist/phase1-report.js http://127.0.0.1:8792 tokens.json out.json
```

`tokens.json` es la lista de mints de la tabla. La key se lee de `api/.env` (`HELIUS_API_KEY`). El
script habla solo con la API y nunca la ve.
