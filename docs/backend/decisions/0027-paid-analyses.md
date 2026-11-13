# 0027 · Análisis pagos con verificación onchain

Fecha: 2026-11-13 · Estado: **propuesta**. Es un documento de opciones: cada punto trae sus opciones con
lo que cuestan, y la recomendación va aparte, al final. No hay código de pagos; el contrato que
implicaría está en `contract-changes.md` (C24, sin aprobar).

## Contexto

`docs/tokenomics.md` §2 fija 20 USD por análisis nuevo o rebuild, en SOL al precio del momento o en
USDC, o 10 USD en $THREAD; reabrir un caso analizado es gratis. El backend no custodia fondos ni firma
transacciones de nadie. Hoy, pasada la semana gratis (ADR 0023), un mint nuevo responde
`quota_exhausted` para siempre.

Tres revisiones (producto, diseño técnico y riesgo, 2026-11-13) encontraron dos caminos para analizar
sin pago, ya cerrados en `api/hardening-2`: el watch de clusters sobre cualquier mint, y dos rebuilds
encolados a la vez. Cifras que pesan acá: un caso cuesta unos 609 créditos de Helius (p50, fase 2), del
orden de 0,003 USD; con X encendido, entre 0,24 y 0,52 USD según el documento (`research/cost-case-0142.md`,
`open-decisions.md`).

## 1. Monedas

| Opción | Costo |
| --- | --- |
| a. Solo USDC | Lo más simple: 20 USDC exactos, sin precio externo. Deja afuera a quien tiene solo SOL. |
| b. USDC y SOL | SOL necesita un precio del momento (Pyth SOL/USD leído onchain, 1 crédito) y una cotización que venza rápido. Hay que revisar los términos de la fuente de precio antes de habilitarla (regla de hardening B15). |
| c. USDC, SOL y $THREAD | $THREAD no existe todavía. El TWAP de 30 min necesita un pool con liquidez y guardar muestras propias (una lectura por minuto, ~43.000 créditos al mes, tabla nueva en Postgres). Cobrar en el token propio con recompra y premios pide consulta legal. |

## 2. Cómo se identifica el pago

| Opción | Costo |
| --- | --- |
| a. Referencia tipo Solana Pay: una clave pública al azar por cotización, incluida como cuenta de solo lectura en la transferencia | Se busca con `getSignaturesForAddress(referencia)` aunque el cliente pierda la firma. El backend no guarda ninguna clave privada. El cliente tiene que armar la transacción con esa cuenta (las wallets que soportan URLs `solana:` lo hacen). |
| b. Memo con el id de la cotización | Más fácil de armar, pero no se puede buscar: sin la firma del cliente, el pago no se encuentra. |
| c. Una dirección distinta por pago | Identificación trivial, pero después hay que mover esos fondos a la treasury: eso es firmar y custodiar. Descartada por la regla del proyecto. |

## 3. Nivel de confirmación

| Opción | Costo |
| --- | --- |
| a. `finalized` | No se revierte. Suma unos 13 s antes de entrar a la cola (de memoria, no medido), poco contra los ~15 s de un caso (p50, fase 3). |
| b. `confirmed` | Alrededor de 1 s, pero en teoría puede revertirse: habría que volver a verificar más tarde o aceptar el riesgo. |

## 4. Cómo se verifica

| Opción | Costo |
| --- | --- |
| a. Diferencia de saldos de la treasury en la transacción (SOL: `pre/postBalances`; USDC: `pre/postTokenBalances` con dueño la treasury y el mint de USDC) | Cubre transferencias anidadas y comisiones de token-2022; mide lo que llegó, no lo que se dijo. Un poco más de lógica. |
| b. Leer la instrucción de transferencia | Más simple, pero se engaña con instrucciones anidadas o con un token que cobra comisión. |

En las dos: transacción sin error, la referencia entre sus cuentas, `blockTime` antes del vencimiento,
firma y cotización únicas en Postgres, y el pago registrado en la misma transacción que encola el build,
bajo el lock de admisión.

## 5. Cotización: dónde va y cuánto dura

| Opción | Costo |
| --- | --- |
| a. Dentro del error `payment_required` de `POST /cases` (campo opcional `quote`) | Un pedido, una respuesta con todo. Cambia la forma del objeto `error` (campo opcional nuevo). |
| b. Ruta aparte `POST /quotes` | No toca el error; el front hace un pedido más. |

Vencimiento: 2 minutos (SOL se mueve; USDC podría durar más). Más largo, más riesgo de precio en SOL.

## 6. Qué se cobra

| Opción | Costo |
| --- | --- |
| a. Lo que dice la tokenomics: mint nuevo fuera del cupo y todo rebuild; reabrir gratis | Simple. El primero que paga le arma el caso a todos (el informe del auditor lo marca); nadie quiere ser el primero. |
| b. Lo anterior, y el caso pago queda privado para quien pagó durante un tiempo | Da motivo para pagar y reduce la filtración de quién investiga qué. Toca la vista compartida, los ids y el front. |
| c. Análisis gratis con cupo, y se cobra rebuild, vigilancia o privacidad | Cambia el modelo de la tokenomics. |

## 7. Si el análisis pago falla, o el pago no sirve

| Opción | Costo |
| --- | --- |
| a. Rebuild gratis para la wallet que pagó si algún módulo termina `failed`; pagos tardíos o sin análisis quedan registrados para reembolso manual desde la multisig | El backend nunca devuelve fondos. Hace falta alguien que procese reembolsos. |
| b. Reembolso manual siempre que no haya análisis útil | Más justo, más trabajo manual, y hay que definir "útil". |
| c. Sin reintegro | Lo más simple; un caso fallido cobrado es un reclamo seguro. |

## 8. Registro y reparto

Cada pago guarda la firma, el pagador, la moneda, el monto crudo, su valor en USD y el precio usado. El
reparto puede registrarse en centavos con los porcentajes de `docs/tokenomics.md` §3 (30 % buybacks y
holder rewards, 50 % operación, 20 % research rewards) o no registrarse hasta que los socios cierren el
reparto (la card 7/8 publica otros números). El backend no mueve fondos en ningún caso.

## 9. Costo de verificar

| Opción | Costo |
| --- | --- |
| a. Presupuesto propio para las lecturas de pagos, fuera de `DAILY_CREDIT_CAP` | Un flood de armados no impide pagar. Un número más que configurar. |
| b. Dentro del tope diario | Simple, pero si el tope se gasta nadie puede pagar. |

## Recomendación

Separada de las opciones, para que se pueda decidir distinto:

1. USDC y SOL (1b), con SOL detrás de `SOL_PAYMENTS_ENABLED` hasta revisar los términos de Pyth; $THREAD
   en un ADR posterior, después de la consulta legal.
2. Referencia tipo Solana Pay (2a). 3. `finalized` (3a). 4. Diferencia de saldos (4a).
5. Cotización dentro del error (5a), como pidió la autoridad técnica; vencimiento de 2 minutos.
6. Lo de la tokenomics (6a) para empezar, y decidir la privacidad del caso (6b) antes de cobrar, porque
   cambia el diseño.
7. Rebuild gratis y reembolso manual registrado (7a). 8. Registrar el reparto de la tokenomics, marcado
   como provisorio. 9. Presupuesto propio para verificar (9a).

## Consecuencias, si se acepta

- Ninguna clave privada en el código ni en la configuración (un test lo busca).
- El front necesita el botón de pago (armar la transferencia con la wallet a partir de la URL `solana:`).
- Queda abierto: la privacidad del caso pago y quién procesa los reembolsos.
