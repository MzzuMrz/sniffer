# Paso 2 · Gramática de la evidencia y color

Rama `feat/ui-soul`. Sigue al paso 1 (`step-1-frame.md`).

## La regla

Cada vocabulario tiene su propia forma, así ninguno se confunde con otro de un vistazo, y ninguno usa inversión (en el marco, la inversión significa «dónde estás»). Cada color significa una sola cosa y nunca aparece solo: siempre lo acompañan un glifo y una palabra.

| Vocabulario | Forma | Ejemplo |
|---|---|---|
| Nivel de evidencia | La línea del hilo, como la dibuja el mapa de holders, un paso más grande que su palabra y en ancho fijo | `━━━ fact` · `━ ━ indication` · `┅┅┅ hypothesis` · `· · weak` |
| Resultado de un chequeo | Casilla de terminal | `[!] detected` · `[~] context` · `[·] clear` · `[?] unverified` |
| Tipo de salto (funding) | Flecha | `→ transfer` · `↔ swap` · `≈ liquidity` · `⊣ visibility ends` |
| Lo que falta | Círculo hueco | `○ open` |
| Estado de un nodo | Glifo en celda de 1ch (índice) | `■ ready` · `◧ partial` · `▒ building` · `□ queued` · `× failed` |
| Etiqueta neutra | Texto gris, sin forma. En blanco si está «on» (nuevo, abierto), la misma regla que la barra | `2,317 holders` · `shared view` · `new` |

## Color

| Color | Significa | Dónde |
|---|---|---|
| Blanco | Establecido | Hechos, `[~] context`, `[?] unverified` (lo no chequeado es algo para mirar, no lo más apagado de la pantalla) |
| Ámbar `--c-unproven` | Una afirmación no probada todavía | `indication`, `hypothesis` |
| Rojo `--c-off` | Algo se ve mal | `[!] detected` |
| Cian `--c-thread` | Un hilo para tirar | Ids de evidencia `[E-05]` y links que salen a su fuente (con `↗`) |

Una falla de proceso (watch, export, módulo que no se pudo leer) no es un hallazgo, así que no lleva color. Los tres colores superan 7:1 sobre negro. Un daltónico lee lo mismo por el glifo y la palabra.

## Monitor de fósforo

- **Resplandor leve**: `--glow` aplica un `text-shadow` con `currentColor`. No se aplica sobre superficies invertidas, donde solo ensuciaría el texto oscuro.
- **Textura CRT**: scanlines al 2% en un overlay fijo, sin puntero ni layout.
- **Desactivación**: las dos se apagan con `prefers-contrast: more` y al imprimir.

## Glifos servidos por la app (C18, resuelto)

`web/public/fonts/tl-glyphs-{400,500}.woff2` es un subset de JetBrains Mono (OFL, desde `assets/fonts`; la licencia viaja en `web/public/fonts/OFL.txt`). Cubre U+2190–21FF (flechas), U+2200–22FF (`≈ ⊣`), U+2500–25FF y `· × – — … ‹ › ✓`, y pesa unos 10 KB por peso. Se declara como la familia `TL Glyphs` con `unicode-range`, en primer lugar en `--mono`, así que el navegador solo lo descarga para esos caracteres.

## Evidencia como log fechado

El drawer abre con la entrada de log: la hora en una columna fija (`2026-03-12 17:05 UTC`) y el hecho colgando a su derecha. Debajo van la transacción o captura, dónde se cita y la cita copiable. Su cabecera es una barra de región, igual que la del índice y la del módulo.

## Criterios

- **G1. Una forma por vocabulario:** ningún estado del contenido usa caja, inversión ni fondo.
- **G2. Color con significado:** cada color aparece solo con su significado, y siempre con glifo y palabra.
- **G3. Contraste:** todo color de texto llega al menos a 4.5:1 sobre `--bg`.
- **G4. Glifos propios:** las familias de la plataforma para los glifos del marco son solo `TL Glyphs` o `JetBrains Mono`.
- **G5. Fósforo y CRT apagables:** no aparecen bajo `prefers-contrast: more` y no interceptan clicks.
- **G6. Tests y build:** en verde.

## Fuera de este paso

- **Paso 3:** el contenido de las vistas.
- **Paso 4:** el grafo de holders (líneas, color de las aristas y crosshair).
- **Paso 5:** el gate.
- **Paso 6:** la ruta de la API en el drawer.

## Revisión (una ronda, esfuerzo medio)

- **El Gordo: «me quedo».** «Por fin cada estado tiene su forma: [!] [~] [·] [?] se leen como en una terminal de verdad.» Lo que se aplicó de sus observaciones:
  - `unverified` pasa al blanco;
  - el marcador va en una columna fija, así cada afirmación arranca en el mismo borde;
  - el título de los bloques del summary ya no repite el nivel (`━━━ VERIFIED · 3`);
  - la hoja `?` se divide en dos columnas y entra sin scroll.
- **Vera: «correcto».** Tenía 2 blockers y los dos están corregidos:
  - las siluetas de los niveles no se distinguían a 12px; ahora tienen el glifo un paso más grande y en ancho fijo;
  - la hora del drawer aplastaba el hecho; ahora la fecha va sobre la hora, en una columna de 11ch.

  También se aplicaron:
  - la barra de la evidencia tiene la misma altura que las demás;
  - la esquina del corchete queda debajo de la barra;
  - la flecha del camino en funding deja de ser una ligadura;
  - `● new` pasa a `new`.
- **PM.** Su blocker G4 (`≈` y `⊣` caían en fuentes del sistema) está corregido: el subset suma U+2200–22FF.
- **Para el paso 5:** los ids del juego del gate se pintan de cian pero no abren nada.
