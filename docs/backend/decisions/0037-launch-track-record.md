# 0037 · La trayectoria de los lanzamientos, con CoinGecko

Fecha: 2026-12-02 · Estado: aceptada (autoridad técnica, 2026-12-02) · Amplía el ADR 0020 (proveedores) y cierra
el pico de market cap pendiente de la etapa 8.

## Contexto

El módulo 04 responde "¿quién lo creó y qué más lanzó?". De cada lanzamiento anterior se sabe qué hizo el deployer
con su asignación, pero no qué pasó con el token:

- `LaunchFact.peak_market_cap_usd` es siempre `null` en live, y cada caso muestra en "Still to check" el gap "Peak
  market cap of each earlier launch: no source of past prices is read in this phase".
- La nota del overview "peak $X on DATE" está escrita, pero ningún lector la llena.

Reconstruir la vida de un token desde Helius (rama `meme-autopsy`, 2026-11-25) cuesta entre 250 y 880 créditos por
token. Hacerlo para 20 lanzamientos por caso no cabe en el presupuesto del armado.

Se verificó en vivo el 2026-12-02 con la key de la hackatón Long Tail:

- CoinGecko indexa la bonding curve de pump.fun como un pool (`dex = pump-fun`) cuya dirección es la PDA de la
  curva, y el pool canónico de PumpSwap como otro pool (`pumpswap`) con la PDA que ya calcula `pumpAddresses`.
- Para tokens muertos, `ohlcv/day` devuelve una vela por cada día con trades. Por ejemplo, `9XUC…pump` tiene 2
  velas, la última con 1 USD de volumen.
- `pools/multi` devuelve en una llamada solo los pools que existen, de hasta 30 direcciones.

## Decisión

### Qué se lee

**Fuente.** La API Pro de CoinGecko, endpoints onchain: `https://pro-api.coingecko.com/api/v3/onchain`.

- La key va en `api/.env` como `COINGECKO_API_KEY` y viaja en el header `x-cg-pro-api-key`, nunca en la query.
- Está apagada por defecto (`COINGECKO_ENABLED=false`). Encenderla sin key no arranca.
- Apagada, no se le pregunta nada, y cada módulo lo dice como gap `not_queried`.

**Una lectura por armado:**

1. **Helius.** Un `getMultipleAccounts` (1 crédito, hasta 100 cuentas) con el mint de cada lanzamiento anterior y
   su pool canónico. De ahí salen el supply y los decimales de hoy, y si migró.
2. **`pools/multi`.** Pide la curva de cada lanzamiento y su pool, si existe. Da el precio de hoy y qué pools
   conoce CoinGecko.
3. **`ohlcv/day?currency=usd&limit=1000`.** Una llamada por cada pool que existe. La query no lleva "now", así que
   `cases:replay` encuentra la misma respuesta.
4. **El token del caso.** Si es de pump.fun, se leen su curva y su pool. Si no, sus pools salen de
   `tokens/{mint}/pools`: los 3 con más liquidez.

**Pico.**

- Las velas de la curva y del pool se juntan por día.
- El pico es el `high` diario más alto × el supply de hoy leído de la cadena; `at` es ese día.
- Límites, dichos en el ADR y en el texto: el supply es el de hoy (un burn posterior lo mueve) y la fecha es la del
  día, no la hora.

**Último día activo.**

- Es el último día cuyo volumen es al menos el 1 % del día de más volumen (`launchActiveVolumePct`).
- Es la versión diaria del criterio de `meme-autopsy` (24 horas seguidas por debajo del 1 % de la hora de más
  volumen). Se simplificó para que alcance una llamada por pool.
- Un lanzamiento "se apagó" si su último día activo cae antes de `launchFadeDays` (7) días desde la creación.
- Sigue activo si el último día activo es el día de la lectura o el anterior.

**Una fuente por fila.**

