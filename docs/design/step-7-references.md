# Paso 7 · Más de las referencias

Rama `feat/ui-soul`, en la dirección C (`direction-c.md`).

El 18/11/2026 el usuario volvió sobre el rediseño cerrado: «lo que tenemos es muy insípido». Pidió tomar más de las mismas referencias (el board y las cuatro webs), sin perder la seriedad.

Hubo un problema de deriva. Las correcciones sucesivas habían ido todas hacia menos (el emblema chico, sin minimapa, el efecto retro apenas, el gato de línea, el banner solo en el summary), y C había quedado en una terminal plana.

## La propuesta y la elección

La propuesta fue una maqueta: `web/mockups/c-soul-case.html` y `c-soul-gate.html`, con `c-soul.css` y `c-soul.js`. Es un snapshot estático de la app con ocho movimientos que se prenden y apagan con las teclas 1–8. Hoy abre en los aprobados.

| # | Movimiento | De dónde | Decisión |
|---|---|---|---|
| 1 | fósforo: negro con profundidad, bloom real | board p.1, Global System | no |
| 2 | lente: entrada desde el desenfoque, fundido al pie | kry.pt | no |
| 3 | **retícula** alrededor del banner de la respuesta | kry.pt + 3Kingdoms | **sí** |
| 4 | **el hilo**, dibujado | board p.1 (Storyspace) + p.2 | **sí** |
| 5 | **lámina**: índice en placas, minimedidores, marcas de corte | board p.2, Detroit | **sí** |
| 6 | etiqueta con código de barras | board p.2, Detroit | no |
| 7 | ledger como textura en las zonas muertas | dir.emptiness | no |
| 8 | **escena**: el gate como login de MUD a lo ancho | board p.3, 3Kingdoms | **sí** |

La maqueta probó el desenfoque fijo de kry.pt en el borde del tubo y se descartó: empañaba el prompt y las teclas de las esquinas.

## Qué cambió

- **La retícula** (`CaseApp.jsx`, `Reticle`). Solo en `01. summary`, el banner va dentro de una mira:
  - esquinas;
  - una grilla de puntos;
  - una palabra entre corchetes en cada esquina, con un dato del caso: `[case-0142]`, `[the answer]` y `[7 findings]`.

  La línea meta del módulo es la palabra de abajo a la izquierda (`[sources derived from 02.–07.]`). Sigue siendo `#module-meta`, así las fuentes se dicen una sola vez. Los demás nodos no cambian.
- **El hilo** (`Thread.jsx`). Con una evidencia abierta en la sala (desde 1100 px), una línea cian:
  - sale de la línea que prueba;
  - cruza el margen y entra en la caja de la evidencia.

  Tiene la forma de su nivel: sólida un fact, guiones una indication, puntos una hypothesis. Lleva escrito `fact · E-03`. Sigue el scroll de la columna y el tamaño de la ventana. Si la línea sale de la vista, el hilo queda en el borde de la columna, sin el punto de origen. Es dibujo (`aria-hidden`): la línea marcada y la caja ya lo dicen.
- **La lámina** (`CaseIndex.jsx`, `lib/support.js`, `hooks/useAnswerSupport.js`):
  - Cada nodo del índice va en su placa. La del nodo abierto está invertida y el número va en blanco.
  - Los nodos de la respuesta y de la investigación llevan un **minimedidor**, con una celda por hallazgo del summary en su orden. La celda se ilumina si ese hallazgo cita evidencia que el payload del nodo también cita. Hasta 12 hallazgos es una celda por hallazgo; con más, es un relleno proporcional de 12. El summary los tiene todos.
  - El medidor tiene un solo significado y no es un puntaje. Es dibujo con `title`: el estado del nodo lo sigue diciendo su glifo.
  - Para medir, el front lee los módulos legibles unos 900 ms después de abrir el caso, una vez por caso, nodo y estado.
  - El costado pasa de 210 a 262 px (244 px por debajo de 1100).
  - En el tubo hay marcas de corte, reglas en el borde y dos cuadraditos al pie (`Crop`, en `ui.jsx`).
  - En el gate, los hallazgos del ejemplo se numeran grande (`01.`).
- **La escena** (`Landing.jsx`, `GateScene.jsx`). El primer pantallazo del gate es el login de 3Kingdoms a lo ancho del tubo, en este orden:
  1. la línea de entrada;
  2. la escena: la marca a la izquierda, el gato a la derecha con su línea, un cielo ralo de `. * :` que no pisa las figuras, y palabras entre corchetes (`[THREADLINE]`, que es el `h1`, y el resto `aria-hidden`);
  3. el suelo, cuyas `o` son nodos de un hilo;
  4. la regla `<research>-<not trading>`;
  5. dos cabeceras centradas con su línea;
  6. las líneas de sistema;
  7. un solo prompt: `What is your contract:`.

  Los ids y el comportamiento se conservan. En el celular, la marca y el gato van lado a lado, sin cielo ni palabras, y el prompt queda en el primer pantallazo.

## Criterios

- **S1. Retícula:** el banner del summary tiene esquinas, grilla y palabras con datos del caso. La línea meta es una sola, y es la palabra de abajo a la izquierda.
- **S2. Hilo:** con la evidencia en la sala, la línea une la línea citada con la caja, con la forma y el nombre de su nivel. Se va al cerrar la evidencia.
- **S3. Lámina:** placas, medidores con el significado de arriba y marcas de corte. Los nodos `[ACT]` no llevan medidor.
- **S4. Escena:** el gate es el login de un MUD a lo ancho. El prompt queda en el primer pantallazo a 1440×900, 1280×800 y 375×812.
- **S5. Seriedad:** ningún color nuevo, todo adorno lleva un dato del caso, nada detrás de la columna de lectura, sin parpadeo.
- **S6. Tests y build:** en verde.
