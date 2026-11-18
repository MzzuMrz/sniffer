# 0034 · El producto se llama Sniffer

Fecha: 2026-11-18 · Estado: aceptada (autoridad técnica, 2026-11-18).

## Contexto

La autoridad técnica cambió el nombre del producto de Threadline a Sniffer ("migra todo a sniffer"). Con el
nombre llega un logotipo nuevo: "sniffer" en caracteres de bloque CP437, dibujado a mano al estilo de una
pantalla ANSI de 1997 (`web/src/components/Logotype.jsx`, maqueta en `web/mockups/sniffer-logo.html`).

El nombre viejo aparece de dos maneras en el repo. Una es el nombre que lee una persona: textos de la web, el
mensaje para firmar con la wallet, el resumen, los hallazgos, el reporte PDF y la documentación. La otra es un
identificador que comparten varias piezas del deploy: variables de entorno, la base de datos, la cola, las
métricas, las imágenes y los manifests.

## Decisión

**Cambia todo lo que lee una persona:**

- **Web.** Título y metadatos para compartir, portada, cabecera, prompt (`sniffer:case$`), textos legales,
  reporte PDF (metadatos, encabezado y archivo `sniffer-case-<id>.pdf`) y el logotipo.
- **API.**
  - El texto del mensaje SIWS ("Sign in to Sniffer.").
  - La nota del resumen, demo y live.
  - El hallazgo y la evidencia de la memoria entre casos ("earlier Sniffer case").
  - El link de ejemplo (`sniffer.example`).
  - La regla de texto contra un puntaje propio, que ahora mira `sniffer`.
  - El título del OpenAPI, "Sniffer API". El contrato pasa a 1.7.1: solo cambia el título, sin cambio de
    forma.
- **Contrato del front.** En `web/js/data.js` (la nota del resumen) y `web/js/mock-api.js` (el link de
  ejemplo) solo cambian dos valores de texto. Los nombres de campo, las rutas y la forma quedan iguales, así
  que no hay entrada en `contract-changes.md`. Se editan porque la autoridad técnica lo pidió explícitamente.
- **Nombres de paquete y documentación vigente.** `sniffer`, `@sniffer/api` y `@sniffer/web`. También
  cambian los CLAUDE.md, el PRD, los docs técnicos, tokenomics, señales, engine, inventory, for-thiago y los
  README.
- **Tests.** Siguen la marca: las aserciones de los textos y los dominios de ejemplo (`sniffer.test`,
  `sniffer.app`). En `test/adversarial/recent-names.test.ts`, el nombre que se hace pasar por la voz del
  producto ahora es "Verified by Sniffer". La prueba no se afloja: sigue atacando con el nombre del producto,
  que ahora es otro.

**Se quedan como están los identificadores del deploy.** Cambiarlos no lo ve nadie y puede romper lo que
está corriendo:

- `THREADLINE_API_BASE` (lo inyectan nginx y `serve-web`), `THREADLINE_API_TARGET` y
  `THREADLINE_PATCH_FIXTURE`.
- La base local y su usuario (`threadline`, `threadline_labels`, `threadline_p3final`) y `QUEUE_PREFIX`.
  Renombrarlos deja huérfanos los volúmenes y los trabajos en cola.
- Las métricas `threadline_*` y el prefijo `[threadline]` de los logs. Cambiarlos rompe tableros y búsquedas.
- La imagen `threadline-api`, los manifests de `api/deploy/`, los workflows de GitHub y la URL del
  repositorio.
- Los registros fechados: los ADR anteriores, los informes de `research/`, las entradas viejas de
  `progress.md` y del changelog, y los OpenAPI publicados. Dicen lo que era cierto en su fecha.

## Consecuencias y lo que sigue

- Un usuario que ya firmó sigue con su sesión. Solo cambia el texto del próximo mensaje que firme.
- **Pendiente: las piezas de video y las cards.** Siguen con la marca vieja: `src/`, `films/` y `cards/`, la
  promo, el sting, los films de casos, las social cards, los logos exportados en `out/` y la música. Hay que
  dibujar ahí el logotipo nuevo, ajustar el timing del reveal al nombre más corto y volver a exportar.
- Si algún día se renombra la infraestructura, va en un cambio aparte y planificado: variables con alias,
  migración de la base y de la cola, y métricas duplicadas durante una ventana.
