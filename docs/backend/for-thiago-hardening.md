# Para Thiago · lo del front que el backend no puede arreglar

Etapa de hardening, 2026-11-13. Son los puntos del informe de auditoría (Anexos A y C) que viven en
`web/`, que es tuyo. Cada línea trae el archivo y la línea que cita el informe. Lo verifiqué contra la
migración a React ya commiteada (`web/react`, 74203e2) cuando se pudo; donde dice "sigue", la línea
todavía está.

**Actualización (2026-11-13, rama `ux/end-to-end`).** Con el pedido de la autoridad técnica, el front en React
quedó conectado a la API real. Resueltos ahí: 1 (React escapa; el clásico ya no se sirve), 2, 3, 4, 5, 6, 7, 8,
10, 11 y 12. Sigue abierto: 9 (`data.js` no se edita; en modo mock las dos hipótesis siguen como están).

1. **XSS en el front clásico**: los valores de la API van a `innerHTML` sin escapar (`web/js/views.js:10,17,132`, renderizado en `web/js/app.js:72`), y `web/dist` en `main` es ese front. React lo resuelve al publicarse.
2. **React ignora el `case_id` de la API**: todas las llamadas usan `CASE_ID = api.DEMO_CASE` (`web/src/hooks/useCaseApp.js:8`), `investigate` descarta `res.data.case_id` (`:143-151`) y `onStatus` ignora `e.case_id` (`:64-67`). Sigue. En live los ids ahora son 12 caracteres al azar: sin esto, ningún caso real se ve.
3. **La evidencia se lee del fixture**: `web/src/views/Holders.jsx:55` muestra `EVIDENCE[id].at` y `.text` de `data.js` (reexportado en `contract.js:4`). En un caso live mostraría transacciones de $GRAIN, y desde E-17 deja la página en blanco. Sigue. `GET /cases/{id}/evidence/{id}` ya da lo mismo desde la API.
4. **Sin error boundary**: una respuesta `{ ok: false }` desmonta la página (`useCaseApp.js:21,25,114,119,192`, `Watchlists.jsx:9`, `Cases.jsx:33,75`). Un snapshot fallido deja el botón en "Saving…" (`Cases.jsx:35-39`). Ahora la API además puede responder `limit_reached`, `not_found` y `csrf_invalid` en escrituras.
5. **Niveles de evidencia aplanados en el mapa de holders**: el grafo solo distingue `weak` (`Holders.jsx:22`, `styles.css:216-217`), la lista rotula "documented" a fact, indicio e hipótesis (`Holders.jsx:87`) y el panel muestra el tipo, no el nivel (`:50`). Sigue. Pesa más ahora: una transferencia del token ya no es `fact` (ADR 0008, enmienda).
6. **Gaps que no se ven**: `Social.jsx` no renderiza `d.gaps`, y el banner de parcial filtra `tag === "partial"` (`web/src/views/common.jsx:32`), así que el gap `open` de social (`data.js:230`) no aparece. Sigue. En live los gaps abiertos de GoPlus, Jupiter y Wayback apagados tampoco se verían.
7. **Estado `failed` sin gap**: `common.jsx:9` promete que el módulo "opens on its own when it is ready", y `failed` no reintenta. Sigue.
8. **Copy fijo del caso 0142**: `web/src/components/CaseApp.jsx:50` ("case 0142 · opened 2026-03-14 · 18 evidence items"), contadores de navegación de `MODULES[].count`, fecha de lectura fija (`useCaseApp.js:43`), botón "$GRAIN" (`:114-121`), `App.jsx:43`, `Cases.jsx:50,73`. Sigue.
9. **Frases prohibidas en `data.js`**: las hipótesis de `web/js/data.js:248-249` ("operated by the same person or team", "belongs to the same operator"). El backend no las emite; el fixture las sigue mostrando en modo mock. Sigue.
10. **La vista compartida promete fechas de lectura** (`Cases.jsx:12,22`), pero `openShare` descarta `meta` (`useCaseApp.js:197-198`).
11. **Índice de git roto**: el informe vio las bajas de `web/js/*` staged con un `web/index.html` que todavía las cargaba (líneas 153-159). Con 74203e2 la migración quedó commiteada y el índice del checkout no tiene cambios staged. Queda que confirmes que `web/react` es lo que querés publicar.
12. **Token CSRF** (nuevo, del lado del backend): si el front deja de usar `api/clients/http-api.js`, cada `POST` y `DELETE` tiene que mandar `x-csrf-token` (`api-changelog.md`, 1.1.0). La cookie es `SameSite=Lax`: el sitio y la API tienen que compartir dominio.
