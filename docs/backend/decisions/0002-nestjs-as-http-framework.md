# 0002 · NestJS como framework HTTP

Fecha: 2026-11-12 · Estado: aceptada (2026-11-12, al construir la API demo por pedido explícito)

## Contexto

`api/CLAUDE.md` deja la elección de framework para un ADR. El backend tiene una API REST con un sobre
común, un stream de estado (ADR 0006), nueve jobs de módulo que corren aparte (ADR 0003) y un proceso
de vigilancia. Todo comparte el dominio, los repositorios y los schemas del contrato
(`api/src/contract/`, Zod). Las sesiones de trabajo no comparten memoria: la estructura tiene que ser
obvia para la próxima.

Alternativas consideradas: Fastify solo (más liviano, sin estructura de módulos ni inyección) y Hono
(pensado para edge; acá hay jobs largos y conexiones a Postgres y Redis).

## Decisión

NestJS sobre el adaptador de Fastify.

- Un módulo de Nest por área: `cases`, `modules` (presenters), `evidence`, `notes`, `snapshots`,
  `watches`, `alerts`, `stream`. Los jobs (`@nestjs/bullmq`) viven en el mismo repo y se levantan
  como otro proceso desde el mismo código.
- Validación con los schemas Zod del contrato, en un pipe propio. No se usan `class-validator` ni
  DTOs con decoradores: habría dos fuentes de verdad para la misma forma.
- El sobre `{ ok, data, error, meta }` lo arma un interceptor; los errores tipados, un filtro. Ningún
  controller arma el sobre a mano.
- El dominio (`api/src/domain/`) no importa nada de Nest: se testea sin levantar la app.

## Consecuencias

- Inyección de dependencias para cambiar fuentes reales por fakes en los tests de integración.
- Nest suma peso y decoradores; se limita a la capa HTTP y de jobs. Si estorba, el dominio se puede
  mover a otro framework sin reescribirlo.
- `api/CLAUDE.md` dice "nada de NestJS por ahora": cuando este ADR se acepte, esa línea se actualiza.

## Al implementarla

- Los controllers inyectan con `@Inject(token)` explícito: el proyecto compila sin
  `emitDecoratorMetadata` y Vitest no emite metadata de tipos.
- El sobre y el control contra el contrato no los hace un interceptor sino `send()` en
  `src/http/controllers.ts`, que pasa por `checkAnswer` (`src/http/envelope.ts`): cada handler devuelve
  un `RouteResult` y nada sale sin validar. El filtro de excepciones sigue siendo global.
- Los jobs no usan `@nestjs/bullmq`: los workers son BullMQ directo sobre el mismo `Runtime`
  (`src/runtime.ts`), que el proceso HTTP recibe como provider.
