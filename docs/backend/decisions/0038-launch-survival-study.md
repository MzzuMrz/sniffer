# 0038 · El estudio de supervivencia por launchpad

Fecha: 2026-12-03 · Estado: aceptada (autoridad técnica, 2026-12-03) · Amplía el ADR 0037 (trayectoria de los
lanzamientos) y usa los ADR 0020 (proveedores) y 0036 (cualquier token).

## Contexto

El ADR 0037 dice qué pasó con cada lanzamiento anterior de **un** deployer. La pregunta que queda abierta es cuánto
duran los tokens en general, por launchpad, y si los de un lanzador en serie duran menos que los de una wallet nueva.
La alternativa del finding `finding.launch_outcomes` lo afirma sin fuente: "la mayoría de los tokens de un launchpad
se apagan en días".

La primera idea del track Analytics de la hackatón Long Tail es justamente ese estudio, armado con megafilter de
CoinGecko. El spike del 2026-12-03 (`research/notes/launch-survival-spike.md`) mostró que con megafilter solo el
resultado sale sesgado:

- No lista los lanzamientos sin trades: le faltó el 5,3 % de una hora de pump.fun.
- A partir de unos días deja de listar casi todos los pools viejos. Meteora DBC pasó de 107 pools por hora a los 2
  días a 0 a los 14 días.

## Decisión

### Cohortes

- **pump.fun, desde la cadena.**
  - Todas las creaciones se cuentan leyendo la mint authority de pump.fun
    (`TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM`) con `getTransactionsForAddress`, en páginas completas de 100.
    Cuesta 10 créditos por página, unos 4.500 créditos por día.
  - Cada `create` o `create_v2` da mint, creador (el `user` que firma), firma y hora.
  - El denominador es un hecho de la cadena.
  - Se cuenta desde el 2026-11-01.
- **Otros launchpads, desde megafilter, mientras son jóvenes.**
  - Cada hora se pide megafilter por dex, con ventanas de antigüedad de 1 a 3 horas.
  - Se guarda cada pool creado en la hora que se cuenta. A esa edad, megafilter todavía lista los que se apagaron.
  - Si el job se atrasa, hay margen de hasta 36 horas.
  - Dex ids confirmados: `letsbonk-fun`, `raydium-launchlab`, `meteora-dbc` y `bags-fm`.
  - No hay backfill, porque megafilter ya no lista los pools viejos. Sus cohortes arrancan el día que se prende el
    job.
  - El estudio aclara que su cohorte es la que CoinGecko lista: no incluye los lanzamientos sin ningún trade.
- **Comparación pareja.** Para pump.fun hay dos bases:
  - todos los lanzamientos;
  - los que tuvieron al menos un día con volumen, que es la base que megafilter da para los demás.

  La tabla entre launchpads usa la segunda.

### Muestra

- Se sigue un lanzamiento cuando `fnv1a(mint) mod 1000 < STUDY_SAMPLE_PERMILLE` de su launchpad. Así la muestra es
  uniforme, no depende de cómo le fue al token y se puede reproducir.
- Valores por defecto:
  - pump.fun: 25 ‰, unos 1.000 tokens por día;
  - Meteora DBC: 250 ‰;
  - los demás: 1000 ‰.

### Qué se mide de cada token seguido

Se usa la misma lectura del ADR 0037 (`readMarketHistories`):

- **Lectura:** `pools/multi` y velas **por hora** de los primeros 31 días (`ohlcv/hour`, hasta 1.000 horas por
  llamada: las mismas llamadas que con velas diarias). Los días se cuentan desde la creación: el día N son las
  24 h que empiezan N×24 h después de crearse, no un día del calendario. Con velas diarias, un token creado a las
  23:00 tendría su "día 1" una hora después; así el día 1 es siempre un día entero de operación. El caso sigue
  con velas diarias, porque mira lanzamientos de cualquier edad y las horarias solo cubren 41 días.
- **Pools:**
  - pump.fun: su curva y su pool canónico de PumpSwap;
  - los demás: el pool que dio megafilter y, si graduó, el pool de destino.
- **Supply:** el de hoy, leído de la cadena (`getMultipleAccounts`, 1 crédito por cada 100 mints).

Medidas:

- **Sigue operando al día N (1, 7 y 30).**
  - Es la regla de `launchOutcomes`, extraída a `tradingAfter()` para que el caso y el estudio no se separen nunca.
  - Cuenta un día cuyo volumen es ≥1 % del día de más volumen y que empieza al menos N×24 h después de la creación.
    Con días contados desde la creación, eso es: hubo operación real en el día N o después.
  - Es `null` mientras el token sea más joven que N días al leerlo.
  - Un token que CoinGecko lista sin velas cuenta como "sin un día de trading real".
- **Pico y su día:** el `high` más alto de las velas × el supply de hoy, con el comienzo de su día.
- **Valor ahora:** el precio del pool con más liquidez × el supply.
- **Graduación:**
  - pump.fun: CoinGecko lista su pool canónico de PumpSwap, que solo existe después de migrar;
  - los demás: `launchpad_details.completed` de `tokens/multi`.
