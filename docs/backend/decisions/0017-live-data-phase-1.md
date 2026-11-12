# 0017 · Datos reales, fase 1: overview, security y holders

Fecha: 2026-11-12 · Estado: propuesta · Completa el ADR 0005 (proveedor y cliente) con lo medido en vivo.

## Contexto

La fase 1 del PRD pone datos reales en los tres módulos que más datos comparten (overview, security y
holders). El motor de la etapa 4 ya deriva todo de hechos crudos; falta leerlos de la cadena, con costo
medido, caché, frescura y fallas que no tiren el caso.

La key de Helius disponible no incluye la Wallet API: `identity` y `funded-by` responden 403, que es
lo que la doc dice del plan Free. RPC, DAS, `getProgramAccountsV2`, `getTransactionsForAddress` y
`getTransfersByAddress` sí responden.

## Decisión

**Capa de proveedores propia.** Todo pedido a un proveedor pasa por `api/src/providers/http.ts`. Busca
en caché, aplica un límite de tasa por proveedor y un timeout, reintenta con backoff acotado
(respetando `Retry-After`), valida la respuesta con Zod, guarda la respuesta cruda con su hash y deja
un registro en el medidor (proveedor, endpoint, créditos, caso, armado y módulo). `@solana/kit` queda
para direcciones, PDAs y decodificación de cuentas; el RPC va por esta capa. Así cambia el ADR 0005:
el transporte de kit no reintenta, los métodos de Helius no están en su API tipada y medidor, caché y
evidence store tienen que estar en un solo lugar (`research/clients.md`).

**De dónde sale cada dato**, con los créditos de la tabla de Helius:

| Dato | Llamada | Créditos |
| --- | --- | --- |
| Mint, metadata (Metaplex o Token-2022), bonding curve, pool canónico, LP mint | `getMultipleAccounts` (5 cuentas, un slot); otra llamada si la curva cotiza contra otro token que SOL | 1 (+1) |
| Create y firmante | `getTransactionsForAddress` sobre la curva, ascendente | 10 |
| Migración y quema del LP | `getTransactionsForAddress` sobre la `pool-authority`, ascendente | 10 |
| Lista de holders (dueño y saldo) | `getProgramAccountsV2`, con data slice; en SPL Token con `dataSize: 165` | 1 por 10.000 cuentas |
| Dueño de las cuentas de los 20 mayores holders | `getMultipleAccounts` con data slice vacío | 1 cada 100 |
| Fondeo de cada wallet del caso | `getTransactionsForAddress` ascendente, 10 transacciones; para el deployer, las 10 anteriores al create | 10 |
| Transferencias del token entre holders | `getTransactionsForAddress` descendente, 100 transacciones, con `tokenAccounts` | 10 |
| Actividad de quien fondea a otra wallet del caso | `getTransactionsForAddress` (solo firmas) en la hora alrededor de la transferencia | 10 |
| Precio, volumen 24 h, liquidez, market cap | DexScreener `tokens/v1` | 0 |
| Cantidad de holders del overview | Jupiter `tokens/v2/search`, sin key (0,5 pedidos por segundo), citada "count per Jupiter" | 0 |

**Etiquetas.** Las que salen de la cadena son hechos: la curva y el pool canónico (PDAs de pump.fun),
las cuentas de programas AMM y las direcciones sin clave privada (PDAs). Sin Wallet API no hay
etiquetas de exchanges ni de bridges. Para que un hot wallet sin etiqueta no arme un grupo, una wallet
que firmó 100 transacciones o más en la hora alrededor de su transferencia a una wallet del caso se
etiqueta `high_activity` (fuente `helius-activity`), y el motor la trata como servicio (regla 3). Se
mide en esa hora, no hoy, porque los hot wallets rotan: en vivo, uno con más de 1.000 transacciones en
la hora del fondeo firmaba 4 por hora un año después.

**Lista de holders.** El overview no la espera: la primera corrida midió 31 s en un token de 80.000
holders, y su conteo viene de Jupiter. Security (concentración) y holders comparten un solo escaneo
por armado, porque las claves de paginación de Helius cambian en cada pedido y la caché por consulta
no las reconoce. En SPL Token el escaneo lleva `dataSize: 165`: sin ese filtro, Helius recorre el
programa entero y devuelve páginas vacías.

**Caché y frescura** (PRD). Las respuestas crudas se reutilizan por consulta: precio, volumen y
liquidez por 1 minuto; cuentas, holders e historial por 15 minutos. Un caso ya armado se reabre desde
la base: un `POST /cases` del mismo mint dentro del minuto reabre el mismo armado. Con
`Cache-Control: no-cache` se vuelve a leer todo (bajo demanda).

**Fallas.** Cada pedido tiene 8 s de timeout y hasta 2 reintentos, con backoff de 300 ms a 3 s. Cada
módulo live tiene 60 s. Una lectura que falla queda como `SourceRead` y la regla `sources.unavailable`
la convierte en un gap, con el módulo en `partial`. Si falla la lectura del token, los tres módulos
quedan `partial` con el motivo, y el overview muestra lo que el mercado sí respondió. Ningún módulo
depende de otro.

**Evidence store.** `raw_responses` guarda cada respuesta una vez por consulta y cuerpo, con su hash,
fuente, consulta y fechas. Es también la caché. `case_evidence` fija el alias de cada evidencia del caso
(ADR 0013) bajo un lock por caso, y `evidence_raw` une cada E-xx con las respuestas que lo sostienen.

**Alcance del motor en live.** El motor trata sus hechos como completos y en la fase 1 no lo son: no
hay lanzamientos previos, ni social, ni el historial completo del deployer. En live se descartan los
hallazgos y gaps de módulos que no son live y el trace de fondos (`scopeToLive`): "nunca recibió SOL"
sería una conclusión sacada de hechos que nadie leyó.

**Modo.** `DATA_MODE=demo|live`. En live, los seis módulos sin datos reales responden `partial` con
"module not live yet", nunca datos de GRAIN. La key vive solo en el entorno de `api/` (`api/.env`,
ignorado por git).

## Consecuencias

- El costo por caso se mide, no se estima: el informe de la fase 1 lo da por token
  (`research/phase1-report.md`). Con 20 tokens reales, el p50 es de 423 créditos y el máximo de 503.
- Guardar cada respuesta cruda ocupa unos 11 MB por caso en disco. Es el precio de poder mostrar la
  fuente de cada dato, y el informe propone reducirlo.
- Sin Wallet API, un exchange con poca actividad en esa hora puede quedar sin marcar, y un vínculo con
  él aparecería como `fact`. Con el plan Developer se suma `identity` y la heurística queda de respaldo.
- Las wallets que fondean a un holder sin tener el token ni haber fondeado al deployer no son wallets
  del caso para el motor (etapa 4) y no forman grupos. Las transferencias ínfimas del token sí forman
  grupos. El informe mide las dos cosas y propone umbrales; cambiarlos es un ADR aparte.
- El límite de tasa y el single-flight son por proceso. Con varios workers hace falta llevarlos a Redis
  (historia 5-06).
