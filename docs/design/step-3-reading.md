# Paso 3 · Los módulos de lectura

Rama `feat/ui-soul`. Sigue a los pasos 1 (`step-1-frame.md`) y 2 (`step-2-grammar.md`).

## La regla

Cada módulo de lectura responde una pregunta, que es su título. El summary es la respuesta del caso y no se repite en ningún otro lado. Los demás módulos son la prueba y llevan a la respuesta en lugar de copiarla. Lo que falta se dice una sola vez, con un solo nombre: **Still to check**.

## 01. summary: la respuesta, en orden de lectura

1. El **gist** de una línea, cuando la API lo tiene (C26).
2. **`[!] Looks off · N`**: lo que se ve mal, cada línea con su nivel. `why` muestra el porqué, la evidencia y el nodo que tiene el detalle (`→ 03. holders`).
3. **Los hallazgos por nivel**: `━━━ Verified · N`, `━ ━ Indications · N` y `┅┅┅ Hypotheses · N`, con su porqué o su alternativa.
4. **`[~] Needs context · N`**: lo que security marca `[~]` nunca se archiva como «fine». La respuesta no puede leerse mejor que su prueba.
5. **`[·] Looks fine · N`**.
6. **Timeline · UTC** (`→ 07. social`): un log fechado, con la hora en una columna fija y la cadena y la cuenta lado a lado. Lo borrado aparece tachado, con su captura.
7. **Still to check**: los gaps del summary, más los chequeos que no se pudieron hacer (salvo que un gap ya nombre lo mismo, en cuyo caso el gap se queda con su evidencia) y lo que dejaron afuera las lecturas parciales (`not read · 07. social: …`). Cada cosa aparece una sola vez.

Los gaps tienen dos estados con un solo nombre cada uno: `○ open` y `○ not read`. De qué se trata (trace, link, social) va en la línea, no en la marca.

Las líneas de looks off, needs context y fine se leen como en security: el nivel en una columna fija a la izquierda y `why` al final. Los hallazgos por nivel son secciones separadas por una regla, no tarjetas.

Las líneas salen de `GET /cases/{id}/signals` cuando la API tiene el caso completo. Si no, se derivan de los módulos (`lib/signals.js`). Así vuelve lo que mostraba CaseSimple, que el paso 1 había sacado del marco, pero ahora adentro de la respuesta y sin tabs.

## Los demás módulos de lectura

- **Overview** deja de repetir los hallazgos: muestra cuántos hay y lleva a `→ 01. summary`. «Pending» pasa a llamarse **Still to check**. El h3 con el nombre del token sale, porque la barra ya lo nombra.
- **Security, Funding y Social** pierden el h3 que repetía el nombre del módulo. La cabecera y la pregunta ya lo dicen.
- **Deployer** conserva su h3, que trae la dirección.
- **Medida de lectura**: los textos de lectura van a 62ch. Las columnas del summary siguen el ancho del módulo (container query) y no el de la ventana, así se apilan cuando la evidencia ocupa su columna.
- **Funding**: la fecha y la hora van en una sola línea (12ch).

## Criterios

- **R1. El summary es la respuesta:** abre con lo que se ve mal y sigue el orden de arriba; cada línea tiene un camino a su nodo.
- **R2. Nada repetido:** ningún hallazgo del summary aparece copiado en otro módulo, y ningún gap se dice dos veces en la misma vista.
- **R3. Gaps con un solo nombre:** «Still to check» en todos lados. No quedan «Pending», «We can't check» ni «Findings so far».
- **R4. Sin títulos repetidos:** ningún módulo de lectura tiene un h3 que solo repita su nombre.
- **R5. Medida y columnas:** el texto de lectura va a ≤ 62ch y las columnas del summary se apilan cuando el módulo es angosto.
- **R6. Tests y build:** en verde, sin `todo`. Volvieron los tests de las señales, del gist de la API y de la derivación.

## Fuera de este paso

- **Paso 4:** Holders, Watchlists y Cases.
- **Paso 5:** el gate.
- **Paso 6:** la jerga y las rutas de la API.

## Revisión (una ronda, esfuerzo medio)

- **El Gordo: «tolerable», sin blockers.** «La primera pantalla me da la respuesta… pero en un expediente, esas contradicciones me hacen dejar de confiar.»
- **Vera: «correcto», 2 blockers.** Los dos están corregidos:
  - la respuesta contradecía a la prueba (Liquidity era `[~]` en security y «fine» en el summary); ahora tiene su grupo `[~] Needs context`;
  - el pendiente off-chain se decía dos veces; ahora se deduplica por tema.
- **PM: 1 blocker (R5, medida).** Corregido: el «why» va a 62ch, las columnas apiladas también y el timeline a 74ch.
- **También aplicado:**
  - el nivel en columna fija;
  - los hallazgos sin tarjetas;
  - «looks off» un paso más grande;
  - lo no leído de social en Still to check;
  - los gaps en dos estados;
  - Overview sin un conteo que no coincidía con la respuesta;
  - el timeline con `→ 07. social`;
  - `.tl` de Social sin choque de clases.
- **Deuda anotada:**
  - **Contrato:** los hallazgos del summary no traen su módulo, así que no tienen `→ nodo`; el demo no trae gist (`/signals` del mock).
  - **Paso 6 (jerga):** «Verified» y «FACT» son dos nombres para la misma marca.
  - **Atajo pendiente:** no hay tecla para «why».
