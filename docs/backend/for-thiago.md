# Para Thiago: la API demo

La API ya existe y cumple el contrato de `web/js/mock-api.js` tal cual: mismas rutas, mismo sobre,
mismos códigos de error y mismos mensajes. El caso sigue siendo el 0142 ($GRAIN), pero ya no se copia de
`web/js/data.js`: el motor de evidencia lo arma desde hechos crudos (transferencias, compras, lecturas
de cuentas, posts y capturas) y los presenters lo llevan a la forma del contrato (`engine.md`). El resto
es la estructura real: un job por módulo en una cola, Postgres, un stream de estado y una sesión por
navegador.

El motor no da exactamente `data.js`: hay 14 diferencias, cada una atada a una regla de evidencia o a
un dato que no se puede derivar (por ejemplo, el caveat de fondeo en f-w2 y f-w3, evidencia en el link
b7-c22, "2,306 others" en vez de 2,304). Están listadas en `engine.md`, "Diferencias con data.js". Dos
te pueden interesar para el fixture: la referencia de E-12 termina en `0`, que no es base58, y el
timeline social dice "three fresh wallets" mientras los links dicen que solo E41x es nueva.

`api/clients/http-api.js` reemplaza a `mock-api.js`: define el mismo objeto global `api`, con los mismos
métodos y firmas. Cuando cambies uno por el otro, la UI se ve igual salvo esas 14 diferencias: hay un
test que abre `web/dist` con cada uno en Chromium (el mock, con las diferencias aplicadas a su `data.js`
al servirlo) y compara el HTML de los nueve módulos. No toqué nada de `web/`; conectarlo es decisión tuya.

## Levantar la API

Hace falta Docker, Node 22 y pnpm.

```bash
cd api
pnpm install
pnpm services:up      # Postgres en 127.0.0.1:54329 y Redis en 127.0.0.1:63799 (docker compose)
pnpm dev              # compila y levanta la API en http://127.0.0.1:8787, con los workers adentro
```

La primera vez aplica las migraciones y siembra el caso 0142. Para borrar todo y empezar de cero:
`docker compose down -v` dentro de `api/` y otra vez `pnpm services:up`.

Para ver que responde: `curl http://127.0.0.1:8787/cases/0142`.

## Probar `http-api.js` en tu máquina

### Opción 1: sin tocar nada de `web/`

Con la API levantada, en otra terminal:

```bash
cd api
pnpm web:demo         # sirve web/dist en http://127.0.0.1:5180, con http-api.js en lugar de mock-api.js
```

Abrí http://127.0.0.1:5180. Es tu `web/dist` sin cambios: el servidor contesta `js/mock-api.js` con el
contenido de `api/clients/http-api.js`.

### Opción 2: en tu propio servidor

Donde `index.html` carga `js/mock-api.js`, cargá `http-api.js` en su lugar. `data.js` se queda: las
vistas siguen leyendo `MODULES`, `LEVELS` y `WATCH_RULES` de ahí.

```html
<script src="js/data.js"></script>
<script src="js/http-api.js"></script>   <!-- en lugar de js/mock-api.js -->
```

Si la versión con Vite carga los scripts clásicos con un plugin, es el mismo cambio: el archivo de
`api/clients/` en lugar de `web/js/mock-api.js`.

Dónde busca la API el cliente, en este orden:

1. `window.THREADLINE_API_BASE`, si lo definís antes de cargar el script
   (`<script>window.THREADLINE_API_BASE = "https://api.ejemplo.com"</script>`);
2. si no, el mismo host de la página en el puerto 8787.

**Usá el mismo nombre de host para la página y la API**: las dos en `localhost` o las dos en
`127.0.0.1`. La sesión vive en una cookie, y el navegador no la manda si página y API son sitios
distintos.

## Qué cambia respecto del mock

Lo que ves en pantalla, nada. Por dentro:

- **Sesión.** La primera llamada crea una sesión anónima (cookie `tl_sid`) con una copia de `SEED`.
  Tus notas, snapshots, watches y alertas quedan en Postgres: sobreviven a recargar la página y a
  reiniciar la API. Otro navegador, o una ventana privada, empieza de cero y no ve las tuyas.
- **Armado real.** `createCase` responde enseguida con los nueve módulos en `queued` y encola un job por
  módulo. Cada job pasa su módulo por `building` y después `ready` o `partial`, con las mismas latencias
  que `BUILD_MS` del mock.
- **`onStatus`.** Escucha `GET /cases/{id}/events` (Server-Sent Events). Si el navegador no tiene
  `EventSource` o el stream se corta, pasa a consultar `GET /cases/{id}` cada 2 s. El stream manda todos
  los cambios desde el primero, aunque te conectes tarde, como el mock.
- **Errores de red.** Un fallo de red, o una respuesta que no es el sobre (un 502 de un proxy, por
  ejemplo), vuelve como `{ ok: false, data: null, error: { code: "network", message }, meta: { route } }`,
  nunca como excepción. Es lo que pide `docs/docs-tecnicos.md`.
- **Códigos HTTP.** Cada error viaja con su status: 400 para validaciones, 404 `not_found`, 409
  `module_building` y `duplicate`. El cliente devuelve el sobre igual que el mock, pero en la consola del
  navegador vas a ver "Failed to load resource: … 409" cuando abrís un módulo que todavía se arma. Lo
  escribe el navegador, no la app.