- **Forma de los primeros 30 días:** `path`, el `high` de cada día en milésimas del pico. Es un derivado, no la serie en
  dólares. La usan los mini-gráficos del caso y del estudio.

**Relecturas:** a los 1, 7 y 30 días de edad, cada una a las 06:00 UTC del día siguiente a cumplirlos (CoinGecko ya
cerró las velas de ese día). Una cohorte que ya tiene 30 días al leerse se lee una sola vez.

### Corte por deployer (solo pump.fun)

- Cuántos tokens lanzó la misma wallet en los 7 días anteriores, contados en la tabla de lanzamientos, en tramos
  0 / 1–9 / 10+.
- Solo cohortes con 7 días de conteo detrás.
- La metodología dice dos cosas: una wallet nueva no es una persona nueva, y el firmante es quien creó on-chain.

### La foto

- Una vez por día (y a pedido con el CLI) se calcula una foto, que se guarda append-only en `study_snapshots` con un
  trigger que impide UPDATE (regla 5).
- Para cada launchpad trae:
  - lanzados, seguidos, listados y graduados;
  - la curva S(n) para n de 0 a 30: entre los tokens con al menos n días al leerse, la parte que siguió operando;
  - día 1, 7 y 30 con su intervalo Wilson al 95 %;
  - medianas y p90 del pico;
  - el corte por deployer, la tendencia semanal y la cobertura.
- Por debajo de 30 tokens no se da un porcentaje: dice "muy pocos para decir".
- Las cifras llevan fuente (`coingecko` para el mercado, `helius-history` para el conteo) y la ventana de lectura.

### API pública (contrato C34)

- `GET /launch-survival[?at=YYYY-MM-DD]` y `GET /launch-survival/tokens`, sin sesión ni CSRF.
- Usan caché pública corta. El resto de la API pasa a `Cache-Control: no-store` por defecto.
- Cada token del drill-down trae su link al pool en GeckoTerminal y, si existe, el caso de Sniffer.

### Presupuesto

- **Llamadas marcadas.** `provider_calls` suma `job`, y las llamadas del estudio van con `job = "study"`.
- **Topes diarios propios.** El job frena cuando lo del día supera:
  - `STUDY_DAILY_CREDITS` de Helius, que sigue también dentro de `DAILY_CREDIT_CAP`, así los casos no pierden
    lugar;
  - `STUDY_COINGECKO_DAILY_CALLS`.
- **Ritmo.** El estudio pide a CoinGecko en tandas chicas, para dejar lugar a los casos dentro del turno compartido
  de 8 por segundo.
- **Estimado hasta el 31/12** (la key trae 500.000 llamadas):
  - CoinGecko: ~250.000 llamadas;
  - Helius: ~150.000 créditos de backfill más ~4.500 por día.

### Términos de CoinGecko

- Se guardan solo valores derivados por token (pico, último día activo, graduación, forma en milésimas) y
  agregados, cada uno con su fuente y su `read_at`.
- La respuesta cruda se borra a las 24 h (`Retention`, ADR 0037).
- La atribución va junto a cada cifra: "Powered by CoinGecko" con link (≥10 pt) y "On-chain data provided by
  GeckoTerminal".
- Si el acceso termina:
  - el job frena con un gap;
  - el tablero sirve la última foto, con su fecha;
  - si no hay plan, se borran las tablas del estudio, que es lo que piden §6.1.4 y §10.4.3.

### Configuración

- `STUDY_ENABLED` (apagado por defecto) pide `DATA_MODE=live` y CoinGecko encendido.
- Además: `STUDY_SAMPLE_PERMILLE`, `STUDY_DAILY_CREDITS` y `STUDY_COINGECKO_DAILY_CALLS`.
- El CLI es `pnpm study:run --count|--capture|--follow|--snapshot`, con `--from`, `--to` y `--estimate`. Es
  idempotente y se puede retomar.

## Lo que se descartó

- **Megafilter como denominador de pump.fun:** le faltan los lanzamientos sin trades y, con los días, casi todos los
  pools.
- **Seguir todos los tokens:** 30.000 a 48.000 por día de pump.fun no entran en la cuota, y una muestra uniforme
  alcanza para intervalos de ±1 punto.
- **Reconstruir el mercado desde Helius**, como `meme-autopsy` (250 a 880 créditos por token).
- **Kaplan–Meier:** los tokens se leen a edades fijas, así que la curva S(n) con su base explícita dice lo mismo y se
  entiende mejor.
- **Lanzamientos de otros launchpads contados en cadena:** no hay una cuenta que toquen solo las creaciones (sus
  autoridades firman también los swaps). Queda para otra etapa.

## Consecuencias

- El estudio es un proceso del worker: una cola BullMQ `launch-study` que corre cada hora.
- Los casos no dependen de él. El base rate del finding (P2) lee la última foto si existe.
- Antes del 2026-12-31, el estudio tiene día 30 solo para pump.fun (cohortes de noviembre). Los otros launchpads
  tienen día 1 y día 7 desde que se prende el job.
- Si la key vence, todo queda fechado en su última foto.
