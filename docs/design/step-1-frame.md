# Paso 1 · El marco del caso

Rama `feat/ui-soul`. Referencias aprobadas: `docs/design/references.md`. Plan: un paso a la vez, de lo general a lo particular.

## La regla

La etapa de trabajo es un expediente abierto sobre una mesa fija: ocupa el viewport, nunca scrollea como página, y cada zona tiene un solo trabajo, declarado por su cabecera. Las zonas se leen en este orden:

1. **Barra del caso** (identidad): qué token, qué caso, cuándo se leyó, la red, si es demo o live, y las acciones sobre el caso.
2. **Índice** (dirección): dónde estás en el hilo y en qué estado está cada nodo.
3. **Módulo** (pregunta → respuesta): la única zona que scrollea.
4. **Evidencia** (prueba): a demanda. Es la única zona que lleva el corchete sólido del logo.
5. **MOTD** (proceso): qué está pasando ahora. Queda en la periferia y no interrumpe.

## Qué cambió

- **Salen de la etapa**: SiteHeader, Desk (el segundo campo de contrato), sec-head, CaseSimple, TourBar, BuildLog con el gato, app-foot, ReadAtFooter, PartialBanner, las píldoras, la meta y la leyenda de la nav, el «kick» de los corchetes y la animación de entrada. Se borraron `BuildLog.jsx`, `CaseSimple.jsx` y `Mascot.jsx`.
- **Archivos nuevos**:
  - `CaseBar.jsx`: barra y prompt `/`.
  - `CaseIndex.jsx`: árbol tipado.
  - `Motd.jsx`: línea de estado más las hojas `l` y `?`.
  - `useStageKeys.js`: teclado.
  - `useMedia.js`.
  - `lib/nodes.js`: orden del índice y glifos.
- **Archivos reescritos**:
  - `CaseApp.jsx` (grid fijo, regiones)
  - `Evidence.jsx` (columna en ≥1100, dialog en angosto)
  - `useCaseApp.js` (URL = dirección, fecha de la API, caché de nodos ya leídos)
  - `useTour.js`
  - `Wallet.jsx` (una sola)
  - `views/common.jsx` (gaps una sola vez, al final)
  - `styles.css` (tokens base y CSS muerto fuera)
- **Sin cambios**: `web/js/` (el contrato), `api/` y el JSX de las vistas de módulo (salvo `common.jsx`). El gate solo recibió el barrido tipográfico.

## Decisiones

- **El índice tiene orden propio**, definido en el front:
  - `[ANS] 01. summary`;
  - `[INV] 02.–07.`;
  - `[ACT] watchlists`, `cases`, sin número.

  `data.js` conserva el orden del contrato. Si una fuente del contrato nombra módulos por número («modules 01-06»), el marco la traduce a la numeración del índice («02.–07.»).
- **Un signo, un significado**:
  - inversión = «dónde estás» (cabecera de región y nodo activo);
  - corchete sólido = evidencia;
  - marcas de corte = marco;
  - glifo = estado.

  No hay color: `--accent` está definido y sin uso hasta el paso 2.
- **Fechas**:
  - La fecha del caso sale de `meta.read_at` y aparece una sola vez, en la meta de la barra.
  - Mientras se lee, se ve un placeholder punteado del mismo ancho (`Read ····-··-·· ··:·· UTC`).
  - Un módulo muestra su fecha solo si difiere de la del caso.
- **URL = dirección**: `?case=…#nodo`, también en el demo.
  - Click, número y Enter agregan una entrada al historial; `j`/`k` y el tour la reemplazan.
  - Un reload deja en el mismo nodo.
- **El marco no se mueve solo**: el build cambia glifos y una línea de texto (CLS 0), sin animaciones y sin intervalos menores a 1 s.
- **Evidencia**:
  - En ≥1100 px es una zona: el módulo sigue a la vista y la línea de origen queda marcada.
  - En angosto es un dialog con focus trap. Mientras está abierta, la etapa no responde: solo valen `[`, `]` y Esc.
  - Cambiar de nodo cierra la evidencia del nodo anterior.
- **La pregunta es el título del módulo** (18px, peso 500).
  - Si el h3 de la vista solo repite el nombre del módulo, se marca con `data-echo` y queda únicamente para lectores de pantalla.
  - Un h3 que dice más que el nombre (por ejemplo, la dirección del deployer) se deja como está.
  - Las vistas se reescriben en el paso 3.
- **Parcial**: el glifo ◧ del índice dice el estado. La meta del módulo dice cuánto falta y dónde (`1 not read ↓`), y la MOTD lo resume a nivel caso.
- **Caso inexistente** (`?case=nope`):
  - La meta muestra `Case nope · Not available`, sin red y sin LIVE.
  - El ticker muestra `—`, nunca `…`.
  - No aparecen acciones.
  - El índice queda atenuado y quieto.
  - La MOTD dice la salida.
- **Arbitraje Vera vs. El Gordo**:
  - El Gordo manda en el costo de interacción (clics, esperas, teclas, ambigüedad).
  - Vera manda en la forma (jerarquía, signo, ritmo, tipografía).
  - Ninguno puede romper pregunta → respuesta → prueba.

## Teclado

Los atajos nunca actúan dentro de un campo ni con Ctrl o Meta. Se apagan desde `?` (WCAG 2.1.4).

