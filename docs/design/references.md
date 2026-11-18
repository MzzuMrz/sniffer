# Referencias de diseño aprobadas

Aprobadas el 17/11/2026 para el rediseño de UI (rama `feat/ui-soul`). Ningún paso del rediseño toma algo de una referencia que no esté listado acá.

## La esencia

Threadline es un expediente. Cada afirmación es un hilo que se puede tirar hasta la transacción que la prueba. La UI se lee en un único orden: **pregunta → respuesta → prueba**.

El tono es silencioso, preciso y forense: monocromo sobre negro, con los corchetes del logo enmarcando lo que es evidencia. En síntesis, un **mapa de hipertexto forense dibujado en un monitor de fósforo**:

- los vínculos se nombran;
- las piezas se numeran como un catálogo;
- el gato es el habitante de la terminal, no un adorno.

## Qué tomamos de cada una

### dir.emptiness.io
- **Cabeceras invertidas**: cada región abre con una barra sólida y un título espaciado.
- **Estado en glifos** `▮▮▯▯▯`, en lugar de spinners, barras y píldoras.
- **Grid fijo al viewport**: zonas fijas, y solo el contenido scrollea.
- **Un solo color de acento** con un único significado.

### bokuwatetsuo.net
- **Columna de lectura** (~62ch) para los módulos que se leen.
- **Log fechado con sangría colgante**: la fecha va en una columna fija.
- **Línea meta bajo el título**: chica, en mayúsculas, con borde punteado.
- **↗ en links externos**.

### kry.pt
- **Árbol con prefijos tipados** (`├[DIR]`, `└[LNK]`) para la navegación.
- **MOTD única**: una sola línea de estado.
- **Crosshair** en el mapa de holders y en la evidencia.
- **Entrada lenta** (fade de 1–2 s).

### caitsith.neocities.org
- **Changelog fechado**.
- **Textura CRT sutil**.
- No se toma nada más (ni marquees, ni sonidos, ni embeds).

### Design board (`board.pdf`)
- **Mapa de hipertexto** (p. 1, Storyspace/Nelson): nodos-ventana con barra de título, y cada vínculo lleva escrita su razón.
- **Fichero Detroit Underground** (p. 2):
  - índice `01.` con etiquetas invertidas (caja clara, texto oscuro);
  - líneas guía que conectan piezas;
  - marcas de corte en las esquinas;
  - minimedidores.
- **Resplandor de fósforo** (p. 1, "Global System"): un glow vectorial muy leve.
- **Gate como login de MUD** (p. 3, 3Kingdoms):
  - arte ASCII;
  - cabeceras `-=( X )=-`;
  - líneas de sistema;
  - un solo prompt.
- **Gato ASCII/pixel** (p. 5 y 6): reemplaza al SVG detective.
- **Arte ASCII como única imagen** (p. 4).
- **Acentos de código** (p. 6): cian, rojo, ámbar.

## Tensión abierta (paso 2)

"Un solo color de acento" y "acentos de código" se concilian con una regla: **cada color significa una sola cosa, y nunca hay color sin significado**. La asignación concreta se decide en el paso 2.
