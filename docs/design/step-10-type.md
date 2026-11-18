# Paso 10 · Un sistema tipográfico

Rama `feat/ui-soul`, sobre los pasos 8 y 9.

El 18/11/2026, después de la versión fundamental, el usuario dijo: «las fuentes quedaron estiradas, aún siguen chicas y poco ordenadas». El criterio quedó en mis manos («quiero que vos tomes los criterios»).

## Lo que se vio

La app se miró a doble densidad, como en una pantalla retina (1512×945 a 2x), y se contaron los estilos de texto de la primera pantalla del caso.

- **Estiradas.**
  - VT323, la letra de terminal, había crecido en la pasada de tamaño (índice a 26 px, cabezas a 28, línea meta a 24).
  - Los títulos en mayúsculas llevaban espaciado entre letras: hasta 2,2 px en «FACTS · 3», 0,7 px en la línea meta. Una letra alta y angosta, separada así, se ve estirada.
- **Chicas.** Inconsolata, la letra de lectura, tiene el ojo bajo: a 19 px se lee como una de 16.
- **Poco ordenadas.**
  - 26 estilos de texto distintos en una pantalla, de tres familias (VT323, Inconsolata, JetBrains Mono).
  - Unos doce tamaños, y mayúsculas con y sin espaciado.
  - Títulos centrados con contenido a la izquierda.
  - Tres márgenes izquierdos en el resumen: la pregunta, las líneas de looks off corridas por su columna de nivel, y los bloques de hechos con su sangría.

## El sistema

- **Dos familias.**
  - VT323 es solo display: el ticker, las cabezas `-=( )=-`, la pregunta del gate y la línea de shell del pie.
  - JetBrains Mono lee todo lo demás. Ya era la letra de los glifos y del arte. Su ojo alto se lee más grande al mismo tamaño, y sus letras llenan la celda, así que la línea no se ve espaciada.
- **Cuatro tamaños.**
  - 17 px lo que se lee; 15 px lo que va con eso (meta, niveles, notas, «why», ids de evidencia).
  - 28 px una cabeza; 64 px el ticker.
  - En el teléfono, 16 / 14 / 24.
- **Sin espaciado entre letras**, en ningún lado. Las mayúsculas quedan solo en las cabezas. La línea meta, los niveles (`fact`, `clear`) y la palabra `tools` van en minúscula.
- **Un solo eje.**
  - Las cabezas van al borde izquierdo de la columna, incluidas la del índice y la del módulo.
  - En el resumen, cada línea cuelga de la regla de su nivel: roja para looks off, ámbar para needs context, sólida para un hecho, de guiones para una indicación, de puntos para una hipótesis, de guiones gris para lo que falta chequear. Todo el texto empieza en la misma x.
  - El nivel y el «why» van detrás de la línea, no en una columna aparte.
  - La línea se lee a una medida de 76 caracteres.

Resultado: la primera pantalla del caso tiene dos familias y cuatro tamaños. Los estilos restantes solo varían de color. El prompt del gate sigue en la primera pantalla a 1366×650 y a 375×812, y no hay scroll horizontal.

El paso 8 había dejado VT323 en el índice, las líneas meta y el pie: el cambio 1 de la maqueta de limpieza, que los pasaba a la letra de lectura, se había rechazado. Visto el resultado grande, el usuario dijo «estiradas». Este paso los pasa a la letra de lectura (ahora JetBrains Mono, no Inconsolata). La línea de shell del pie sigue en VT323.

## Color en los títulos

Después, el usuario pidió: «los títulos podrían tener más color, sin pasarse, para que mantenga la estética ASCII». La maqueta `web/mockups/colors.html` (con `colors.js` y `colors-moves.css`) ofreció cinco interruptores, todos con el teal que la app ya usa:

1. marcas;
2. banda;
3. bloque;
4. fósforo;
5. número.

Quedan dos, por criterio:

- **Marcas.** Las `-=( )=-` de cada título pasan del gris de las líneas al teal de la línea meta.
- **Bloque.** Un `▌` teal delante del título de cada panel (TOKEN, PROFILE, ACCOUNT…).

La palabra sigue blanca: el color está en el marco, como colorea un MUD. La banda y el fósforo sobre todos los títulos eran demasiado. Los dos siguen a un interruptor en la maqueta. No hay color nuevo.

## Criterios

- **T1.** Dos familias: VT323 solo en el ticker, las cabezas, la pregunta del gate y la línea de shell.
- **T2.** Cuatro tamaños (17 / 15 / 28 / 64) y ningún espaciado entre letras.
- **T3.** Un eje: cabezas a la izquierda, y el texto del resumen en una sola x, colgado de la regla de su nivel.
- **T4.** Tests (102) y build en verde.
