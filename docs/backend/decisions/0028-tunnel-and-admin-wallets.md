# 0028 · Publicación por túnel de Cloudflare y wallets admin

Fecha: 2026-11-16 · Estado: aceptada (pedido de la autoridad técnica del proyecto).

## Contexto

Hace falta probar contratos reales en una URL pública, antes de tener dominio y servidor (ADR 0025), con
una cuenta que no choque con los límites pensados para visitantes, y sin abrir la puerta a gastar la key
de Helius sin freno.

## Decisión

- **Túnel rápido de Cloudflare** (`deploy/tunnel/`, `pnpm tunnel`): sin cuenta, URL al azar que cambia en
  cada arranque. Postgres, Redis, la API (imagen de `api/Dockerfile`), nginx con la web y `/api` en un solo
  origen, y `cloudflared`. Nada de esto reemplaza el deploy de OpenShift.
- **Wallets admin** (`ADMIN_WALLETS`): entran con la misma firma de mensaje que cualquiera (ADR 0022) y no
  pasan por el cupo gratis, el chequeo de historial, los límites por usuario y por minuto, ni la espera
  entre rearmados. **El tope diario global de créditos sigue valiendo para ellas**: si una sesión se filtra
  o algo se descontrola, la key no se vacía.
- **Visitantes**: las reglas de la semana gratis (ADR 0023), sin cambios.
- **Para una URL que cambia**: `AUTH_DOMAIN=auto` (el mensaje de la wallet nombra el host del pedido) y la
  guardia de origen acepta escrituras del mismo origen que el host del pedido, además de `CORS_ORIGINS`. Una
  página de otro sitio sigue rechazada, y el token CSRF sigue exigido.

## Consecuencias

- Cualquiera con la URL entra; se apaga con `pnpm tunnel:stop`.
- Sin contrato nuevo: ningún campo ni error cambia (OpenAPI 1.2.0 sigue).
- Tests: `api/src/http/admin.test.ts` (admin sin cupo, sin historial, sin límite por minuto, sin espera;
  visitantes con sus reglas; mismo origen aceptado y otro sitio rechazado; mensaje con el host).
