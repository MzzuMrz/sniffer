# 0015 · oxlint como linter

Fecha: 2026-11-12 · Estado: aceptada

## Contexto

`pnpm verify` tiene que correr lint. El proyecto usa TypeScript 7, que ya no expone la API de
JavaScript del compilador (`require("typescript").createSourceFile` no existe), y typescript-eslint
depende de esa API para parsear TypeScript: con ESLint no hay forma de lintear el código sin bajar a
TypeScript 5.

## Decisión

oxlint (`oxlint --deny-warnings src clients`), con la configuración en `api/.oxlintrc.json`:

- categoría `correctness` como error, más reglas puntuales: sin `any`, sin `@ts-ignore`, sin `!`, sin
  tests salteados ni enfocados (`.skip`, `.only`), `eqeqeq`, `prefer-const`;
- `clients/` se lintea como código de navegador.

Tres reglas del plugin de Vitest quedan apagadas porque chocan con el estilo de los tests de contrato
que ya existían y no con un error: `valid-expect` (Vitest acepta un mensaje como segundo argumento de
`expect`), `expect-expect` (esos tests afirman con `parseOrFail`, que tira) y `no-conditional-expect`
(recorren el fixture).

## Consecuencias

- Lint en milisegundos y sin depender del compilador.
- No hay reglas que necesiten tipos (por ejemplo, promesas sin `await`); el typecheck estricto cubre
  parte de eso. Si typescript-eslint soporta TypeScript 7, se revisa.
