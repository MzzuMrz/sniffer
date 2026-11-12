# 0007 · Detectar los eventos de pump.fun decodificando el programa

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 2 del PRD ("¿Cómo se detectan los eventos
de pump.fun: decodificando el programa o con un servicio que ya lo hace?").

## Contexto

Lo relevado en `research/shapes/`:

- El RPC no parsea las instrucciones de pump: llegan como `{ programId, accounts[], data }` en base58.
- El IDL oficial está publicado (`pump-fun/pump-public-docs`, `idl/pump.json`). Con él se decodificó
  la cuenta `BondingCurve` (PDA `["bonding-curve", mint]`): reservas, `complete`, `creator`.
- Hay variantes: `create` y `create_v2`, `migrate` y `migrate_v2` (discriminador `bbcb121fceedfe29`),
  cuentas viejas de 150 bytes y nuevas de 166. En algunos tokens `creator` es una PDA de
  holder-rewards, no una persona.
- La migración hace CPI a `create_pool` del AMM y quema todos los LP en la misma transacción.
- Helius tiene `parsed-events` que ya decodifica pump.fun, pero las formas relevadas están muy
  recortadas y sin garantía de cubrir las variantes.

## Decisión

Decodificar nosotros, con el IDL oficial versionado en el repo (con el commit de origen).

- Create: la transacción más vieja de la PDA de la bonding curve. El firmante y el campo `creator` se
  guardan los dos; si difieren, el deployer es el firmante y la diferencia queda en un Finding.
- Compras y ventas en la curva: instrucciones `buy`/`sell` (y sus `_v2`) que tocan la PDA.
- Migración: instrucción `migrate*` + CPI `create_pool` (da el pool) + burn de LP (da `lp_burned`).
- Una instrucción con discriminador desconocido no se adivina: Gap `check_failed` con el
  discriminador, y el módulo responde `partial`.
- Fixtures de test: las transacciones reales de `research/shapes/` (create v1, migrate v2) y una por
  variante que se agregue.
- `parsed-events` de Helius queda como contraste en tests, no como fuente.

## Consecuencias

- Cuando pump.fun cambie el programa, hay que actualizar el IDL; el Gap por discriminador desconocido
  hace que se note en vez de devolver datos mal leídos.
- No dependemos de un parser de terceros para el dato más citado del caso (el create).
