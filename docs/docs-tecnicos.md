> Copia exportada el 11/11/2026 del Claude Doc vivo: https://claude.ai/artifact/HwcTjgJBdayuX5N3kDMfYy. Los 1 diagrama(s) no se exportan; verlos en el doc.

# Threadline · Docs técnicos

Oct 20, 2026 · @Thiago

## Mapa del proyecto

Todo vive en un repo, `~/Projects/threadline-promo`, con dos mundos: la web (HTML, CSS y JS sin build) y las piezas de video (Python + ffmpeg). Comparten la marca, el caso ficticio GRAIN y la música.

| Carpeta | Qué es | Para quién |
| --- | --- | --- |
| `web/` | Landing + mockup clickeable del producto, corriendo sobre una API simulada | Frontend y backend |
| `web/dist/` | La misma web lista para deployar (Vercel, Netlify, GitHub Pages) | Deploy |
| `src/` | Motor de video ASCII y el promo de 30 s | Video |
| `films/melania/` | Caso real $MELANIA, 32 s para Twitter | Video |
| `films/sting/` | Intro/outro del logo, 6 s | Video |
| `films/modules/` | "9 modules", explainer de 56 s a 128 BPM, y el loop de música del tour web | Video y web |
| `assets/` | Tipografía JetBrains Mono (OFL) y logo de referencia | Todos |
| `out/` | Todo lo exportado: MP4, logos, música, frames de control | Entregables |
| `build/` | Intermedios de cada render (video mudo, mezclas sin normalizar) | Nadie, se regenera |

Documentos relacionados: el PRD del producto vive en otro doc (Threadline · PRD) y define el contrato que esta web ya consume.

## Correrlo en local

La web no tiene build: alcanza con un server estático. Los videos piden Python 3.11+ con `numpy`, `pillow`, `scipy` y `fonttools`, y `ffmpeg` en el PATH.

**Web.** Servir la carpeta y abrir http://127.0.0.1:5180/ (abrir el `index.html` con doble click no alcanza: el tour carga el MP3 con `fetch`).

```bash
cd web/dist
python -m http.server 5180 --bind 127.0.0.1
```

Para editar se tocan los archivos de `web/` (raíz), no los de `dist/`; después se regenera `dist/` (ver el README de `web/`).

**Videos.** Cada film se arma con un solo comando desde su carpeta.

| Pieza | Comando | Sale en | Tarda |
| --- | --- | --- | --- |
| Promo 30 s | `cd src && python build.py` | `out/threadline_promo_30s_1080p.mp4` | \~25 s |
| $MELANIA 32 s | `cd films/melania && python build.py` | `out/melania/` | sin medir |
| Sting 6 s | `cd films/sting && python build.py` | `out/sting/` | sin medir |
| 9 modules 56 s | `cd films/modules && python build.py` | `out/modules/threadline_9modules_56s_1080p.mp4` | unos minutos |
| Versión Odyssey de los tres primeros | `python odyssey_build.py` en `src/`, `films/melania/` o `films/sting/` | mismo lugar, con `_odyssey` | \~13 s, reusa el video |
| Loop del tour web | `cd films/modules && python loop.py` | `web/audio/tour_loop.mp3` | segundos |

Para revisar cuadros sueltos sin renderizar todo: `python render.py stills 7.4 13.0` o `python render.py sheet` en la carpeta del film; los PNG caen en `out/<film>/frames_check/`.

En esta máquina el Python con las dependencias es `C:\Python314\python.exe`; el `python` de Git Bash no tiene numpy.

## Arquitectura de la web

Siete scripts clásicos, sin framework ni build, que comparten globales y se cargan en orden. Ninguna vista lee datos por su cuenta: todo pasa por `api`.

&#91;embedded content: web · 7 scripts sin build, un solo punto de datos\]

`brand.js` dibuja el logo ASCII del hero y el wordmark, y no depende de los datos. Ningún archivo pasa las 310 líneas; el README de `web/` tiene la tabla de qué hace cada uno.

## Referencia de la API simulada

`web/js/mock-api.js` expone un objeto global `api`; cada método es asíncrono, simula latencia y devuelve el sobre del PRD. Es el contrato que el backend real tiene que cumplir.

```json
{ "ok": true,  "data": { }, "error": null, "meta": { "read_at": "2026-10-19T14:22:00Z", "sources": ["indexer"], "route": "GET /cases/0142/modules/holders" } }
{ "ok": false, "data": null, "error": { "code": "invalid_mint", "message": "..." }, "meta": { "route": "POST /cases" } }
```

