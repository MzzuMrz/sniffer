# 0005 · @solana/kit y Helius como RPC e indexer

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 1 del PRD ("¿Qué proveedor de RPC e
indexer y cuánto cuesta por caso armado?").

## Contexto

Lo que el backend necesita de la chain, y lo que dicen las formas relevadas en `research/shapes/`:

- Holders: `getTokenLargestAccounts` devuelve cuentas de token, no dueños, y como máximo 20. En el RPC
  público está deshabilitado (`x-ratelimit-method-limit: 0`). Para la distribución completa hace falta
  `getTokenAccounts` de Helius DAS (hasta 1.000 por llamada, paginado).
- Historial de una dirección: `getSignaturesForAddress` pagina de a 1.000 y de más nuevo a más viejo
  (encontrar el create de un token con mucho volumen son varias páginas: 7.915 firmas en el ejemplo
  relevado). Helius `getTransactionsForAddress` devuelve transacciones completas paginadas.
- Fondeo y etiquetas: Helius Wallet API (`funded-by`, `identity`, `batch-identity`), beta y solo en
  planes pagos.
- Vigilancia: webhooks de Helius (100 créditos por crear o editar uno).
- Transacciones de pump.fun versión 1: `getTransaction` con `maxSupportedTransactionVersion: 0`
  falla con `-32015`; hay que pedir versión 1.

Alternativas: Triton o QuickNode como RPC (no tienen la Wallet API ni DAS equivalentes en las formas
relevadas), o un indexer propio (Geyser), que es otro proyecto.

## Decisión

- Cliente: `@solana/kit` para RPC tipado, decodificación de cuentas y tipos `Address` y `Signature`.
- Proveedor: Helius (RPC, DAS, Wallet API, webhooks). Toda llamada pasa por un adaptador
  `ChainSource` propio con su `source` y `read_at`; ningún módulo llama a Helius directo, para poder
  cambiar de proveedor por fuente.
- Las respuestas de beta (Wallet API) se validan con Zod al entrar. Si la forma cambia, la lectura
  falla con un Gap `source_unavailable`, no con datos mal interpretados.
- `funded-by` solo da la primera transferencia de SOL entrante; el trace completo sale de
  `getTransactionsForAddress` (ADR 0012).

**Costo por caso: no verificado.** No hay mediciones; los precios de créditos no están en las formas
relevadas. Se mide en la etapa 6 armando GRAIN-equivalentes reales: llamadas por módulo × créditos por
llamada, con el límite por proveedor del ADR 0003 contando las llamadas. El resultado se agrega a este
ADR como anexo o en uno nuevo.

## Consecuencias

- Dependencia de un proveedor con APIs beta. El adaptador y la validación lo acotan.
- Plan pago de Helius desde la etapa 6.
- La pregunta 1 queda respondida en el proveedor y abierta en el costo.