- **Un 500.** Cada respuesta se valida contra el contrato antes de salir. Si algo no valida, la API no
  manda datos rotos: responde 500 con `error.code: "internal"` y lo deja en el log con el campo que
  falló.

## Forzar cada estado

El mock nunca produce `failed`, ni timeouts, ni un `partial` fuera de Social. La API los produce a pedido
con el header `x-demo-fault` de `POST /cases`, que acepta una lista `módulo=falla`:

| Falla | Qué pasa | Qué ves en la UI |
| --- | --- | --- |
| `failed` | la fuente del módulo falla: el módulo pasa a `failed` | la pestaña dice `failed` y el módulo muestra "could not be read on this attempt" |
| `timeout` | la fuente no contesta: el módulo queda `building` hasta que vence el plazo (15 s por defecto) y pasa a `failed` | `building` un rato largo y después lo mismo que `failed` |
| `partial` | el módulo termina `partial` con su payload | el aviso de "Part of this module could not be read" arriba del módulo |

Los demás módulos terminan normalmente en todos los casos.

**Desde el navegador** (con `http-api.js`), agregá `demo-fault` a la URL de la página y armá un caso:

```
http://127.0.0.1:5180/?demo-fault=security=failed,deployer=timeout,holders=partial
```

**Desde la terminal:**

```bash
curl -c /tmp/tl -b /tmp/tl -X POST http://127.0.0.1:8787/cases \
  -H 'content-type: application/json' \
  -H 'x-demo-fault: security=failed, deployer=timeout' \
  -d '{"mint":"So11111111111111111111111111111111111111112"}'
curl -N -b /tmp/tl http://127.0.0.1:8787/cases/0142/events
```

Un módulo en `failed` responde a `getModule` con `module_building` y el mensaje
`Module security is failed.`: es lo que hace el mock con cualquier estado que no sea `ready` ni
`partial`. Para que tenga su propio error hace falta aprobar `module_failed` (C14 de
`contract-changes.md`).

Dos variables de entorno ayudan a probar:

- `MODULE_TIMEOUT_MS=3000 pnpm dev`: el `timeout` vence a los 3 s en vez de 15.
- `DEMO_TIME_SCALE=10 pnpm dev`: todo se arma diez veces más rápido.

## CORS

Si la página y la API viven en orígenes distintos (otro puerto ya cuenta), la API tiene que conocer el
origen de la página. Por defecto acepta:

```
http://localhost:5180, http://127.0.0.1:5180, http://localhost:5173, http://127.0.0.1:5173
```

(5180 es el `python -m http.server` de los docs técnicos; 5173, el de Vite). Para otro origen:

```bash
CORS_ORIGINS=https://threadline.example,http://localhost:4000 pnpm dev
```

Lo que responde la API:

| Header | Valor |
| --- | --- |
| `Access-Control-Allow-Origin` | el origen exacto que pidió, si está en la lista (nunca `*`: con cookies no se puede) |
| `Access-Control-Allow-Credentials` | `true` |
| `Access-Control-Allow-Methods` | `GET, POST, DELETE, OPTIONS` |
| `Access-Control-Allow-Headers` | `content-type, x-demo-fault, last-event-id` |

Del lado del navegador, `http-api.js` ya hace `fetch(…, { credentials: "include" })` y
`new EventSource(…, { withCredentials: true })`.

**En producción con dominios distintos** (por ejemplo, la web en Vercel y la API en otro dominio), la
cookie tiene que ser `SameSite=None; Secure`: levantá la API con `COOKIE_SECURE=true` y sobre HTTPS. Lo
más simple es servir la API en un subdominio del sitio (`api.threadline…`): así es el mismo sitio y
alcanza con la configuración por defecto.

## Diferencias que el test acepta

El test de paridad (`api/src/http/parity.test.ts`) llama cada método del mock y su ruta con los mismos
argumentos y exige respuestas iguales, orden de claves incluido. El mock se carga con las 14 diferencias
del motor aplicadas a FIXTURE y EVIDENCE (sin tocar `web/`), así que la comparación de módulos, links,
evidencia y share es completa. Fuera de eso solo acepta estas diferencias, cada una listada en el test:

- `meta.read_at`: el mock pone la hora de la llamada, la API la de la lectura.
- La hora de creación de una nota o un snapshot nuevos.
- El id de un watch nuevo (`w<hora>-<n>` en los dos, con otro reloj y otro contador), también dentro de
  `meta.route` de `deleteWatch`.

Donde el mock se rompe (`getLink`, `getEvidence` y `getShare` con un caso que no existe), la API responde
`not_found` con el mensaje del mock para un caso inexistente. `getShare` es la excepción: el contrato no
le da ningún código de error, así que hoy responde 500 `internal` (propuesta C16 en
`contract-changes.md`).

## Si algo no anda

- **"Cannot reach Postgres" o "Cannot start the API runtime"**: falta `pnpm services:up`, o Docker no está
  corriendo.
- **Las notas desaparecen al recargar**: página y API con distinto nombre de host (`localhost` contra
  `127.0.0.1`), o el origen de la página no está en `CORS_ORIGINS`.
- **Todo queda en `queued`**: la API corre sin workers (`RUN_WORKERS=false`) y falta `pnpm worker` en
  otra terminal.