| Método | Ruta | Recibe | Devuelve en `data` | Errores |
| --- | --- | --- | --- | --- |
| `createCase(mint)` | POST /cases | mint en base58 | case\_id, mint, demo, modules (estado por módulo) | invalid\_mint |
| `getCase(id)` | GET /cases/{id} | id del caso | id, mint, input, opened\_at, modules | not\_found |
| `getModule(id, m)` | GET /cases/{id}/modules/{m} | id, módulo | module, status y el payload del módulo | not\_found, module\_building |
| `getLink(id, linkId)` | GET /cases/{id}/links/{link\_id} | id, link | un vínculo con reason, caveat y ev | not\_found |
| `getEvidence(id, evId)` | GET /cases/{id}/evidence/{evidence\_id} | id, E-xx o S-xx | kind, at, text, ref, cited\_in | not\_found |
| `listNotes(id)` / `addNote(id, text)` | GET / POST /cases/{id}/notes | texto hasta 1.000 caracteres | lista de notas / la nota creada | empty\_note, note\_too\_long |
| `listSnapshots(id)` / `takeSnapshot(id)` | GET / POST /cases/{id}/snapshots | — | lista / snapshot con id, at, by, values | — |
| `getShare(id)` | GET /cases/{id}/share | — | link, blocks, gaps, sources (nunca notas) | — |
| `listWatches()` / `createWatch({kind, target, rule})` / `deleteWatch(id)` | GET / POST / DELETE /watches | kind = token, wallet o account; rule de `WATCH_RULES` | lista / el watch creado / el id borrado | bad\_kind, empty\_target, bad\_rule, duplicate, not\_found |
| `listAlerts()` / `markAlertsSeen()` | GET /alerts, POST /alerts/seen | — | alertas nuevas primero / unseen: 0 | — |
| `onStatus(fn)` | stream (SSE en el real) | callback | eventos { case\_id, modules } mientras se arma | — |

Estados de un módulo: `queued` → `building` → `ready`, o `partial` cuando una fuente falló (el módulo igual devuelve lo que tiene, más sus gaps). `failed` existe en el contrato pero el mock no lo produce. En el demo, cualquier mint válido arma el caso 0142 y `data.demo` lo avisa.

## Payloads por módulo

Lo que `getModule` devuelve dentro de `data`, además de `module` y `status`; la fuente de verdad son los ejemplos de `web/js/data.js` (`FIXTURE`). El texto nunca trae evidencia embebida: los ids viajan aparte, en arrays `ev`.

| Módulo | Campos | Piezas reutilizables |
| --- | --- | --- |
| overview | name, symbol, chips, intro, token, findings, gaps | `token` = filas kv |
| holders | holders, supply, nodes, links, groups | `nodes` con x, y en un lienzo de 760 x 460; `links` con level, type, reason, caveat, ev |
| security | checks: state, name, result, text, source, ev | state = detected, context, clear, unverified |
| deployer | address, profile, pattern, launches, attribution, connections | `profile` = kv, `connections` = findings |
| funding | groups: label, hops (when, from, to, amount, tags, ev, note) | tags = transfer, swap, liquidity, end |
| social | account\_id, account, handles, timeline, gaps, note, partial | gaps con tag `partial` arman el banner |
| summary | blocks: level, title, items (text, ev, why); gaps; note | — |
| watchlists | sin payload propio: usa `listWatches` y `listAlerts` | — |
| cases | cases, live | más `listNotes`, `listSnapshots`, `getShare` |

Formas compartidas:

- **kv** `{ k, v, note?, ev?, noteEv?, code?, addr? }`: una fila etiqueta y valor.
- **finding** `{ level, text, ev? }` con level = fact, indication, hypothesis o weak.
- **gap** `{ tag, text, ev? }`: algo que falta verificar; siempre se muestra.
- **evidence** `{ kind: "tx" | "social", at, text, ref }`, con id E-xx (transacción) o S-xx (captura social).

## Pasar del mock al backend real

Solo cambia `mock-api.js`: las vistas y el shell no leen datos por otro lado, así que con el mismo sobre y los mismos payloads no hay que tocar nada más.

1. Levantar el backend con las rutas de la tabla de referencia y el mismo sobre `{ok, data, error, meta}`. `meta.read_at` es obligatorio.
2. En `mock-api.js`, cambiar el cuerpo de cada método por un `fetch` a su ruta, sin tocar la firma:

   ```js
   async getModule(id, mod) {
     const r = await fetch(`${BASE}/cases/${id}/modules/${mod}`, { credentials: "include" });
     return r.json();
   }
   ```
3. Cambiar `onStatus` por una suscripción real (SSE o polling cada 2 s) que llame al callback con `{ case_id, modules }`.
4. Sacar `data.js` del `index.html` cuando ningún método lo use. `MODULES`, `LEVELS` y `WATCH_RULES` son configuración de UI: pasan a su propio archivo o los sirve el backend.
5. Probar los estados que el mock casi no ejerce: `failed`, timeouts y errores de red. Un error de red tiene que volver como `{ ok: false, error: { code: "network" } }`, nunca como excepción.
6. Si la web y la API viven en dominios distintos, configurar CORS y decidir la auth antes (es una pregunta abierta del PRD).

