# 0039 · Deploy: el front en Vercel, la API en una VM gratis de Google detrás de un solo origen

Fecha: 2026-12-03 · Estado: aceptada (autoridad técnica, 2026-12-03) · Para la entrega de la hackatón Long Tail.

Revisión del mismo día, antes de desplegar nada: la primera versión ponía la API en Railway (US$5–20 por mes). La
autoridad técnica pidió un servicio gratis y eligió la VM e2-micro de Google.

> Hosting superseded for the hackathon by [ADR 0041](0041-hackathon-static-release.md).
> The VM scripts remain an optional future deployment, not the current release path.

## Contexto

La hackatón pide un link en vivo que un juez pueda abrir. Hoy no hay ninguno fijo: el túnel cambia de URL.

Se eligió Vercel para el front. La API no entra en Vercel tal cual:

- es un servidor que corre siempre, con workers de BullMQ, SSE, Postgres y Redis;
- el job del estudio (ADR 0038) corre cada hora.

La base crece con el estudio. Cada lanzamiento de pump.fun contado ocupa unos 545 bytes con sus índices (medido en
la prueba de `study_trial`: 9.720 filas en 5,2 MB). Son unos 37 mil por día, así que del 1/11 al 22/12 la base llega
a 1,1 GB solo en `study_launches`, más las respuestas crudas que se guardan 30 días.

## Decisión

### Dónde corre cada cosa

- **Front en Vercel.** Raíz del proyecto en `web/`, build de Vite con `VITE_API_URL=/api`. El `web/dist`
  versionado sigue siendo el build mock, así que el chequeo de CI no cambia: Vercel arma su propio build.
- **API en una VM e2-micro de Google Cloud**, dentro del free tier permanente: 1 GB de RAM, 30 GB de disco estándar
  y 1 GB de salida por mes, en `us-central1`, `us-east1` o `us-west1`. Corre `api/deploy/vm/compose.yaml`:
  - la imagen de `api/Dockerfile`, en un solo proceso: HTTP, workers, dispatcher y el job del estudio
    (`RUN_WORKERS=true`);
  - Postgres 16 y Redis 7 en la misma máquina, con volúmenes. Redis con `noeviction`, como pide BullMQ, y archivo
    append-only;
  - Caddy adelante, el único que escucha afuera (80 y 443), con un certificado de Let's Encrypt.
  - El watcher queda afuera.
- **Nombre de la VM: DuckDNS** (`<nombre>.duckdns.org`), gratis. La VM actualiza el registro cada 5 minutos, así que
  un cambio de IP no rompe nada. Se eligió DuckDNS porque está en la Public Suffix List. `sslip.io`, `nip.io` y los
  nombres de Google no están, así que comparten el tope semanal de certificados de Let's Encrypt con cualquiera que
  los use. Si después hay un dominio propio, se cambia `API_HOST` y listo.

### Un solo origen

Vercel reenvía `/api/*` a la VM (`web/vercel.json`, con `routes`). Para el navegador, la web y la API son el mismo
sitio, así que:

- la cookie de sesión sigue siendo `SameSite=Lax` (ADR 0011) y no hace falta CORS con credenciales entre sitios;
- `CORS_ORIGINS`, `AUTH_DOMAIN` y `AUTH_URI` apuntan al dominio de Vercel.

Las demás rutas que no son archivos van al `index.html` de la SPA.

### Solo se entra por Vercel

Si cualquiera pudiera pegarle directo a la VM, podría falsificar `X-Forwarded-For` y saltear el tope por conexión
(`FREE_PER_IP`, ADR 0035). Por eso:

- La ruta de `/api` en `vercel.json` lleva un transform `request.headers` que **pisa** el header `x-origin-secret`
  con el valor de la variable `ORIGIN_SECRET` del proyecto de Vercel. Es el patrón que documenta Vercel
  ("Restricting your origin to Vercel traffic"). Como `set` reemplaza el valor, un visitante no puede mandar el suyo.
- **Caddy** deja pasar solo los pedidos con ese header y a los demás les responde 421. Por eso el secreto va en hex:
  así el match de Caddy es literal.
- **La API** lo compara de nuevo en tiempo constante (`api/src/http/app.ts`) y responde 421 sin cuerpo si no
  coincide.
- `/health` y `/ready` quedan libres en los dos, para un monitor de uptime.
- El secreto vive solo en las variables de Vercel y en `api.env` de la VM (modo 600). El repo es público: nunca va en
  `vercel.json`.
- Sin `ORIGIN_SECRET`, por ejemplo en local, la API no exige nada.

### Nada se cachea salvo lo que lo dice

Vercel cachea las respuestas de rewrites externos según los headers que manda el origen (`Cache-Control`,
`CDN-Cache-Control`). Viene activado en proyectos nuevos. Si una respuesta sin header se cacheara, un visitante
podría recibir la de otro, con su `x-csrf-token` incluido. Por eso:

- toda respuesta de la API sin `Cache-Control` propio sale con `no-store` (hook `onSend`), y las de Caddy también;
- las dos lecturas públicas del estudio (C34) dicen `public, max-age=60` y `CDN-Cache-Control: public,
  max-age=600`. No abren sesión ni mandan token.

### IP real

- Vercel pisa `X-Forwarded-For` con el IP del visitante: no reenvía lo que mande el cliente.
- Caddy confía en el header que recibe y le agrega el IP de Vercel. Puede confiar porque, sin el secreto, el pedido
  no pasa de Caddy.
