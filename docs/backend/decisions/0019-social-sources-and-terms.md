# 0019 · Historial social en vivo: metadata, Wayback Machine y X apagado

Fecha: 2026-11-13 · Estado: propuesta · Precisa el ADR 0010 con lo que permiten los términos de cada
fuente y con lo que se vio en vivo.

## Contexto

El módulo 06 muestra la cuenta del token, sus renombres y los posts que mencionan el mint. El riesgo es
presentar como verdad una búsqueda incompleta: un post que ya no se ve no está necesariamente borrado,
y un archivo que no respondió no significa que no haya nada.

El ADR 0010 proponía la API paga de X como fuente principal. Los términos lo impiden por ahora:

- **X Developer Agreement**, versión del 2026-04-27, cláusula XIV.B (en la versión que relevó
  `research/sources.md` era la VII.B): sin aprobación escrita de X no se puede usar X Content para
  "investigating or tracking X users or X Content". Un historial de cuenta es eso. La Developer Policy
  pide además que lo guardado refleje el estado actual en X y borrar la copia cuando el post se borra
  (Agreement IV.B; batch compliance).
- **Internet Archive Terms of Use** (texto de 2014 leído en una captura de 2024; la página viva no
  renderiza): acceso "for scholarship and research purposes only" y "not to collect or store personal
  data about anyone". El contenido capturado sigue siendo de X y de sus autores.
- **archive.today**: no tiene API documentada y sus términos no cargaron (ni la página ni el FAQ).

Lo que se vio en vivo (BURNIE, 9XUC, los 20 tokens de `research/phase3-report.md`):

- `ipfs.io` y `dweb.link` responden 429 a clientes automáticos. El gateway de pump.fun en Pinata
  (`pump.mypinata.cloud`) sirve lo que pinneó su cuenta y responde 403 al resto (4 de 20 tokens en la
  primera corrida). El gateway público de Pinata (`gateway.pinata.cloud`) sirve cualquier CID, en 3,5 a
  7 s. El contenido se direcciona por hash, así que el gateway no cambia lo que se lee.
- El CDX de Wayback es lento e inestable en consultas por prefijo (`status/`): 16 a 40 s, y 503 con
  `collapse`. Las consultas por URL exacta responden en 1 a 3 s.
- Las capturas modernas de x.com traen `og:title` ("Name (@handle) on X") y `og:description` (bio).
  Algunas traen el id numérico de la cuenta (`profile_banners/<id>/`, `data-user-id`). Las capturas de
  posts de x.com casi nunca traen el texto del post.
- Muchos tokens linkean en `twitter` un post (a veces viral y de otra cuenta) o una comunidad, no una
  cuenta.

## Decisión

**La cuenta se vincula solo con evidencia.** El link de X en la metadata del token, tal como la
publicó el creador, vincula una cuenta si es un perfil (`x.com/<handle>`). Si es un post, es un post
linkeado y no vincula ninguna cuenta; si es otra cosa (una comunidad, un sitio), no vincula nada. Con X
encendido, un post fijado que nombra el mint es un segundo vínculo (`pinned_post`).

**La metadata, por dos gateways.** Una URI de IPFS se lee primero en el gateway de pump.fun
(`IPFS_GATEWAY`) y, si lo rechaza o falla, en el público de Pinata (`IPFS_FALLBACK_GATEWAY`). El gateway
público es para uso moderado: en producción conviene un gateway propio que sirva cualquier CID. Si
ninguno responde, el módulo dice que la metadata no se leyó (nunca "no linkea ninguna cuenta") y queda
`partial`.

**Cuenta por id estable.** El id numérico sale de X cuando está encendido, o de una captura que lo
traiga. Si dos capturas del mismo username muestran ids distintos, el motor lo dice como hecho: más de
una cuenta usó ese username. Sin id, el módulo lo dice ("followed by username": un renombre no se
sigue).

