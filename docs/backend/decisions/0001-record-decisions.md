# 0001 · Registrar las decisiones de arquitectura

Fecha: 2026-11-12 · Estado: aceptada

## Contexto

El backend arranca de cero y se construye en sesiones separadas, que no comparten memoria entre sí.
El PRD deja nueve preguntas abiertas para backend (proveedor de RPC, base de datos, auth, polling o
SSE, entre otras) y el contrato del front deja varias cosas sin definir (`docs/backend/inventory.md`).
Si la respuesta a cada una queda solo en el código o en una conversación, la próxima sesión la vuelve
a discutir o la contradice.

## Decisión

Cada decisión de arquitectura del backend se escribe como un ADR en `docs/backend/decisions/`.

- Un archivo por decisión: `NNNN-titulo-en-kebab-case.md`, numerado en orden.
- Tres secciones: contexto, decisión, consecuencias. Corto: una pantalla.
- Encabezado con fecha y estado (`propuesta`, `aceptada`, `reemplazada por NNNN`).
- Un ADR aceptado no se reescribe. Si la decisión cambia, se escribe uno nuevo y el viejo se marca
  como reemplazado.
- Va a un ADR lo que cuesta revertir o condiciona al resto: framework, base de datos, proveedores,
  auth, forma de los jobs, cómo se resuelve un punto que el contrato no define.

## Consecuencias

- Una sesión nueva lee `docs/backend/decisions/` y sabe qué está decidido y por qué.
- Cerrar una pregunta abierta del PRD requiere un ADR; Thiago puede tildarla en el PRD citándolo.
- Cuesta unos minutos por decisión. Las decisiones chicas y reversibles no llevan ADR.
