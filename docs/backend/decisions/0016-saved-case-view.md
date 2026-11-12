# 0016 · Vista guardada del caso: nombres y posiciones del mapa

Fecha: 2026-11-12 · Estado: propuesta · Relacionado con C08 de `contract-changes.md` y con el ADR 0014.

## Contexto

El mapa de holders del contrato nombra los nodos con claves (`subj`, `w2`, `funder`), los ubica con
`x`/`y` en un lienzo de 760 × 460, marca una wallet como "(subject)" y nombra los links (`f-subj`,
`w2-w4`). Nada de eso sale de la chain: es lo que eligió quien armó el caso. Si el motor lo inventara,
los ids de link cambiarían de un armado a otro y los links de las notas, las alertas y los shares se
romperían. Al reconstruir GRAIN desde hechos, el motor decide qué links existen y con qué evidencia,
pero no puede derivar que el link del funder a 9cTe se llama `f-subj`.

## Decisión

- Cada caso tiene una `CaseView` (`api/src/domain/view.ts`): wallets en foco, por cada nodo su
  dirección, clave y posición, y por cada link sus dos extremos y su id. Es estado de presentación del
  caso, como las notas, y se guarda con el caso.
- El motor no la lee. Los presenters la usan para nombrar y ubicar lo que el motor produjo. Un link del
  motor que la vista no nombra se muestra con su id `L-xx`; un nodo sin clave, con su dirección corta;
  un nodo sin posición, con un layout determinista (mismo grafo, mismas posiciones).
- Un link que la vista nombra y el motor ya no produce no se muestra: la vista no crea links.
- La del caso 0142 está en `api/src/domain/fixtures/grain-view.ts`, con las claves, posiciones y nombres
  de `data.js`.

## Consecuencias

- Los ids que el front ya usa (`f-subj`, `w2-w4`, `b7-c22`) se mantienen entre armados, y las notas y
  alertas que los citan siguen funcionando.
- Un caso nuevo arranca sin vista: claves por dirección corta, ids `L-xx` y layout determinista. Si se
  acepta C08, ese layout es el del backend; el usuario podrá mover nodos y renombrar cuando haya
  edición de la vista (fuera de la v1).
- La vista no puede cambiar evidencia, niveles ni grupos: si el motor deja de producir un link, la vista
  no lo sostiene.
