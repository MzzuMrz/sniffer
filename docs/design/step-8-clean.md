# Paso 8 · Limpieza

Rama `feat/ui-soul`, en la dirección C (`direction-c.md`), sobre el paso 7 (`step-7-references.md`).

El 18/11/2026, mirando el paso 7 y el cambio de nombre, el usuario dijo que para un usuario nuevo la app «se siente sucia», poco intuitiva, con «letra chica y palabras abundantes».

## Lo que se midió

Medido en la app de entonces, con el mock, a 1440×900:

- **Letra.** Cerca del 35% de las palabras visibles estaban entre 11 y 13 px. Además VT323 a 20 px se ve como una letra de 13.
- **Palabras.** «read-only / no advice / not trading» aparecía 5 o 6 veces entre el gate y el caso. El número de caso aparecía cuatro veces en el caso. «Pegá un contrato» se decía tres veces en el primer pantallazo del gate, que tenía 65 palabras en unos 12 lugares.
- **Corchetes.** Significaban seis cosas: prueba, tecla, tipo de nodo, etiqueta, dato y adorno.

## La propuesta y la elección

La propuesta fue una maqueta viva: `web/mockups/clean.html`, con `clean.js` y `clean-moves.css`. Pone la app real (el dev server, con el mock) en un iframe, con ocho cambios que se prenden y apagan:

- Alt+1–8 prende o apaga uno;
- Alt+0 muestra la app de hoy y Alt+9 todo;
- Alt+G / C / E cambia de página y Alt+P pasa a teléfono.

| # | Cambio | Decisión |
|---|---|---|
| 1 | letra: lectura a 18 px, VT323 solo como display | no |
| 2 | **una vez**: cada cosa se dice una vez por pantalla | **sí** |
| 3 | **sin manual**: la interfaz deja de explicarse | **sí** |
| 4 | **corchetes = prueba**: una tecla se dibuja como tecla | **sí** |
| 5 | aire: sin estrellas, puntos ni scanlines; interlineado 1,5 | no |
| 6 | **una acción**: el gate dice una cosa y pide una | **sí** |
| 7 | la respuesta primero: banner chico, «looks off» grande | no |
| 8 | **índice en palabras**: número y nombre, sin tipos ni medidores | **sí** |

## Qué cambió

**Una vez.**
- La escena del gate perdió sus cinco palabras entre corchetes, y la regla bajo el suelo perdió `<research>-<not trading>`.
- La regla del pie del gate es solo guiones: lo dice la línea legal de abajo.
- El resumen perdió su subtítulo («… No score and no recommendation»).
- La retícula perdió `[case-0142]` y `[the answer]`: la barra y la cabeza ya lo dicen.
- El comando watch dice «watch»: el ticker está justo arriba, y el token se lo dice solo a un lector de pantalla.

En el caso, solo lectura / datos públicos / sin consejo queda en un solo lugar: la regla del pie.

**Sin manual.**
- Fuera la línea de entrada del gate y la del caso (`<Entering…>`).
- Fuera las líneas de sistema del gate. Quedan en una sola nota: `demo · fictional data`, o en vivo `Solana · pump.fun · 3 of 5 free this week`.
- Las reglas quedan en sus títulos, una línea cada una.
- El juego pierde su párrafo de instrucciones y el gate pierde el changelog.
- Que la wallet firma un mensaje y nunca una transacción queda en el `title` del comando que conecta.

**Corchetes = prueba.**
- Una tecla es `<kbd class="key">` (el componente `Key`, en `ui.jsx`), dibujada como tecla con su borde. Así quedan la barra, el prompt, el MOTD, las hojas, la evidencia y el gate.
- En el teléfono la tecla no se ve, como antes.
- Los corchetes quedan para la evidencia (`[E-03]`). También quedan las marcas de chequeo `[!] [~] [·] [?]`, que son la gramática del paso 2, la casilla del juego (`[ ] pick`) y el plegado del índice en el teléfono (`[+]`).
- Las marcas `-=( )=-` de las cabezas bajan al gris de las líneas.
- La retícula dice `7 findings` y sus fuentes sin corchetes.

**Una acción (gate).**
- Bajo la escena, una frase: «Holders, deployer and linked wallets, with the transaction behind every link.»
- Debajo, el prompt: la pregunta en su línea (`What is your contract:`), el campo dibujado como campo y el único botón lleno de la página, `Investigate →`, en video inverso.
- Debajo, la tecla `e` para el ejemplo y, a la derecha, la nota de lo que es verdad ahora.
- Frase y prompt van en el eje del tubo, a 780 px.

