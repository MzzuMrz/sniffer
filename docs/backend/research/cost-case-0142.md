# Costo de armar el caso 0142 con datos reales

Estimación, consulta por consulta, de cuánto cuesta armar el caso $GRAIN completo si fuera un token real, comparada
con el fee de 20 USD de `docs/tokenomics.md`. Fecha de acceso de los precios: 2026-11-12.

**Qué está verificado y qué no.** Los precios unitarios son **[V]** (URL en cada fila de la tabla de precios). Los
tamaños salen del fixture (`web/js/data.js`). La cantidad de llamadas por paso, el recorte a los 50 holders más
grandes y la cuenta son **[I]**: es un diseño propuesto, no medido. Donde la doc oficial se contradice, se usa el valor
más caro.

## Tamaño del caso (del fixture)

| Dato | Valor en el fixture |
|---|---|
| Holders | 2.317 |
| Wallets que se analizan en detalle | top 50 holders sin pool ni labels, más deployer, funder, hop y la wallet hermana |
| Transacciones del deployer | 1.284 |
| Lanzamientos del deployer | 4 (MOSS, TALLOW, BRINE, GRAIN) |
| Saltos de fondeo | 13, con 2 wallets aguas arriba del funder |
| Evidencias de transacción citadas | 16 (E-01 a E-16) |
| Cuenta de X | 1, con 14 posts que mencionan el mint, 3 handles y 23 capturas |
| Ventana de búsqueda en X | 2026-03-12 a 2026-10-19: 221 días, 8 páginas de 31 días |

## Precios unitarios usados

| Concepto | Precio | Fuente | Estado |
|---|---|---|---|
| Llamada RPC estándar (`getAccountInfo`, `getMultipleAccounts`, `getTokenSupply`) | 1 crédito | https://www.helius.dev/docs/billing/credits.md | [V] |
| `getTransaction` | 1 crédito según la página de créditos, 10 según el índice RPC: se usa 1 a 10 | https://www.helius.dev/docs/billing/credits.md, https://www.helius.dev/docs/api-reference/rpc/http/llms.txt | [V] (conflicto) |
| DAS (`getTokenAccounts`, hasta 1.000 por llamada) | 10 créditos | https://www.helius.dev/docs/billing/credits.md | [V] |
| `getTransactionsForAddress` modo firmas (hasta 1.000) | 10 créditos | https://www.helius.dev/docs/billing/credits.md | [V] |
| `getTransactionsForAddress` modo completo | 10 créditos cada 100 transacciones | https://www.helius.dev/docs/billing/credits.md | [V] |
| `getTransfersByAddress` (hasta 100) | 10 créditos | https://www.helius.dev/docs/billing/credits.md | [V] |
| Parsed Events `transaction-history` / `transactions` (hasta 100) | 10 créditos | https://www.helius.dev/docs/billing/credits.md | [V] |
| Parsed Events `scan` | 10 créditos + 1 por cada 1.000 transacciones escaneadas | https://www.helius.dev/docs/api-reference/parsed-events/scan.md | [V] |
| Wallet API (`funded-by`, `batch-identity` hasta 100 direcciones) | 100 créditos por request | https://www.helius.dev/docs/billing/credits.md | [V] |
| Crédito extra de Helius | 5 USD por millón | https://www.helius.dev/docs/billing/additional-credits.md | [V] |
| Plan Developer de Helius | 49 USD por mes, 10 M créditos (Wallet API identity y funded-by dan 403 en Free) | https://www.helius.dev/docs/billing/plans.md, https://www.helius.dev/docs/wallet-api/overview.md | [V] |
| X API: User read | 0,010 USD por usuario | https://docs.x.com/x-api/getting-started/pricing | [V] |
| X API: Post read | 0,005 USD por post | https://docs.x.com/x-api/getting-started/pricing | [V] |
| X API: Counts all | 0,010 USD por request | https://docs.x.com/x-api/getting-started/pricing | [V] |
| DexScreener | gratis, sin key, 300 req/min | https://docs.dexscreener.com/api/reference | [V] |
| Jupiter Tokens y Price | gratis sin key a 0,5 req/s | https://developers.jup.ag/docs/portal/migration | [V] |
| Solana Tracker (`/ath`, `/deployer`) | plan Free: 2.500 requests por mes; Advanced 50 EUR por mes, 200.000 requests | https://docs.solanatracker.io/pricing | [V] |
| RugCheck `report`, GoPlus `token_security` | gratis sin key (límites de producción sin confirmar) | https://api.rugcheck.xyz/swagger/doc.json, https://docs.gopluslabs.io/reference/solanatokensecurityusingget | [V] |
| Wayback CDX y replay | gratis | https://github.com/internetarchive/wayback/tree/master/wayback-cdx-server | [V] |

## Consulta por consulta

