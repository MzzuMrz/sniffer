# 0011 · Auth con email y cookie de sesión

Fecha: 2026-11-12 · Estado: **reemplazada por el ADR 0022** (wallet primero, sin email en la v1) · Responde la pregunta 7 del PRD ("¿Auth con email, con wallet o
las dos?").

## Contexto

Los usuarios del PRD son investigadores, periodistas y traders cautos: no todos tienen wallet, y el
producto promete "sin conectar wallet". Casos, notas, watches y alertas son por usuario; el mock no
tiene ningún concepto de usuario (`inventory.md`). El stream de estado usa `EventSource`, que no manda
headers propios (ADR 0006). Los docs técnicos del front usan `credentials: "include"`.

## Decisión

- v1: email con enlace mágico (un solo uso, 15 minutos). Sin contraseñas.
- Sesión en cookie `HttpOnly`, `Secure`, `SameSite=Lax`, con id de sesión opaco guardado en Postgres
  (se puede revocar). Sin JWT en el cliente.
- Wallet (Sign-In With Solana, firma de un mensaje, nunca de una transacción) queda para después de
  la v1, como segundo método vinculado a la misma cuenta.
- Errores nuevos del contrato: `unauthenticated`, `forbidden`, `rate_limited`. Van a
  `contract-changes.md` al implementar la etapa 9.
- `GET /cases/{id}/share` no pide sesión: lleva un token de share revocable en la URL (pendiente de
  confirmar con Thiago, ver "Para Thiago").

## Consecuencias

- Hace falta un proveedor de email transaccional (se elige en la etapa 9).
- Cookies implican protección CSRF en los POST/DELETE (token de doble envío).
