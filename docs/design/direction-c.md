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
| Columna | Identidad (`$GRAIN` sobre la banda teal, mint, comandos `[w] [x] [t]`, meta teal con regla punteada). Debajo, el módulo: `-=( 01. RESEARCH SUMMARY )=-` fijo arriba, el **banner ASCII** del nodo, fuentes, la pregunta y la respuesta | bokuwatetsuo (columna con border-left, h1 con degradé teal, meta en mayúsculas teal) |
| Sala | `-=( EVIDENCE )=-`. Si no hay ningún hilo tirado, está el **gato pixel** con su prompt `threadline:0142$ cat cat.ans` y una línea. Al tirar un `[E-xx]`, la evidencia toma su lugar en una caja cian | board p. 5 y p. 6 |
| Pie | `----<read-only>-<public data>-<no advice>---` y **un solo prompt**, real: `threadline:0142$ █ [/] analyze another token`, con la MOTD a la derecha | 3Kingdoms |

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

## Ajustes después de la mirada del usuario y de la revisión final (18/11/2026)

- **Todo el ancho para leer.** La sala de la evidencia existe **solo con un hilo tirado**: ocupa el 34% de la derecha y se va al cerrarla. Sin evidencia, la columna de lectura toma todo el ancho y no queda ninguna columna reservada para el gato ni para un texto de ayuda.
- **El gato es ASCII de línea** (board p. 5), no pixel 8-bit: `threadline:0142$ cat cat.txt`, el gato dibujado con `/ \ ' . ; : _ ( ) *` y una línea corta (`> pull a thread.` / `> reading…` / `> no case here.`). Vive chico, al pie del índice. En el gate aparece a otro tamaño, con su línea.
- **La consola** (board p. 4, la vista de diff donde aparece el retrato ASCII) es la forma de los registros:
  - **La evidencia** es un archivo (`▾ E-05.tx ■■■■ 4 lines`) con sus líneas numeradas y un `+` teal.
  - **Logs y notas:** el «why» de un vínculo, el log del build, las notas y las alertas llevan doble numeración, el `+` y un tinte de diff.
- **El banner ASCII solo en la respuesta** (`01. summary`). Los demás nodos tienen su cabecera `-=( … )=-` de una línea, así la parte de arriba no se sobrecarga. En el summary, mientras el banner está a la vista, él es el título: la cabecera fija no se muestra (opacidad cero, así sigue disponible para el teclado y los lectores de pantalla) y aparece recién cuando el banner sale de pantalla. Se monta sobre el contenido sin ocupar lugar, así nada salta. Antes se leía el mismo nombre dos veces, con dos alineaciones distintas.
- **El gate entero en un solo tubo y una sola columna.** Abajo del prompt ya no hay landing:
  - los hallazgos van numerados;
  - el juego va en filas con `[ ] pick` y comandos en teal;
  - las reglas son líneas `[·]`;
  - el changelog es un log;
  - el pie es la regla del MUD.
- **El emblema `#` del costado** se cambió por la marca pixel del logo y el wordmark, porque a tamaño chico el ASCII se leía como ruido.
- **Lo que pidió El Gordo en la revisión:**
  - `]` sin evidencia abierta abre la primera, y `[` la última;
  - Cmd/Ctrl+Enter guarda una nota;
  - las teclas del prompt van en la fuente de lectura (en VT323 la `l` parecía un `1`);
  - las razones de los vínculos del mapa van al costado de su línea y no encima de ventanas ni porcentajes.
- **El PDF** titula cada bloque con la palabra del nivel, igual que la app.
- **El salto de nodo** que reportó El Gordo (de `#deployer` a `#summary`) no se reproduce: en 6 cargas limpias, con registro de `hashchange`, `pushState` y `replaceState`, no hubo ningún cambio. Igual se aplicó la regla que él propuso: una vez que el lector está ubicado en un caso, ninguna respuesta asincrónica (una segunda lectura del caso, un estado, el fin de un build) lo mueve de nodo. Solo lo mueve su propia acción. Tiene un test de regresión.
- **La caja de la evidencia:** la cita se pliega a una línea gris con el comando `[c] copy citation`, y la tecla `c` copia la cita de la evidencia abierta.
- **Holders:**
  - el vínculo elegido va en cian de punta a punta, con su razón y su flecha, y conserva la forma de su nivel;
  - el «why» se trae solo a la vista;
  - el texto ya no repite la pregunta.
- **Detalles:** la leyenda de security parte entre ítems y nunca adentro de uno, y en el celular el comando de `/` dice «analyze».
- **El prompt del pie es el real** (2026-11-18). El pie mostraba `threadline:0142$ █` con el cursor titilando, pero era decoración: no tomaba foco ni clicks, y el prompt de verdad abría arriba, desde `[/] analyze another token` en la barra. Había dos prompts, y el que parecía una consola no hacía nada. Ahora queda uno solo, en el pie:
  - en reposo, la línea entera es el comando y dice qué hace: `threadline:0142$ █ [/] analyze another token`, con la palabra tenue;
  - un click o `/` lo abre ahí mismo: el contrato se escribe después del `$` y quedan `[enter] investigate` y `[esc]`; la MOTD sale de la vista pero sigue anunciando, y los comandos de la línea vuelven al cerrarlo;
  - su hoja (errores, la wallet, el último caso, los recientes) abre arriba del pie, como las de `l` y `?`;
  - la barra ya no tiene `[/]`;
  - en el celular el pie dice `0142$ █ analyze`, sin el host, y sus comandos van sin la tecla (`log`, `keys`), como la barra.
