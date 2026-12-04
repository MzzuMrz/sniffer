# Spike · De dónde sale cada cohorte del estudio de supervivencia (2026-12-03)

Medido el 2026-12-03 entre las 15:00 y las 16:00 UTC con la key de la hackatón (CoinGecko Pro, plan Analyst) y
Helius. Costo: 237 llamadas a CoinGecko y 210 créditos de Helius. No se guardó ninguna respuesta cruda: los
scripts imprimían solo conteos. Este spike alimenta el ADR 0038.

## La key

`GET /key`: plan "Other", 500 pedidos por minuto, 500.000 llamadas por mes, 77 usadas antes del spike.

## Ids de dex en Solana (`/onchain/networks/solana/dexes`)

De los launchpads: `pump-fun` (curva de pump.fun), `pumpswap`, `raydium-launchlab`, `letsbonk-fun`, `meteora-dbc`,
`bags-fm`, `moonshot`, `moonit`, `boop-fun`, `heaven`, `daos-fun` y `metadao`. La lista tiene 40 dexes y entra en
una página.

## Megafilter no sirve como denominador

`/onchain/pools/megafilter`, ventanas de una hora por `pool_created_hour_min/max`, orden `pool_created_at_desc`:

| Dex | 4–7 h | 48–49 h | 7 días | 14 días | 35 días |
| --- | --- | --- | --- | --- | --- |
| `pump-fun` | 1.066 a 1.319 | ≥600 (580 sin trades en 24 h) | — | — | 7 |
| `meteora-dbc` | — | 107 (todos sin trades en 24 h) | 15 | 0 | — |
| `raydium-launchlab` | — | 44 | 12 | 0 | — |
| `letsbonk-fun` | — | 31 | — | — | — |

- **Pasados unos días, megafilter deja de listar casi todos los pools.** A los 14 días quedan cero, también con
  `tx_count_min=0` y `reserve_in_usd_min=0` explícitos. Una cohorte vieja tomada de megafilter tiene solo
  sobrevivientes. Con ese método, la supervivencia a 7 y 30 días sale inflada.
- **Ni siquiera joven está completo.** Para una hora de pump.fun (08:56–09:55 UTC), la cadena registró 1.122
  creaciones y megafilter listó 1.063 (94,7 %). Los 30 faltantes que se revisaron con `pools/multi`, buscando por la
  dirección de su curva, existen en CoinGecko con reserva 0 y sin transacciones: son lanzamientos sin una sola
  compra. Megafilter los filtra.
- No hay tope de páginas visible: una hora de pump.fun se recorrió entera en 68 páginas de 20.
- Las categorías de launchpad (`/onchain/categories/{id}/pools`) no sirven: `letsbonkfun-launchpad` trae una sola
  página de otro dex y `believeapp-launchpad` pools viejos.

## pump.fun se cuenta desde la cadena

- La mint authority de pump.fun (`TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM`) aparece en cada creación. Se leyó
  una página de 100 transacciones exitosas con `getTransactionsForAddress`: las 100 eran un `create_v2` de pump.fun
  y ninguna era otra cosa.
- En esa página hay 59 wallets creadoras distintas, y la que más creó lanzó 13 tokens en unos 3 minutos.
- **Volumen:**
  - Entre 1.122 y 2.012 creaciones exitosas por hora, según la hora.
  - Una hora de hace 48 h tuvo 2.145 firmas, 133 de ellas fallidas.
  - Son entre 27.000 y 48.000 por día.
- **Costo** con páginas completas de 100: 10 créditos por página, o sea entre 110 y 200 créditos por hora, unos
  4.500 por día. Con eso se tiene cada mint y su creador.

## Lo que CoinGecko sabe de un token sin trades

- `pools/multi` con la dirección de la curva lo devuelve con `reserve_in_usd` en 0 y transacciones en `null`.
- `pools/{curva}/ohlcv/day` responde 200 con una lista vacía.
- Para Sniffer, eso es "sin un día de trading real", igual que en el caso (ADR 0037).

## Decisiones que salen de acá (ADR 0038)

1. **pump.fun:**
   - **Denominador:** todos los lanzamientos, contados desde la cadena.
   - **Muestra:** se elige por hash del mint.
   - **Seguimiento:** cada token de la muestra se sigue con `pools/multi` y velas diarias, por las direcciones
     derivadas.
2. **Otros launchpads:**
   - **Cohorte:** se captura de megafilter mientras los pools son jóvenes (cada hora, con margen hasta 48 h). Así
     entran también los que se apagaron.
   - **Aviso:** el estudio aclara que esa cohorte es la que CoinGecko lista, que no incluye los lanzamientos sin
     ningún trade.
   - **Por qué no hay backfill:** megafilter ya borró los pools viejos, así que no se puede reconstruir para atrás.
3. **Comparación pareja entre launchpads:** para pump.fun se calcula también la supervivencia entre los tokens
   que tuvieron al menos un trade. Es la misma base que megafilter da para los demás.

## Corrida real del pipeline (2026-12-03, base aparte `study_trial`)

- **Conteo en cadena.** 4 horas de pump.fun del 2026-11-20 dieron 1.748, 1.502, 1.562 y 1.473 creates, 6.285 en
  total. Cada hora costó 19 páginas (190 créditos). Con la muestra de 25 ‰ se siguen 158 tokens.
- **Seguimiento con velas por hora.**
  - 150 de los 158 tuvieron al menos un día de operación real.
  - Al día 1 seguían 6 (4 %), y al día 7, 1 (0,7 %, IC 0,1–3,7 %).
  - Graduaron 6 de 158 (3,8 %).
  - Son unos 1.570 creates por hora, dentro de lo medido en el spike (1.122–2.012 por hora).
- **Captura de 32 horas con megafilter.** Ninguna ventana llegó al tope de 60 páginas.

  | Launchpad | Pools por hora (rango) | Total |
  | --- | --- | --- |
  | meteora-dbc | 49–123 | 2.533 |
  | raydium-launchlab | 0–73 | 536 |
  | letsbonk-fun | 0–35 | 246 |
  | bags-fm | 0–23 | 120 |

- **Costo en régimen.**
  - Megafilter: unas 16 llamadas por hora.
  - Seguimiento: unos 2.200 tokens muestreados por día, leídos 3 veces cada uno. Son unas 8.000 llamadas por día,
    dentro de `STUDY_COINGECKO_DAILY_CALLS=12000`.
