# 0010 · Historial social: API de X y archivos públicos, sin scraping

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 5 del PRD ("¿Cómo se consigue el
historial social: API de X paga, scraping o solo archivos públicos?").

## Contexto

Relevado en `research/shapes/`:

- API de X: lookup por id (`/2/users/{id}`, US$ 0,010 por usuario), búsqueda reciente (7 días) y
  completa, conteos. Los errores de "no encontrado" pueden llegar con HTTP 200. 429 en dos formatos.
- Activity API de X: eventos `profile.update.*` (bio, nombre, url; el de handle está documentado sin
  ejemplo) y `post.delete`, que trae solo el id del post y del autor, sin texto. US$ 0,005 por evento
  de perfil; los de borrado no se cobran.
- Wayback: CDX (listar capturas por prefijo, lento: 44 s en una consulta y 503 en otra),
  availability (solo la captura más cercana), SPN2 para pedir una captura nueva (con claves).
- archive.today: no hay API relevada. El agregador de Memento está discontinuado.

## Decisión

- La cuenta se sigue por **id numérico**, no por usuario (sobrevive a los renombres).
- API de X paga para: resolver el id desde el link de la metadata, perfil actual, búsqueda de posts
  que mencionan el mint. Activity API para las cuentas vigiladas (perfil y borrados).
- Wayback para el historial: CDX del perfil y de `status/*`, y SPN2 para capturar el perfil y cada post
  que cite el caso al abrirlo (así queda captura propia con fecha).
- archive.today: best effort por URL; si no responde, Gap `source_unavailable` y el módulo `partial`
  (es exactamente lo que muestra el fixture).
- **Sin scraping de X.** Viola sus términos y no da una fuente citable.
- Un post se marca `deleted` solo con un evento `post.delete`. Si su URL no responde, es
  `inaccessible` con un Gap `unconfirmed_deletion` (caso C).

## Consecuencias

- Costo por caso en X: al menos un lookup y una búsqueda; se mide junto con el ADR 0005.
- Sin Activity API activa antes de un borrado, ese borrado no se puede afirmar nunca. Se dice así.