## Sistema visual

Una terminal sobre negro puro: una sola familia (JetBrains Mono), gris solo para jerarquía y ningún color de acento. La web y los videos usan las mismas reglas.

| Token | Valor | Uso |
| --- | --- | --- |
| `--bg` | #000000 | fondo |
| `--surface` | #070808 | app y paneles grandes |
| `--fg` | #f4f5f4 | texto principal, lo seleccionado, la evidencia |
| `--gray` | #9a9e9c | texto secundario |
| `--dim` | #5c605e | metadatos, ids de evidencia |
| `--line` | #262928 | bordes |
| `--faint` | #141615 | separadores suaves, hover |

**Los estados se distinguen por forma, no por color.** Así se leen igual en blanco y negro, en un video y para quien no distingue colores:

| Estado | Forma | Clase |
| --- | --- | --- |
| hecho / detectado | relleno sólido blanco | `st fact`, `st detected` |
| indicio / contexto | borde blanco | `st indication`, `st context` |
| hipótesis | borde a rayas | `st hypothesis` |
| no verificado / gap | borde a rayas tenue | `st unverified` |
| vínculo débil | borde punteado | `st weak` |
| chequeado, sin problema | borde gris | `st clear` |

**Brackets.** Las dos escuadras del logo, cortadas en su misma diagonal, enmarcan lo que es evidencia (`.bracketed` en la web, `layers/brackets.py` en los videos). En el tour y en los drops de los videos "patean" con cada kick.

**Marca.** El logo es una grilla ASCII de 42 x 30 medida del logo original (`src/logo.py`); el wordmark "threadline" es una fuente pixel propia (`src/pixelfont.py`), y la web la dibuja como SVG desde los mismos glifos.

## Videos y música

Cada video es código: un cuadro es una función del tiempo y cada sonido sale de los mismos eventos que mueven la imagen, así que audio y video quedan sincronizados por construcción.

Cómo se arma un film, en orden:

1. `timeline.py` fija todo sobre la grilla de BPM: `b(n)` es el tiempo del beat n, y los cortes caen en beats.
2. Cada escena es `layers/<escena>.py` con `ACTIVE` (cuándo existe), `draw(c, t)` (dibuja en el canvas) y `events()` (qué sonidos dispara y cuándo).
3. `scene.py` compone las capas cuadro por cuadro y `render.py` las pasa a ffmpeg en paralelo (1920 x 1080, 30 fps).
4. `audio.py` arma la música y el sound design desde los eventos; `build.py` normaliza a -16 LUFS en dos pasadas y mezcla con el video.

Los films de `films/` reusan el motor de `src/`: `_paths.py` pone la carpeta del film primero en el path, así su `config`, `timeline` y `layers` reemplazan a los del promo y el resto (canvas, glifos, logo) se comparte.

**Música.** Hay dos familias:

- **Sintetizada** (`src/audio.py`): 110 BPM, A menor, todo generado por código, sin samples. Es la versión aprobada del promo.
- **Pack Odyssey SFX Pro** (`src/sampler.py`, `src/odyssey.py`, `src/odyssey_sfx.py`): la misma armonía hecha con samples del pack, que está en `E:\Happy Editing - Odyssey SFX Pro` (o donde diga `ODYSSEY_PACK`). Kick = latido, hats = reloj, bajo = 808 afinado, piano cromático reafinado. `films/modules/score.py` usa el mismo kit a 128 BPM con sidechain.

| Pieza | Música | Duración |
| --- | --- | --- |
| Promo | sintetizada, y versión `_odyssey` | 30 s |
| $MELANIA | sintetizada, y versión `_odyssey` | 32 s |
| Sting | sintetizada, y versión `_odyssey` | 6 s |
| 9 modules | Odyssey, 128 BPM | 56.25 s |
| Tour web | loop Odyssey de 8 compases | 15 s |

## Limitaciones y pendientes

Lo que hoy se sabe que falta o que no está probado:

- [ ] Notas, snapshots y watches viven en memoria: al recargar la página vuelven al estado inicial. En el producto real los guarda el backend.
- [ ] Cualquier mint válido arma el mismo caso ficticio 0142; no hay datos reales todavía.
- [ ] El estado `failed` y los errores de red no se ejercitan en el mock.
- [ ] Falta probar la web en un teléfono real (headless no baja de \~500 px).
- [ ] Falta escuchar el loop del tour en el navegador para confirmar que no corta cada 15 s.
- [ ] Las versiones con el pack Odyssey necesitan revisar la licencia de Happy Editing antes de usarlas con un cliente, y su propio `MUSIC_ATTRIBUTION`.
- [ ] `dist/` se regenera a mano desde `web/`; un script lo automatizaría.
- [ ] Los datos del caso están duplicados entre `web/js/data.js` y `films/modules/data.py`; si cambia uno, hay que cambiar el otro.