Créditos de Helius en rango bajo y alto. El rango bajo usa `getTransactionsForAddress` ascendente para el fondeo (10
créditos por wallet, lógica propia); el alto usa Wallet API `funded-by` (100 por wallet) y supone una página extra en
cada listado.

| # | Módulo | Consulta | Llamadas | Créditos bajo | Créditos alto | USD fuera de Helius |
|---|---|---|---|---|---|---|
| 1 | 01 | `getMultipleAccounts`: mint, bonding curve, pool, metadata | 1 | 1 | 1 | — |
| 2 | 01 | Tx de create: `getTransactionsForAddress` firmas, ascendente, sobre la PDA de la curva | 1 | 10 | 10 | — |
| 3 | 01 | `getTransaction` del create | 1 | 1 | 10 | — |
| 4 | 01 | Tx de migración: firmas de la PDA `pool-authority` + `getTransaction` | 2 | 11 | 20 | — |
| 5 | 01 | JSON de metadata (`uri`, gateway IPFS) | 1 | 0 | 0 | 0 |
| 6 | 01 | Mercado: DexScreener + Jupiter; pico: Solana Tracker `/ath` | 3 | 0 | 0 | 0 (cuota Free) |
| 7 | 02 | Holders: DAS `getTokenAccounts`, 2.317 cuentas | 3 | 30 | 30 | — |
| 8 | 02 | `getTokenSupply` | 1 | 1 | 1 | — |
| 9 | 02 | Labels: `batch-identity` de ~130 direcciones (top 100 + contrapartes) | 1 a 2 | 100 | 200 | — |
| 10 | 02 | Fondeo de los top 50 holders | 50 | 500 | 5.000 | — |
| 11 | 02 | Transferencias de GRAIN de los top 50 holders (`getTransfersByAddress` con `mint`) | 50 a 100 | 500 | 1.000 | — |
| 12 | 02 | Compras tempranas (E-08): Parsed Events `scan` ascendente sobre la curva | 1 a 2 | 11 | 40 | — |
| 13 | 03 | Supply del LP mint y saldos de los vaults del pool | 2 | 2 | 2 | — |
| 14 | 03 | RugCheck o GoPlus (contraste) | 1 | 0 | 0 | 0 |
| 15 | 04 | "First seen": firmas ascendentes, límite 1 | 1 | 10 | 10 | — |
| 16 | 04 | "Transactions": contar 1.284 firmas | 2 | 20 | 20 | — |
| 17 | 04 | "Funded by" + último ingreso de SOL antes del create | 2 | 20 | 110 | — |
| 18 | 04 | "GRAIN held": `scan` del deployer filtrado por el mint | 1 | 12 | 12 | — |
| 19 | 04 | Lanzamientos: `scan` del deployer por `create` / `create_v2` | 1 | 12 | 12 | — |
| 20 | 04 | Ventas del dev en MOSS, TALLOW y BRINE: `scan` con 3 mints | 1 a 3 | 12 | 36 | — |
| 21 | 04 | Pico y valor actual de los lanzamientos: Solana Tracker `/deployer` + `/ath` × 3 | 4 | 0 | 0 | 0 (cuota Free) |
| 22 | 04 | Wallet hermana (hipótesis): fondeo + creates | 2 | 22 | 112 | — |
| 23 | 05 | Fondeo aguas arriba del funder y del hop | 2 | 20 | 200 | — |
| 24 | 05 | Segundo ingreso del hop (40 SOL) | 1 | 10 | 10 | — |
| 25 | 05 | Salidas del funder | 1 a 3 | 10 | 30 | — |
| 26 | 05 | Actividad de la wallet sujeto después del lanzamiento (liquidez, bridge) | 1 a 5 | 10 | 50 | — |
| 27 | 05 | Labels de contrapartes nuevas | 0 a 1 | 0 | 100 | — |
| 28 | 05 | Detalle de las 16 transacciones citadas | 1 a 16 | 10 | 160 | — |
| 29 | 06 | X: usuario por handle | 1 | — | — | 0,010 |
| 30 | 06 | X: post fijado | 1 | — | — | 0,005 |
| 31 | 06 | X: conteo de menciones del mint, 8 páginas | 8 | — | — | 0,080 |
| 32 | 06 | X: los 14 posts que mencionan el mint | 1 | — | — | 0,070 |
| 33 | 06 | X: menciones de MOSS y TALLOW (2 conteos + ~10 posts) | 3 | — | — | 0,070 |
| 34 | 06 | X: confirmar si ~10 posts archivados siguen vivos (solo se cobran los vivos) | 1 | — | — | 0 a 0,050 |
| 35 | 06 | Wayback: CDX de 3 handles en 2 hosts y ~25 capturas | ~31 | — | — | 0 |
| 36 | 07, 09 | Resumen y snapshot: derivados de lo ya leído | 0 | 0 | 0 | 0 |
| | | **Total** | | **1.335** | **7.176** | **0,235 a 0,285** |