- Con CoinGecko encendido, `peak`, `now` y `active` de cada lanzamiento salen de CoinGecko. `now` es el precio del
  pool con más liquidez × el supply de hoy.
- Apagado, todo queda como antes: `now` de DexScreener y `peak` "not read".

### Cómo se presenta

**El motor.** Un finding `finding.launch_outcomes`:

- Módulo `deployer`, nivel `indication`, en el resumen y como línea de señal.
- Con al menos `patternMinLaunches` lanzamientos con datos, dice en cuántos se apagó el trading dentro de 7 días y
  cuál fue el pico más alto.
- Su alternativa: la mayoría de los tokens de un launchpad se apagan en días, los cree quien los cree; esto mide
  cada mercado, no la intención del deployer.
- Cita la creación de cada lanzamiento contado.
- Ningún texto usa "dead" ni "rug" (regla 6).

### Términos

Términos de la API (versión del 5 Sept 2025) y guía de atribución, leídos el 2026-12-02. Cierran la pregunta #47 de
`research/open-questions.md`.

- **Uso comercial.** §4.1.6 permite cobrar por un producto que incorpora la API, y prohíbe revender o redistribuir
  el acceso. Sniffer muestra valores derivados (pico, último día activo), no da acceso.
- **Atribución.** §4.3 pide "Powered by CoinGecko", visible y legible, en tamaño 10 o más. La guía pide además
  "Data provided by CoinGecko", con link a coingecko.com, cerca del dato. El front y el PDF lo dicen bajo cada
  módulo que lo usa.
- **Caché.**
  - §6.1 desaconseja guardar datos y, si se guardan, pide refrescar al menos cada 24 horas (6.1.1).
  - El caché de la lectura dura lo mismo que el de cadena (`CACHE_CHAIN_TTL_MS`, 15 min por defecto).
  - Las respuestas crudas de CoinGecko se borran a las 24 horas de su última lectura (`Retention`). No son
    evidencia citada: la evidencia del finding son transacciones.
- **Fin del acceso.**
  - §6.1.4 y §10.4.3 piden borrar lo guardado.
  - Las respuestas crudas se van solas en 24 horas.
  - Los valores derivados que quedan en los casos guardados llevan su fuente y su fecha.
  - Si el acceso termina sin un plan, se rearman los casos con la fuente apagada.
- **La key de la hackatón.** Es acceso Analyst hasta el 2026-12-31, solo para el proyecto de la hackatón, y no se
  comparte. Tiene 500 pedidos por minuto, así que el turno por proveedor es de 8 por segundo.

## Consecuencias

- **Costo por caso:**
  - Helius: 1 crédito.
  - CoinGecko: 1 o 2 llamadas a `pools/multi` y una de OHLCV por pool que existe, unas 20 a 40.
  - CoinGecko no cuenta contra el presupuesto de créditos de Helius (`credits: 0`). El meter registra cada llamada.
- **Cuando vence la key**, el armado vuelve a lo de hoy, con gaps `not_queried`. El motor y los presenters no
  dependen de CoinGecko.
- **Un caso rearmado** después de las 24 horas no encuentra las respuestas crudas de CoinGecko, y esas lecturas
  salen como gaps.
- **Queda pendiente:**
  - los lanzamientos anteriores siguen siendo solo los de pump.fun (ADR 0036);
  - la cantidad de holders en el tiempo (`holders_chart`) no se lee en esta fase.

### Configuración del despliegue público

El modo live y la activación de CoinGecko son independientes. Docker carga las variables desde
`api/.env` en el stack con nginx; el despliegue histórico en VM usa su propio `api.env`. La clave
debe corresponder a la API Pro y al acceso a los endpoints onchain. El estudio requiere además
Megafilter. El ejemplo de VM deja ambas opciones apagadas hasta configurar ese acceso. Una
cotización válida de un pool puede conservarse si fallan sus velas; el pico y la actividad quedan
abiertos. Un 401/403 indica que la solicitud fue rechazada y requiere revisar la clave y el plan.