**Índice en palabras.**
- El índice se lee como un sumario: número y nombre en mayúscula inicial.
- No tiene tipos (`[ANS]` `[INV]` `[ACT]`), árbol ni medidores.
- El glifo aparece solo mientras el nodo no está simplemente leído: un nodo leído no lleva marca. La hoja de teclas nombra los cuatro glifos que se dibujan.
- Solo el nodo abierto conserva su placa, invertida.
- Las herramientas cuelgan aparte, bajo `TOOLS`.
- El gato se queda en el gate: salió del costado del caso.
- Los medidores del paso 7 se fueron con su código: `lib/support.js`, `hooks/useAnswerSupport.js` y su test. La retícula cuenta los hallazgos sola.

## Revisión final

Revisaron El Gordo, Vera y el PM, en una ronda. Hubo dos bloqueantes, los dos corregidos:

- **La `l` de la tecla del pie se leía como `1`**, y el `1` salta al nodo 01. Las teclas pasaron a JetBrains Mono, igual que las de la hoja de teclas.
- **En el teléfono, los comandos que eran solo una tecla quedaban vacíos**: `esc` de la evidencia, de las hojas y del prompt, y `enter` del prompt. Ahora llevan su palabra (`close`, `investigate`), como los de la barra.

De los detalles, se corrigieron estos:

- el glifo va pegado a su nombre, no en la columna del viejo medidor;
- hay más aire entre los comandos de la barra (`watch · on` ya no toca la `x`);
- la hoja de teclas dice que un nodo leído no lleva marca;
- se borraron comentarios y columnas de grilla que habían quedado muertos.

Quedan abiertos, a propósito:

- En el teléfono, «see the example case» va sin tecla ni otra señal de que se puede tocar.
- La nota del gate, `TOOLS` y la línea meta siguen chicas y grises: el cambio 1 se rechazó.
- En el teléfono, el pie del caso corta «1 PARTIAL». Es anterior a este paso.

## Segunda vuelta: tamaño y menos palabras

Con los cinco cambios en el código, el usuario insistió: «las letras / palabras son abundantes y muy pequeñas». Medido en el primer pantallazo del caso: 240 palabras, 171 de ellas en el resumen. En el índice, la barra, la retícula y el pie, casi todo se veía por debajo de 15 px (VT323 a 20 px se lee como 13).

El cambio 1 de la maqueta se había rechazado. Esta vuelta agranda sin cambiar ninguna tipografía: VT323 sigue en el índice, las cabezas, las líneas meta y el pie.

**Tamaño.**
- La lectura queda en 18–19 px. Los tokens de la escala suben a 14 / 16 / 18 / 21 / 28.
- VT323 nunca baja de 22 px: el índice va a 26, las cabezas a 28 y las líneas meta, el pie y la retícula a 24.
- Las teclas van a 14 px, el ticker a 64 px y el costado a 286 px.
- En el gate, la frase va a 28 px, la pregunta a 34, el campo a 21 y el botón a 20 (56 px de alto). La nota y el ejemplo van a 18–20.
- Debajo del gate, los títulos van a 36 px y el texto a 19–20.
- Bajo 1366 px la marca se achica un poco para que la frase del gato no la toque.

**Menos palabras.** Lo que un hallazgo significa («Why it matters…», «Alternative…», «Would be supported by…») se abre con un «why» al final de la línea, como en «Looks off». El resumen se lee primero como sus hallazgos.

**Resultado** en el primer pantallazo del caso, a 1440×900: 195 palabras (antes 240), 126 en el resumen (antes 171). Las palabras que se ven por debajo de 15 px bajan de 54 a 6. El prompt del gate sigue en el primer pantallazo a 1440×900, 1280×800, 1366×650 y 375×812.

## Criterios

- **L1. Una vez:** en el primer pantallazo del gate no aparece read-only, no advice ni not trading. En el caso aparece una vez, en el pie. La retícula no repite caso ni título.
- **L2. Sin manual:** no hay líneas de entrada ni de sistema. Las reglas son cuatro líneas, el juego no tiene párrafo de instrucciones y el gate no tiene changelog.
- **L3. Corchetes:** en el marco del caso ninguna tecla va entre corchetes. Cada tecla es un `kbd.key`.
- **L4. Una acción:** frase, prompt y botón lleno. El prompt y la otra entrada quedan en el primer pantallazo a 1440×900, 1280×800, 1366×650 (la parte visible de una laptop de 768) y 375×812.
- **L5. Índice:** número y nombre, sin tipos ni medidores. Hay glifo solo si el nodo no está leído, y las herramientas van bajo su palabra.
- **L6. Sin colores nuevos.** Tests (100) y build en verde.
- **L7. Tamaño:** VT323 nunca por debajo de 22 px, y nada que se lea por debajo de 15 px. Lo que significa un hallazgo se abre a pedido.
