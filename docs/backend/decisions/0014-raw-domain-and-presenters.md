# 0014 · Dominio crudo debajo, presenters hacia el contrato

Fecha: 2026-11-12 · Estado: propuesta

## Contexto

El contrato es de pantalla: direcciones truncadas, fechas sin año, montos como texto, clases CSS y
coordenadas de un lienzo (`inventory.md`). Si el backend guardara eso, no podría verificar saldos,
ordenar por fecha, comparar snapshots ni cumplir las reglas 1, 5 y 7. Y el contrato no se puede
cambiar sin la aprobación de Thiago.

## Decisión

- El dominio (`domain-model.md`) guarda los datos crudos: direcciones y firmas completas, `Instant` en
  UTC, `Amount` con `raw` entero y `decimals`, `source` y `read_at` en todo.
- Un presenter por módulo (y uno por ruta que no es módulo) convierte dominio → payload del contrato.
  Es el único código que conoce los formatos de pantalla.
- Cada presenter devuelve su payload ya validado contra el schema Zod de `api/src/contract/`. Un
  presenter que produce algo fuera del contrato falla en los tests, no en producción.
- La prosa (`reason`, `caveat`, `text`) se genera con plantillas desde campos estructurados, en el
  presenter o en el constructor de la entidad, y pasa por el filtro de la regla 6.
- Los cambios aditivos (`contract-changes.md`) se implementan en los presenters cuando se aprueban; el
  dominio ya tiene los datos.

## Consecuencias

- Hay una capa más, con tests propios: dado un `CaseBuild` de dominio, el presenter produce el payload
  esperado. El primero es GRAIN sembrado en el dominio contra `web/js/data.js` (etapa 4).
- Cambiar el formato de pantalla no toca la base.
