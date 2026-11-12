# 0009 · Etiquetas de servicios y cómo se citan

Fecha: 2026-11-12 · Estado: propuesta · Responde la pregunta 4 del PRD ("¿De dónde salen las
etiquetas de servicios y cómo se citan?").

## Contexto

Regla 7: una etiqueta sin fuente no se persiste. Fuentes relevadas en `research/shapes/`:

- Helius Wallet API `identity` / `batch-identity`: `{ type, name, category, tags }`; 404 si no hay
  etiqueta; 403 en plan gratuito; beta. El batch no documenta cómo viene una dirección sin etiqueta.
- InsightX `labels`: `{ label, tags, smart_contract }`, con API key.
- Lo que se deduce de la chain: la PDA de la bonding curve y el pool que crea `migrate`.

## Decisión

- Tres orígenes, en este orden: deducción propia de la chain (`pump-program-pda`,
  `pump-migrate-instruction`, citando la transacción), Helius identity, InsightX labels.
- Se guardan **todas** las etiquetas de todas las fuentes (`WalletLabel`, una fila por fuente). Si se
  contradicen, se muestran las dos y se crea un Gap `conflicting_sources` (caso C). El motor no elige.
- Para las reglas, una dirección es "servicio" si alguna fuente la etiqueta con categoría exchange,
  bridge, pool, launchpad o programa. Ante la duda, el link queda `weak`: es el lado seguro.
- Cita en pantalla: "según Helius (identity), leído 2026-11-10". En el payload, `meta.sources` lleva el
  id de la fuente y C11 de `contract-changes.md` propone la fuente por etiqueta.
- Las etiquetas se cachean 7 días por dirección; cada lectura guarda su `read_at`.

## Consecuencias

- Mostrar dos etiquetas para una dirección es incómodo, pero es lo que la regla 7 pide.
- Etiquetas propias curadas a mano quedan fuera de la v1: si se agregan, son otra fuente con su id.