## Resultado

| Concepto | Bajo | Alto |
|---|---|---|
| Helius, al precio de crédito extra (5 USD por millón) | 0,007 USD | 0,036 USD |
| X API | 0,235 USD | 0,285 USD |
| Mercado, seguridad y archivos (cuotas gratis) | 0 | 0 |
| **Costo variable por caso** | **≈ 0,24 USD** | **≈ 0,32 USD** |
| Fee del análisis (`docs/tokenomics.md`) | 20 USD | 20 USD |
| Parte del fee para operación (50%, pago en SOL o USDC) | 10 USD | 10 USD |
| **Costo variable sobre el fee** | **1,2%** | **1,6%** |

Entre el 89 y el 97% del costo variable es la X API. Helius es casi gratis por caso.

**Sensibilidad [I]:**

- Analizar el fondeo de los 2.317 holders con `funded-by`, y no solo de los 50 más grandes: 231.700 créditos, 1,16 USD.
- Un token 10 veces más grande en holders y actividad: del orden de 70.000 créditos, 0,35 USD.
- Si `getTransaction` cuesta 10 créditos y se reconstruyen las compras tempranas transacción por transacción en vez
  de usar `scan` (8.000 firmas, como la moneda vista en vivo en `onchain-primitives.md`): +80.000 créditos, 0,40 USD.
- Un rebuild (mismo precio que un análisis nuevo) cuesta casi lo mismo, salvo X: los posts ya leídos el mismo día UTC
  no se vuelven a cobrar (https://docs.x.com/x-api/getting-started/pricing).

## Costos fijos por mes [I]

Con el ejemplo de `docs/tokenomics.md`: 1.000 análisis pagos por mes.

| Concepto | Costo mensual | Fuente |
|---|---|---|
| Helius Developer (10 M créditos alcanzan para 1.390 a 7.490 casos de este tamaño) | 49 USD | https://www.helius.dev/docs/billing/plans.md [V] |
| Solana Tracker: con 5 requests por caso, el plan Free alcanza para ~500 casos; para 1.000 hace falta Advanced | 50 EUR | https://docs.solanatracker.io/pricing [V] |
| Postgres administrado (Supabase Pro o Neon) | ~15 a 25 USD | https://supabase.com/pricing, https://neon.com/pricing [V] |
| Hosting de la API y los workers | no investigado | [NE] |
| Costo variable de 1.000 casos | 240 a 320 USD | tabla de arriba |
| **Total aproximado** | **≈ 305 a 395 USD + 50 EUR** | |
| Fondo de operación del ejemplo de tokenomics (500 pagos en SOL × 10 USD) | 5.000 USD | `docs/tokenomics.md` |

**Respuesta a la pregunta abierta de tokenomics** ("¿El precio de 20 USD cierra con el costo real de RPC por
análisis?"): **sí, con mucho margen** **[I]**. El RPC y el indexer cuestan centavos por caso; el costo variable
entero ronda 0,30 USD, menos del 2% del fee. Tres cosas pueden cambiar la cuenta, y ninguna es RPC:

1. **X API Enterprise.** El Developer Agreement (III.L) dice que pay-per-use es para "applications with a limited
   number of end-users" y que más allá de eso hay que pasar a Enterprise, cuyo precio no está publicado
   (https://docs.x.com/developer-terms/agreement) [V]. Además, el módulo 06 entero espera la aprobación de X
   (`open-questions.md` #1).
2. **Licencias de datos de terceros.** Si mostrar el puntaje o los números de un proveedor (RugCheck, InsightX,
   Birdeye, Bubblemaps) exige un plan pago o un acuerdo, el costo es fijo y hoy desconocido
   (`open-questions.md` #3). Bubblemaps Data API arranca en 170 USD por mes y Birdeye en 39 USD
   (`notes/security-clusters.md`, `notes/market.md`) [V].
3. **Vigilancia.** No entra en el fee del análisis y es recurrente. Estimación **[I]** sobre precios **[V]**: una
   cuenta de X vigilada con la Activity API cuesta ~0,76 USD por mes (150 posts y 2 cambios de perfil a 0,005 USD
   por evento, `notes/social.md`); un token vigilado releyendo sus holders cada 5 minutos cuesta ~259.000 créditos
   por mes (30 créditos × 288 lecturas × 30 días), unos 1,30 USD.

Dos notas sobre el modelo de `docs/tokenomics.md`:

- Los pagos en $THREAD no aportan a operación (el 70% va a la treasury con lock de 12 meses), así que el costo
  variable de esos casos lo pagan los pagos en SOL. Con estos números no es un problema: 0,30 USD por caso contra
  10 USD por caso pagado en SOL.
- La semana gratis (100 análisis) cuesta unos 30 USD de costo variable, más un mes de costos fijos.
