# Publicar Sniffer con un túnel de Cloudflare

Un comando levanta todo en tu máquina y lo publica en una URL `https://….trycloudflare.com` (túnel rápido:
no hace falta cuenta de Cloudflare). La URL cambia cada vez que se levanta.

## Antes, una sola vez

En `api/.env` (no se sube a git):

```
HELIUS_API_KEY=<la key de Helius>
ADMIN_WALLETS=<la dirección de tu wallet>
```

`ADMIN_WALLETS` acepta varias, separadas por coma. Esas wallets prueban contratos sin límites: sin cupo
gratis, sin chequeo de historial, sin límites por minuto y sin esperar entre rearmados. El tope diario de
créditos (`DAILY_CREDIT_CAP`, 150.000) sigue valiendo también para ellas, como red de seguridad.

## Usarlo

Desde la raíz del repo, con Docker abierto:

| Comando | Qué hace |
| --- | --- |
| `pnpm tunnel` | Arma la imagen, levanta todo e imprime la URL pública |
| `pnpm tunnel:url` | Vuelve a mostrar la URL |
| `pnpm tunnel:logs` | Sigue los logs de la API |
| `pnpm tunnel:stop` | Apaga todo; la base de datos queda guardada para la próxima |

Para entrar como admin: abrís la URL, "Connect wallet", firmás el mensaje (no es una transacción) con una
wallet de `ADMIN_WALLETS`, y pegás contratos.

## Qué hay adentro

`docker-compose.yml`: Postgres y Redis propios (aparte de los de `pnpm dev`), la API en modo live con los
workers en el mismo proceso, nginx con la web y `/api` en el mismo origen, y `cloudflared`.

- Los visitantes tienen las reglas de la semana gratis: un análisis por wallet con historial
  (`FREE_PER_WALLET`; 0 saca ese tope), 100 en total (`FREE_QUOTA_TOTAL`), y como mucho 3 por conexión
  (`FREE_PER_IP`, ADR 0035). Reabrir casos es gratis para
  todos. `FREE_WALLET_FIRST_TX_BEFORE` en `api/.env` pide además que la wallet existiera antes de esa fecha.
- La cookie es `Secure` (el túnel es https) y la IP del visitante se toma a través de los dos proxies
  (`TRUST_PROXY_HOPS=2`), así los límites por IP funcionan.
- Como la URL cambia, el mensaje que firma la wallet nombra el dominio desde el que se abrió la página
  (`AUTH_DOMAIN=auto`), y las escrituras del mismo origen no necesitan estar en `CORS_ORIGINS`.
- **Alertas.** Cuando el túnel ya tiene URL, `pnpm tunnel` levanta el watcher (ADR 0021) con
  `WATCH_PUBLIC_URL=<url>/hooks` y un secreto para el webhook generado en ese arranque (no se escribe en
  ningún archivo). nginx publica solo `/hooks/webhooks/helius`. Si hay direcciones vigiladas, el watcher
  mueve el webhook de Helius a la URL nueva: cuesta 100 créditos por arranque.
- **Vista previa al compartir.** nginx agrega `og:image`, `twitter:image` y `og:url` con la URL del túnel
  (`web/public/og-sniffer.png`, el cuadro de título del film), porque X y Telegram piden direcciones absolutas.

## Cuidado

- La URL es pública: cualquiera que la tenga entra. Apagala con `pnpm tunnel:stop` cuando no la uses.
- La key de Helius de `api/.env` hoy es la del otro proyecto (cuota compartida). Conviene una propia.
- Los 10 casos de `pnpm dev:cases` no están en esta base: es otra.

## Actualizar un stack Docker en ejecución

Desde el checkout que usa el stack, conservá su nombre de proyecto y los volúmenes existentes.
Esta variante sirve `web/dist` desde nginx y configura `/api` en el HTML al servirlo.

Configurá el archivo privado `api/.env` en el host que ejecuta Compose:

```dotenv
DATA_MODE=live
COINGECKO_ENABLED=false
STUDY_ENABLED=false
```

Conservá las variables operativas del archivo, incluido `HELIUS_API_KEY`.

La historia de mercado es opcional (ADR 0045). Con `COINGECKO_ENABLED=false`, `STUDY_ENABLED` también
va en `false`: con el estudio encendido y CoinGecko apagado, la API no arranca. Para usar CoinGecko:

```dotenv
COINGECKO_ENABLED=true
COINGECKO_API_KEY=<clave privada de CoinGecko Analyst o superior>
COINGECKO_URL=https://pro-api.coingecko.com/api/v3/
COINGECKO_RPS=8
```

Ajustá
`COINGECKO_RPS` al límite del plan y al margen que requieran otros consumidores de la clave. La
configuración de 8 RPS corresponde a Analyst (500/min), con los lotes de pools que usa Sniffer.
El estudio requiere acceso a Megafilter y
tiene su propio cupo diario, `STUDY_COINGECKO_DAILY_CALLS`. Las lecturas de casos usan lotes de pools
y un máximo de 20 lanzamientos anteriores. El caché por defecto es de 15 min, limitado por la
retención de respuestas crudas (hasta 24 h). Con el proveedor desactivado, usá
`COINGECKO_ENABLED=false` y dejá la clave vacía u omitila.

Una vez que tengas el checkout actualizado y las credenciales, corré:

```sh
pnpm --dir web build
docker compose --env-file api/.env -f deploy/tunnel/docker-compose.yml config --quiet
docker compose --env-file api/.env -f deploy/tunnel/docker-compose.yml up -d --build --no-deps --force-recreate api web
curl -fsS http://127.0.0.1:8090/api/ready
docker compose --env-file api/.env -f deploy/tunnel/docker-compose.yml ps
```

Si el stack se inició con otro nombre de proyecto, agregá el mismo `-p NOMBRE` a los comandos de
Compose. La API lee el entorno del contenedor, cargado desde `api/.env`. Reiniciá la revisión de un
caso desde la interfaz para generar un build con lecturas nuevas. Los resultados de CoinGecko,
la cobertura de holders y la nueva precisión de tiempos requieren ese build. La exportación
actualizada puede volver a leer y adjuntar las evidencias disponibles de un caso anterior.
