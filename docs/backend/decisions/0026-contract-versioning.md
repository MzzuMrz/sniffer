# 0026 · Contrato versionado: OpenAPI generado y chequeo de cambios rompientes

Fecha: 2026-11-13 · Estado: propuesta

## Contexto

El contrato vive en `api/src/contract` (Zod) y el front lo consume a través del mock y de
`api/clients/http-api.js`. Con usuarios reales, un cambio que rompe al front no puede llegar sin aviso.

## Decisión

- `api/openapi/openapi.json` (OpenAPI 3.1) se genera del contrato (`pnpm openapi`): cada ruta del mock y
  del servidor real, su cuerpo, su sobre de éxito y una respuesta de error por status con los códigos que
  puede llevar. Lo único escrito a mano es dónde vive cada ruta (método, path, parámetros, cuerpo).
- `CONTRACT_VERSION` (`api/src/contract/version.ts`, semver) es su versión. Las versiones publicadas al
  front quedan en `api/openapi/published/<versión>.json` (`pnpm openapi:publish`). La primera es 1.0.0.
- `pnpm openapi:check`, parte de `pnpm verify` y por lo tanto de CI, falla si el documento commiteado no
  es el que genera el contrato, si el contrato cambió sin subir la versión, o si hay un cambio rompiente
  sin subir la mayor.
- Rompiente: en una respuesta, un campo que desaparece o que puede faltar, un tipo que se ensancha, un
  valor nuevo en un conjunto cerrado o una forma nueva en una unión; en un pedido, un campo nuevo
  obligatorio, un tipo o valor que deja de aceptarse; una ruta o un status de éxito que desaparece.
  Los códigos de error son un conjunto abierto (`x-extensible-enum`): uno nuevo es aditivo, porque el
  front muestra `error.message` para cualquier código. No se detecta un patrón, formato o rango más
  estricto.
- `docs/backend/api-changelog.md` registra cada versión para Thiago.

## Consecuencias

- Un cambio aditivo pide subir la menor y publicar; uno rompiente, la mayor y avisar.
- Probado en CI: la rama `api/test-breaking-change` quita un campo de una respuesta, regenera el
  documento y sube solo la menor; los tests pasan y `openapi:check` frena el pipeline (`progress.md`,
  sesión de producción).
