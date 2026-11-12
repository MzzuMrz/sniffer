# 0013 · Identidad de la evidencia: hash global y alias por caso

Fecha: 2026-11-12 · Estado: propuesta

## Contexto

El contrato cita evidencia con alias cortos (`E-04`, `S-01`) que el usuario copia en citas ("E-04 ·
2026-03-12 17:05 UTC · … · case 0142"). `inventory.md` deja abierto si son por caso o globales y qué
pasa después de `E-99`. La misma transacción puede ser evidencia en muchos casos, y un caso se rearma
muchas veces.

## Decisión

- Cada Evidence tiene una clave interna `sha256:<hex>` calculada de lo que es, no de cuándo se leyó:
  `tx:` + firmas ordenadas, `account:` + dirección + slot, `social:` + URL de la captura. Es global:
  una transacción es una sola fila en toda la base.
- `CaseEvidence` le da un alias por caso: `E-` para `tx` y `account`, `S-` para `social`, con dos
  dígitos como mínimo (`E-100` después de `E-99`).
- Un alias, una vez asignado, no cambia ni se reusa, aunque el caso se rearme o la evidencia deje de
  citarse. Las citas que el usuario copió siguen siendo válidas.
- En el primer armado, los alias se asignan en orden cronológico (`at`, después slot y posición en el
  bloque). Después, en orden de llegada.

## Consecuencias

- Los alias de un caso pueden tener huecos después de un rearmado. Es preferible a renumerar.
- Comparar casos por evidencia compartida es un join sobre `key`.
- El regex del contrato (`^[ES]-\d{2,}$`) ya admite tres dígitos o más.
