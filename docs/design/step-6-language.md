# Paso 6 · El lenguaje

Rama `feat/ui-soul`, en la dirección C (`direction-c.md`).

## Qué cambió

- **La jerga dice lo que significa.** `web/src/lib/glossary.js` define, en una línea cada una, las palabras de un caso que un lector puede no conocer: mint, deployer, launchpad, bonding curve, liquidity, LP, market cap, holders, cluster, authority, CEX, snapshot y otras.
  - Donde la palabra rotula un valor (las filas clave-valor de los módulos), va como `<dfn>` con su definición en `title` y subrayado punteado.
  - La hoja `?` las lista todas, en «Words».
- **Las rutas de la API salen de la lectura.** El drawer del demo y el «why» de holders ya no muestran `GET /cases/…`. La ruta queda como `data-route` en el elemento, para los tests y para quien mire la red.
- **Una marca, un nombre.** Los bloques del summary se titulan con la palabra del nivel («Facts · 3», «Indications · 2», «Hypotheses · 2»), cualquiera sea el título que traiga el contrato. Se acabó «Verified» al lado de «FACT».
- **Changelog fechado** (caitsith, bokuwatetsuo). En el gate, «-=( RECENT UPDATES )=-» lista lo que cambió para quien lee casos, lo más nuevo primero, con la fecha en negrita y la línea colgando.

## Criterios

- **L1. Definiciones:** toda palabra del glosario que rotula un valor tiene su definición, y `?` las lista.
- **L2. Sin rutas:** ningún texto de la etapa contiene `GET /cases/`.
- **L3. Una marca, una palabra:** cada nivel se nombra con una sola palabra en todo el producto.
- **L4. Changelog:** el gate tiene un log de cambios fechado, lo más nuevo primero.
- **L5. Tests y build:** en verde.
