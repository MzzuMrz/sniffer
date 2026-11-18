# Paso 9 · Lo fundamental en pantalla, el detalle en el PDF

Rama `feat/ui-soul`, sobre el paso 8 (`step-8-clean.md`).

El 18/11/2026 el usuario pidió una versión con solo lo fundamental, y que el PDF fuera la versión detallada. La maqueta (`web/mockups/essentials.html`, con `essentials.js` y `essentials-moves.css`) mostró cada módulo en las dos versiones. El usuario delegó los criterios: «quiero que vos tomes los criterios».

## El criterio

En pantalla queda lo que contesta la pregunta de cada nodo, con su prueba a un clic: cada `[E-03]` abre su transacción. Lo demás va al PDF, que pasa a ser la versión detallada.

Hay tres condiciones:

- **Ninguna laguna desaparece de la pantalla.** La regla «Gaps stay visible» sigue valiendo: «Still to check» queda en el resumen, que junta las de todos los módulos, y el aviso de lectura parcial queda en cada módulo.
- **Nada sale de la pantalla sin estar en el PDF.**
- **Lo que hace falta para entender lo que queda, queda.**

## Módulo por módulo

| Módulo | Queda en pantalla | Va al PDF | Palabras |
|---|---|---|---|
| 01. summary | looks off, los hallazgos por nivel (su porqué a pedido), needs context, still to check | looks fine, la línea de tiempo, la nota final | 354 → 239 |
| 02. overview | seis filas del token: mint, created, market cap, liquidity, holders, deployer | network, launchpad, volume 24h, public links, los chips, el subtítulo, el cartel que remite al resumen y su still to check (ya está en el resumen) | 151 → 45 |
| 03. holders | la barra de supply, el mapa, la lista de vínculos, el porqué del elegido, los grupos | el subtítulo | 277 → 249 |
| 04. security | cada chequeo en una línea: marca, nombre, resultado, evidencia | qué significa cada chequeo y de dónde se leyó, la leyenda (la nombra la hoja de teclas), el subtítulo | 264 → 44 |
| 05. deployer | el perfil y el patrón entre lanzamientos, con su nivel | los tokens creados uno por uno, el criterio del patrón, la atribución, las conexiones documentadas, el subtítulo (que además decía «GRAIN» escrito a mano) | 240 → 73 |
| 06. funding | el rastro: cuándo, de dónde a dónde, cuánto, su tipo, su evidencia y quién es cada lado | la nota de cada salto, la leyenda (cada salto ya dice su tipo), el subtítulo | 226 → 161 |
| 07. social | la cuenta, sus nombres, los posts contra los eventos onchain | el aviso sobre las fechas de captura, la nota final, el subtítulo | 248 → 189 |

Hay dos diferencias con la maqueta:

- **La lista de vínculos de Holders se queda.** Es la lectura textual del mapa y su acceso por teclado.
- **Las etiquetas de cada lado de un salto de Funding también se quedan.** Por ejemplo «(funder)»: sin ellas el rastro no se entiende.

En total, los siete nodos pasan de 1760 a 1000 palabras.

El comando de exportar dice «detailed pdf». Su `title` dice qué trae: «The whole case in detail, with every piece of evidence, as a PDF».

## El PDF, versión detallada

`lib/report.js` sumó lo que salió de la pantalla y no tenía:

- Las líneas del resumen (looks off, needs context, looks fine), cada una con su nivel, su porqué y su evidencia. Salen de la API (C26) donde la tiene completa, o se derivan de los módulos como en pantalla.
- La línea de tiempo del caso, cuando Social no la trae (si la trae, va completa en su sección).
- La nota final del resumen.
- En Deployer, el criterio del patrón, «promoted by» de cada lanzamiento y la atribución.
- En Social, los posts contra los eventos onchain, cada uno con su evidencia, el post borrado marcado como tal, y la nota final.

También se corrigieron dos errores que había señalado la evaluación de Borges:

- una laguna de lectura parcial sale como `NOT READ`, no como `OPEN`;
- la evidencia sale ordenada por id.

## Criterios

- **F1.** Cada nodo de la investigación contesta su pregunta en pantalla, sin subtítulo que la repita.
- **F2.** Nada sale de la pantalla sin estar en el PDF. `report.test.js` lo comprueba: looks fine, lanzamientos, conexiones, posts, el post borrado, `NOT READ` y la evidencia por id.
- **F3.** Las lagunas se siguen viendo: still to check queda en el resumen, y cada módulo parcial conserva su aviso.
- **F4.** Tests (102) y build en verde.
