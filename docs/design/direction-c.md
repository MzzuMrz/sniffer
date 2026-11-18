# Dirección C · el MUD

Elegida por el usuario el 18/11/2026, después de ver tres direcciones (`web/mockups/direction-{a-emptiness,b-global-system,c-mud}.html`). El primer intento de los pasos 1–3 tomó las referencias como «movimientos» tímidos sobre la terminal negra de antes, y el usuario lo marcó con razón: no se sentía como sus referencias.

La base es la **C original** (`direction-c-mud.html`), con tres correcciones que pidió el usuario:

1. **Que se entienda dónde está cada cosa.** Cada zona tiene su cabecera.
2. **Que nada ocupe de más.** El emblema es chico, el banner va sin filas vacías y el pie es una regla más un prompt.
3. **Sin minimapa**, porque se veía como un bug.
4. **El efecto retro, apenas.** Scanlines al 12% y viñeta, sin parpadeo, sin barrido ni franjas RGB.

La variante «serena» (`direction-c-calm.html`) se descartó por demasiado limpia.

## Las zonas, en orden de lectura

| Zona | Qué es | Referencia |
|---|---|---|
| Línea de entrada | `<Entering the case. Pull any [E-xx] …, or press / …>` | 3Kingdoms (board p. 3) |
| Costado | Emblema `#` chico y wordmark; `-=( INDEX )=-` con el árbol `├[ANS] 01. summary ■` | kry.pt (árbol tipado), 3Kingdoms |
| Columna | Identidad (`$GRAIN` sobre la banda teal, mint, comandos `[/] [w] [x] [t]`, meta teal con regla punteada). Debajo, el módulo: `-=( 01. RESEARCH SUMMARY )=-` fijo arriba, el **banner ASCII** del nodo, fuentes, la pregunta y la respuesta | bokuwatetsuo (columna con border-left, h1 con degradé teal, meta en mayúsculas teal) |
| Sala | `-=( EVIDENCE )=-`. Si no hay ningún hilo tirado, está el **gato pixel** con su prompt `threadline:0142$ cat cat.ans` y una línea. Al tirar un `[E-xx]`, la evidencia toma su lugar en una caja cian | board p. 5 y p. 6 |
| Pie | `----<read-only>-<public data>-<no advice>---` y **un solo prompt** `threadline:0142$ █`, con la MOTD a la derecha | 3Kingdoms |

## Tipografía

- **VT323**: terminal, cabeceras, índice, prompt, meta y ticker.
- **Inconsolata**: lectura.
- **JetBrains Mono**: arte ASCII (banners, emblema).
- **`TL Glyphs`**: el subset propio, para los glifos (paso 2).

## Color, un significado cada uno

| Color | Significa |
|---|---|
| Teal `#10a3a3` | Un hilo para tirar: ids de evidencia, links y teclas de los comandos |
| Cian `#00ffff` | El hilo que tiraste: el id iluminado y la caja de la evidencia |
| Rojo `#ff5b5b` | `[!]` algo se ve mal |
| Ámbar `#f5c542` | `[~]` necesita contexto, o una lectura parcial |
| Lila | Solo la voz del gato |

Los niveles de evidencia **no llevan color**: son la línea del hilo (`━━━ fact`, `━ ━ indication`, `┅┅┅ hypothesis`, `· · weak`), también en el mapa de holders. Los hallazgos del summary cuelgan de un borde con el estilo de su nivel.

## Banners

`web/src/lib/banners.js` se generó con pyfiglet: el número en `small` y el nombre en `ANSI Shadow`, dos fuentes figlet de dominio público. Para regenerarlo, usar `pyfiglet.figlet_format(nombre, font="ansi_shadow")` y el mismo armado (el número a la izquierda, centrado en vertical). Ocupan como máximo 79 columnas y se escalan al ancho de la columna con `cqw`.