| Tecla | Hace |
|---|---|
| `j` / `k` | Nodo siguiente / anterior, sin vuelta. Es lo único que repite si se mantiene apretado. |
| `1`–`7`, `g` / `G` | Salto directo, primero / último |
| `↑ ↓ Home End` | Dentro del índice. Afuera, scrollean el módulo. |
| `e` | Evidencia de la línea enfocada. Desde la evidencia, vuelve a la línea (afirmación ↔ prueba). |
| `[` / `]` | Evidencia anterior / siguiente. También funcionan con Option o AltGr. |
| `/` | Analizar otro token |
| `y` · `w` · `x` · `t` · `m` | Copiar mint · vigilar · exportar PDF · tour · sonido del tour |
| `l` · `?` | Log del build (UTC) · teclas y leyendas |
| `Esc` | Cierra lo de más arriba: índice desplegado → hoja → prompt → evidencia → tour |

Una tecla que no puede actuar lo dice en la MOTD (`] NEEDS AN OPEN EVIDENCE · E OPENS ONE`). No se queda muda.

## Criterios de aceptación

- **C1. Grid fijo:** solo scrollea el módulo.
- **C2. Llegada:** el contenido es visible sin scroll (h2 ≤ 96 px a 1280×800).
- **C3. Duplicados:** cero en el marco.
- **C4. Teclado:** todo se alcanza con teclado.
- **C5. Tab:** el orden de Tab sigue el orden visual, con skip link, índice en ≤ 8 Tabs y una sola parada.
- **C6. Evidencia:** es zona en ≥1100 y dialog en angosto.
- **C7. Índice:** tipado y numerado, sin contadores.
- **C8. 390 px:** usable.
- **C9. Build:** CLS 0 durante el build.
- **C10. Movimiento:** no hay animaciones.
- **C11. Inversión:** solo en cabeceras y en el nodo activo.
- **C12. Tipografía:** la escala es 12/13/15/18/24, con 24 una sola vez.
- **C13. Regiones:** cada región se declara.
- **C14. MOTD:** una sola línea, con prioridad acción > tour > build > reposo.
- **C15. Fechas:** honestas.
- **C16. Parcial:** se dice una vez.
- **C17. URL:** URL = dirección.
- **C18. Glifos:** servidos por la app.
- **C19. Paridad live:** se mantiene.
- **C20. Alcance:** respetado.
- **C21. Tests y build:** en verde.
- **C22. Lector de pantalla.**

Estado al cerrar el paso:
- `pnpm test`: 87 tests en verde y 3 `todo` (las señales y el timeline de CaseSimple, que vuelven en el paso 3).
- `vite build`: sin errores.
- El PM verificó C1–C22 contra la app real. Todos pasan salvo **C18**, que depende de la decisión sobre la fuente de los glifos.

## Revisión final (una ronda, esfuerzo medio)

- **El Gordo: «me quedo».** «Ahora la etapa responde como una terminal: j/k caminan, e va y vuelve entre afirmación y prueba, Esc cierra lo que está arriba y nada se dispara dos veces.» Verificó resueltos sus 2 blockers y 13 issues de la ronda 1. Sus 3 detalles nuevos ya están corregidos:
  - las teclas bajo la evidencia modal ahora avisan;
  - un watch lento ya no pisa un aviso posterior;
  - el `…` desaparece en un caso inexistente.
- **Vera: «correcto».** Marcó 1 blocker: el h3 de la vista le ganaba a la pregunta y el orden se leía título → pregunta. Corregido: la pregunta es el título. También se aplicaron:
  - un borde izquierdo por columna;
  - aire bajo la meta;
  - mint en gris (en la barra, el brillo significa «on»);
  - «partial» dicho una sola vez en palabras;
  - caso inexistente sin acciones.
- **No aplicado de Vera:** sacar el glifo de los nodos `[ACT]` y contar «7/7 READ». El contrato construye los 9 módulos, incluidas las herramientas, y su estado es real porque pueden fallar. Queda para revisar en el paso 2, con la forma definitiva de los glifos.
- **PM:** sin blockers ni desbordes de alcance. `web/js`, `api/` y `web/dist` no se tocaron.

## Abierto para el usuario

1. **Fuente de los glifos (C18).** El subset de JetBrains Mono que sirve Google Fonts no trae `├ └ │ ■ □ ◧ ▒`, así que hoy esos caracteres caen en el fallback del sistema y salen chicos y desparejos. La recomendación es autoalojar un woff2 subset desde `assets/fonts` (OFL) con `unicode-range` U+2500–25FF. Hace falta un subsetter (fonttools).
2. **Orden del tour.** Hoy sigue el orden del contrato y la MOTD dice `TOUR 1/9 · 02. overview`. El Gordo vota por seguir el orden del índice para que el contador coincida con el número. Si el tour sobrevive se decide en el paso 5.
3. **Regresión transitoria.** Las señales (looks off / fine / can't check) y el timeline de CaseSimple desaparecen hasta el paso 3. Recomendación: no mergear `feat/ui-soul` a `main` antes de cerrar el paso 3.
4. **Gato.** Sale sin reemplazo y vuelve como ASCII/pixel en el paso 5.
5. **Aviso legal.** Vive en las hojas `?` y `/`. ¿Alcanza, o tiene que estar siempre visible?
6. **Fecha OPENED.** Se fue del marco. ¿La querés en algún lado?

## Deuda registrada por paso

- **Paso 2**: los badges FACT y DETECTED siguen invertidos dentro del contenido; forma definitiva de los glifos; color.
- **Paso 3**: el h3 interno de cada vista repite el nombre del módulo; las tres columnas del summary se aprietan con la evidencia abierta a 1280; las señales y el timeline vuelven al summary.
- **Paso 4**: texto SVG del grafo de holders (11 px).
- **Paso 6**: la línea de ruta de la API en el drawer del demo.
