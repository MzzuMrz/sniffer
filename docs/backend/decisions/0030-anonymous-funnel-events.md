# 0030 · Eventos anónimos del embudo

Fecha: 2026-11-17 · Estado: aceptada (autoridad técnica, 2026-11-17).

## Contexto

La auditoría de producto del 2026-11-17 (`research/auditoria-producto-2026-11-17.md`) no pudo medir el
embudo: no hay analítica. Sin números no se sabe dónde se va la gente (gate, wallet, espera, cupo) ni se
pueden seguir los objetivos de éxito del PRD. Las opciones eran un tercero (Plausible, PostHog) o eventos
propios. La autoridad técnica eligió eventos propios: los datos de uso no salen a otro servicio, no hacen
falta cookies nuevas ni un banner de consentimiento, y la forma de cada evento la controla el contrato.

## Decisión

- **Ruta `POST /events`** (contract-changes.md C32). Lleva un `visit` (id al azar que la página genera por
  carga y guarda solo en memoria), el `mode` (`demo` o `live`) y de 1 a 20 eventos.
- **Lista cerrada de nombres.** `gate_viewed`, `example_opened`, `contract_submitted`, `case_requested`,
  `case_opened`, `case_built`, `wallet_prompted`, `wallet_signed`, `wallet_failed`, `module_opened`,
  `signal_opened`, `share_opened`, `link_copied`, `pdf_exported`, `watch_added`, `rebuild_requested`,
  `recent_case_opened` y `error_shown`. Un nombre fuera de la lista se rechaza, y la base lo vuelve a
  chequear (CHECK).
- **Props chicas.** Hasta 6 claves (`a-z` y `_`), con valores de texto de hasta 64 caracteres, números
  finitos o booleanos. Nada anidado.
- **Qué se guarda.** Tabla `events`: `id`, `at` (hora del servidor), `name`, `visit`, `mode` y `props`.
- **Qué no se guarda.** Ni IP, ni user agent, ni sesión, ni wallet, ni id de caso, ni mint. La web no manda
  direcciones ni ids de caso en `props`.
- **Sin sesión.** La ruta está en `COOKIELESS_WRITES` (`http/session.ts`): no lee ni crea sesión, no pone
  cookie y no pide token CSRF. Sí pasa por el límite por IP y por la guardia de origen. Un cuerpo de más
  de 16 KB se rechaza antes de leerse.
- **`text/plain`.** Se acepta además de JSON, porque `navigator.sendBeacon` lo manda así al cerrar la página.
- **Retención.** `EVENTS_RETENTION_DAYS`, 90 días por defecto; los purga la misma tarea que los raws.
- **Lectura.** Solo el admin: `GET /internal/events/funnel?days=N` (de 1 a 90, 7 por defecto), con
  `INTERNAL_DIAGNOSTICS` y `ADMIN_TOKEN`, igual que los diagnósticos. Devuelve eventos y visitas distintas
  por paso.

## Consecuencias

- El embudo se mide sin terceros y sin identificar a nadie. Una visita no se puede seguir entre cargas de
  página: es a propósito, y alcanza para ver dónde se corta el recorrido.
- Cualquiera puede escribir eventos falsos. La lista cerrada, el tamaño y el límite por IP acotan el daño,
  pero los números son una señal, no una cifra auditada.
- Sumar un paso cambia la lista del contrato y la CHECK de la base (una migración nueva).
- Tests: `api/src/http/events.test.ts` y `api/test/adversarial/events-flood.test.ts`.
