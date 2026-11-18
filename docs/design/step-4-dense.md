# Paso 4 · Los módulos densos

Rama `feat/ui-soul`. Sigue a los pasos 1–3 (`step-1-frame.md`, `step-2-grammar.md`, `step-3-reading.md`).

## La regla

Cada pantalla densa hace una tarea a la vez, en el orden en que la tiene quien vuelve al caso. Lo que se consulta va primero y lo que se edita después. Lo raro queda plegado.

## 03. holders: el mapa de hipertexto (board p. 1)

- **Nodos**: cada holder es una **ventana**, con una barra de título que lleva su etiqueta y un cuerpo cuyo tamaño sigue su porción del supply. Las ventanas quedan sobre los vínculos, como cables.
- **Vínculos**: cada vínculo es una **flecha con su razón escrita encima** («shared funding source», «token transfer», «timing only»). Un halo del color de fondo la mantiene legible cuando cruza otras líneas. Un vínculo de ida y vuelta lleva flecha en las dos puntas.
- **Gramática del paso 2**:
  - la forma de la línea dice el nivel: continua el hecho, rayada el indicio, punteada la hipótesis, puntos tenues el vínculo débil;
  - el color lo repite: blanco el hecho, ámbar lo no probado, gris tenue lo débil;
  - el vínculo que se está leyendo es el hilo que se tira, en **cian**, también en la lista.
- **Cursor**: sobre el mapa es una **mira** (crosshair, kry.pt), porque estás inspeccionando.
- **Encuadre**: el mapa se ajusta a los límites de sus ventanas, así llena su panel a un tamaño legible. Ocupa dos tercios del ancho y los grupos y la lista de vínculos van al costado. Cuando el módulo se angosta (por ejemplo, con la evidencia abierta), se apila.
- **Why this connection**: la evidencia del vínculo se lee como un log fechado, igual que el drawer.

## Watchlists & alerts: «¿qué cambió desde la última vez?»

1. **Las alertas**, como log fechado (UTC). Las nuevas van iluminadas con `new` y `mark all seen` queda en la misma línea de la etiqueta.
2. **Lo que se vigila**, con su regla, y `remove` como comando.
3. **`[+] watch something else`**, plegado. Se abre solo cuando no hay nada vigilado o cuando hubo un error.

## Cases: «¿dónde están mis notas y snapshots?»

1. **Las notas de este caso**, como log, con la nota nueva debajo y `preview what a shared link shows`.
2. **El snapshot contra la última lectura**, con `take a snapshot`. Lo que cambió va en negrita.
3. **Los casos guardados.**

Sale el Export PDF duplicado: el PDF es el `[x]` de la barra. También salen los h3 que solo repetían el nombre del módulo, así que ninguna vista conserva uno.

## Criterios

- **D1. El mapa es hipertexto:** ventanas con título, vínculos con su razón escrita y dirección, nivel por forma y color, el vínculo seleccionado en cian y el cursor de mira.
- **D2. Legible:** el texto del mapa se lee a 1280 sin zoom y el mapa llena su panel. Con la evidencia abierta el layout se apila sin scroll horizontal.
- **D3. Una tarea a la vez:** Watchlists abre con las alertas y Cases con las notas. Las acciones raras quedan plegadas y no hay controles duplicados con la barra.
- **D4. Teclado:** los vínculos del mapa y de la lista se alcanzan con Tab y se activan con Enter o Space. El plegado se abre con Enter.
- **D5. Tests y build:** en verde. Ninguna vista tiene un h3 que repita el nombre del módulo.

## Fuera de este paso

- **Paso 5:** el gate.
- **Paso 6:** la jerga y las rutas de la API (siguen en el «why» y en el drawer del demo).