**Wayback Machine, guardando lo mínimo.** Se listan las capturas del perfil (x.com y twitter.com) y
las de sus posts desde una semana antes del create. Se leen pocas: 4 del perfil, repartidas en el
tiempo, y 4 posts, los más cercanos al create. De cada captura se guarda solo lo que el módulo muestra
(`keep` de la capa de proveedores): fecha, URL de la captura, username, nombre, bio, id y el texto del
post. Cada captura se cita con su URL de replay. No se piden capturas nuevas (SPN2 necesita claves).
Todo pedido de social termina en el límite del módulo (30 s), incluso uno en vuelo: en la primera
corrida, dos listados colgados llevaron social a 61 s. Un listado que falla nunca se informa como
archivo vacío.
Queda escrita la duda sobre los términos: un producto comercial no es "scholarship and research". Hay
que revisarlo con el Internet Archive antes de abrirlo al público.

**Nunca "deleted" sin evento de borrado.** Un post visto en una captura queda `captured`: "seen in an
archive capture of 03-13; where it stands now is not read". Si una captura posterior de la misma URL
da 404 o la página de "doesn't exist" de X, queda `missing_later` con las dos fechas: "a capture of
03-13 shows it; a capture of the same URL on 03-20 no longer does". Ninguna respuesta dice deleted sin
un evento de borrado (test `presenters/social-deleted.test.ts`).

**X apagado hasta tener la aprobación escrita.** El cliente existe y pasa por la capa de proveedores
(medidor con el precio de cada pedido en dólares, caché, timeout, el token como secreto que se
redacta), pero solo lee con dos variables: `X_BEARER_TOKEN` y `X_API_APPROVED=true`. Encendido, lee
la cuenta de hoy bajo el username linkeado (id, nombre, bio y post fijado, en un pedido: 0,010 USD por
usuario más 0,005 por el post) y cuántos posts nombran el mint desde una semana antes del create
(conteo full archive: 0,010 USD). El texto de los posts no se lee en X: el texto que muestra el módulo
sale de una captura, que es su evidencia. Antes de encenderlo hace falta, además de la aprobación, el
borrado de copias que pide la Developer Policy (batch compliance), que no está hecho.

**archive.today no se integra.** No tiene API y sus términos no se pudieron leer.

**Cobertura en cada respuesta.** Cada fuente dice qué hizo: `answered` (con la ventana que cubrió y
cuántas capturas), `nothing`, `failed` o `not_queried` y por qué. El payload la trae en `coverage`
(C19) y en una fila "Sources read"; lo no consultado o vacío es un gap del módulo, y una lectura
fallida lo deja `partial`.

## Consecuencias

- Sin X, la cuenta se sigue por username salvo que una captura traiga el id. Las menciones del mint y
  el post fijado no se leen, y el módulo lo dice en cada caso.
- El historial depende de que alguien haya archivado el perfil. Las capturas propias (SPN2, o
  snapshots periódicos de las cuentas vigiladas) necesitan claves de archive.org; un snapshot propio
  de x.com sin la API sería scraping, que los términos de X prohíben.
- Costo y tiempo por caso: `research/phase3-report.md`.

## Enmienda de hardening (2026-11-13)

- Las referencias a este ADR y al 0020 desde el código apuntaban a archivos que no existían en la rama
  que leyó el auditor (`api/phase-3`, d445d97): estos ADR llegaron con la fase 3. En `api/hardening`
  existen y cada cita resuelve.
- **X necesita la aprobación registrada.** `X_API_APPROVED=true` sin `X_API_APPROVAL_REF` (dónde está
  archivada la aprobación escrita de X) no arranca. El booleano solo no alcanzaba: cualquiera podía
  ponerlo.
- **El archivo (Wayback Machine) queda apagado por defecto en live** (`SOCIAL_ARCHIVE_ENABLED=false`)
  hasta tener permiso escrito para este uso: sus términos hablan de "scholarship and research purposes
  only". Apagado, el módulo social dice en su cobertura que no se consultó.