- La API recibe `visitante, vercel` desde Caddy, así que `TRUST_PROXY_HOPS=2`.

Para confirmarlo el día del deploy, `https://<sitio>/api/_edge` muestra lo que llegó a Caddy. Solo responde a pedidos
que vienen por Vercel, y el visitante ve únicamente su propio IP y el de Vercel. La API no loguea IPs.

Probado en local con el stack completo: un upstream de eco recibió `203.0.113.9, <proxy>` para un pedido con
`X-Forwarded-For: 203.0.113.9`.

### Qué se prueba en producción

- Sesión: la cookie se setea a través del rewrite y un `POST` con CSRF pasa.
- IP: `/api/_edge` muestra un solo IP, el tuyo, antes de Vercel. Un pedido directo a la VM, con o sin XFF falso,
  recibe 421.
- SSE: el estado del armado llega a través del rewrite. Si Vercel lo corta, el front ya tiene polling de respaldo.
- Caché: una respuesta con sesión no trae `x-vercel-cache: HIT`; `/launch-survival` sí, después del primer pedido.

## Descartado

Opciones gratis, revisadas el 2026-12-03:

- **Railway.** Era la primera elección: Postgres y Redis administrados en un lugar. Cuesta US$5–20 por mes, y su plan
  gratis da US$1 de uso por mes, que no alcanza para un proceso siempre prendido.
- **Render (plan gratis).**
  - El servicio se duerme a los 15 minutos sin tráfico y frena el job del estudio, salvo con un ping externo.
  - Tiene 0,1 CPU.
  - El Postgres gratis da 1 GB y vence a los 30 días. La base no entra.
  - El Key Value vive solo en memoria y se puede borrar en cualquier reinicio, con las colas adentro.
- **Koyeb.** La instancia gratis escala a cero tras una hora sin tráfico y no se puede desactivar. Su Postgres gratis
  da pocas horas de cómputo por mes.
- **Northflank (sandbox).** Su documentación dice que no es para producción, y trae un solo addon.
- **Oracle Always Free (ARM).** Tiene más RAM, pero en 2026 hay reportes de instancias A1 deshabilitadas por límites
  nuevos, y de falta de capacidad para crearlas.
- **Fly.io.** Ya no tiene plan gratis para cuentas nuevas.
- **Postgres administrados gratis aparte (Neon, Supabase, Aiven).** Dan 0,5 a 1 GB. Upstash Redis cuenta comandos,
  y los workers de BullMQ en espera lo agotan.
- **API en Vercel Functions.** No hay procesos permanentes para BullMQ ni para el job del estudio, y el SSE depende
  del tiempo máximo de la función.
- **Desactivar la caché de rewrites en Vercel** (`x-vercel-enable-rewrite-caching: 0`). Se perdería la caché
  pública del estudio, que es la página que más se va a compartir. El `no-store` por defecto protege igual.

## Consecuencias

- **Costo:** US$0 dentro del free tier de Google (la cuenta pide tarjeta). Si la salida pasa de 1 GB por mes, se
  cobra unos US$0,12 por GB. Vercel, en el plan gratis.
- **La máquina es nuestra:**
  - las actualizaciones de seguridad son automáticas (`unattended-upgrades`);
  - se hace un dump de la base cada noche y se guardan 3, en la misma VM;
  - no hay redundancia: si la VM cae, la API cae.
- **1 GB de RAM:** 2 GB de swap, heap de V8 en 384 MB y Postgres chico. En local, con el stack de la VM, la API usa
  160 MB y el resto 70 MB.
- **La imagen se arma en tu máquina** (`linux/amd64`) y viaja por SSH: la e2-micro no la puede compilar.
- `ORIGIN_SECRET` (≥32 caracteres) se agrega al registro de secretos que nunca se loguean (`runtime.ts`).
- Las etiquetas OG con URL absoluta, que antes ponía el `sub_filter` de nginx, las inyecta el build cuando está
  `VITE_SITE_URL`.

## Pasos del deploy

Lo que hace la autoridad técnica (cuentas y secretos) va marcado; el resto queda en el repo. Los comandos exactos
están en `api/deploy/vm/README.md`.

1. **DuckDNS (autoridad técnica).** Entrar con una cuenta, crear un nombre y copiar el token.
2. **Google Cloud (autoridad técnica).** Crear la VM:
   - e2-micro en `us-central1`, Debian 12;
   - disco de arranque **estándar** de 30 GB (el "balanceado" que viene por defecto no es gratis);
   - con "Permitir tráfico HTTP/HTTPS" y tu clave SSH.
3. **Preparar la VM:** `bootstrap.sh`, una sola vez.
4. **`api/deploy/vm/.env`.** Se llena desde `.env.example` con las claves, el nombre de DuckDNS y un `ORIGIN_SECRET`
   nuevo. Después, `deploy.sh`.
5. **`web/vercel.json`.** Cambiar `API-HOST.invalid` por el nombre de DuckDNS. Hasta entonces el host no resuelve a
   propósito: un nombre adivinado podría ser de otro y recibiría el secreto y las cookies.
6. **Vercel (autoridad técnica).** Proyecto desde el repo con raíz `web`. Variables: `VITE_API_URL=/api`,
   `VITE_SITE_URL=https://<dominio>` y `ORIGIN_SECRET` (el mismo valor que en la VM).
7. **Pruebas.** Las de "Qué se prueba en producción".
