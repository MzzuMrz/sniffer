# Prompt para Maruzza · señales del caso

Hola Mati. Thiago rediseñó la vista del caso: sin tour, más simple, y en vez de 9 módulos lo primero que
ve el usuario es una lista de señales en lenguaje simple, agrupadas en "look off / look fine / can't check",
más un bubblemap y una timeline. Mockup de referencia: `web/mockups/case-simple.html` (variante 3, "Tabs").
El front ya lo arma derivando de los módulos que existen, pero el texto sale técnico. Necesitamos que la
API devuelva las señales ya armadas, con textos que cambian según el token.

Además, un amigo de Thiago pidió detectar launches "bundleados" (por ejemplo con Proxima, proxima.tools).
Hicimos una investigación y está en `docs/signals/research/` (informe + notas con fuentes). La sección 7
trae las señales que salen de ahí.

## 1. Qué pedimos (cambio aditivo, propuesta C26)

Escribilo primero en `docs/backend/contract-changes.md` como siempre. Thiago lo aprueba con este mensaje.

Ruta nueva `GET /cases/{id}/signals` (o un módulo `signals` con el mismo esquema que los demás), con el
sobre de siempre y `meta.read_at`:

```json
{
  "gist": "One wallet paid the creator and three early buyers. Those buyers hold almost a fifth of the supply, and the creator has dumped two of its last three tokens.",
  "counts": { "off": 7, "ok": 4, "na": 2 },
  "complete": true,
  "items": [
    {
      "id": "shared-funder",
      "kind": "off",
      "title": "One wallet paid the creator and three early buyers",
      "why": "5Lf1…a9F3 sent the creator 24 SOL 18 minutes before launch, then paid three fresh wallets within four minutes of it.",
      "level": "fact",
      "ev": ["E-03", "E-05", "E-06", "E-07"],
      "module": "funding"
    }
  ],
  "more": 0
}
```

- `kind`: `off` (llama la atención), `ok` (da tranquilidad), `na` (no se pudo ver o verificar).
- `title`: ≤ 70 caracteres. `why`: 1 o 2 oraciones con el dato concreto.
- `level`: el de siempre (`fact | indication | hypothesis | weak`). `module`: a dónde lleva "go deeper".
- `complete`: `false` mientras algún módulo del que depende una señal sigue `queued` o `building`.
- `more`: cuántas señales quedaron afuera por el tope (ver casos extremos).
- Orden: `off`, `ok`, `na`. Dentro de cada grupo, por `priority` de la regla y después por `id`, así el orden
  es estable entre lecturas.
- El caso 0142 tiene que devolver exactamente las 13 señales del mockup (están en el array `SIGNALS` de
  `web/mockups/case-simple.html`). Sumalas al fixture de demo y a los tests de GRAIN.

## 2. Cómo se generan los textos

Cada señal es **una regla del motor** con condición, datos y plantilla. El texto nunca se escribe a mano
por token: sale de los hechos que el motor ya calcula, así que cambia solo según el caso.

```ts
export const sharedFunder: SignalRule = {
  id: "shared-funder",
  kind: "off",
  priority: 10,
  module: "funding",
  when: f => f.funderPaidCreatorBeforeLaunch && f.fundedEarlyBuyers.length >= 2 && !f.funderIsService,
  level: f => (f.allFundingByTx ? "fact" : "indication"),
  title: f => `One wallet paid the creator and ${count(f.fundedEarlyBuyers.length)} early buyers`,
  why: f => `${addr(f.funder)} sent the creator ${sol(f.creatorFundingSol)} ${span(f.minutesBeforeLaunch)} before launch, ` +
            `then paid ${count(f.fundedEarlyBuyers.length)} fresh wallets within ${span(f.buyerFundingSpanMinutes)} of it.`,
  ev: f => [f.creatorFundingTx, ...f.buyerFundingTxs],
  short: f => `one wallet paid the creator and ${count(f.fundedEarlyBuyers.length)} early buyers`, // para el gist
};
```

Helpers compartidos (un solo archivo, con tests propios):

- `count(n)`: "one" a "nine" en palabras, de 10 en adelante en número; singular o plural en el sustantivo.
- `span(min)`: "under a minute", "4 minutes", "2 hours", "3 days".
- `share(pct)`: el número siempre, y la frase solo si es cierta: 18.4% → "18.4%, almost a fifth"; 51% → "more than
  half"; < 0.1% → "under 0.1%". Nunca redondear para que suene mejor.
- `sol(x)`: 2 decimales hasta 1.000 SOL, sin decimales arriba de eso; "under 0.01 SOL" para polvo.
- `addr(a)`: siempre corta (`5Lf1…a9F3`). Si la wallet tiene etiqueta de servicio, la etiqueta y su fuente
  ("an exchange wallet, according to <proveedor>").
- `quote(s)`: todo texto de terceros (nombre, símbolo, posts, bio) entra entre comillas, recortado a 40
  caracteres y sin saltos de línea. Es la regla A3 que ya tenés.

**Gist:** las 2 o 3 señales `off` de mayor prioridad, unidas con sus frases `short` y conectores fijos
("and", ", and"). Casos especiales en la sección 4.

**Glosario fijo** (en una constante, testeado): deployer → "the creator", cluster → "linked wallets",
funder → "the wallet that paid…", LP burned → "the liquidity can't be pulled", mint authority revoked →
"nobody can mint more tokens", freeze authority revoked → "nobody can freeze your balance", metadata
immutable → "name, logo and links can't be changed", bundle → "bought together with the launch".
Sin ids de evidencia adentro del texto: viajan en `ev`.

**Sin LLM** para las señales: el texto tiene que ser determinista y testeable. Si después queremos pulir el
gist con un modelo, va detrás de un validador (mismos números, mismas direcciones, ninguna palabra
prohibida, si no, queda la plantilla). Fuera de alcance por ahora.

## 3. Catálogo inicial (completalo y corregí umbrales)

Los umbrales son **propuestos**. Usá los que ya tenés en `explain` / ADR 0016 donde existan, y anotá en el ADR
los que cambies. Las señales de bundles están aparte, en la sección 7.

| id | kind | se dispara si | contraria / nota |
|---|---|---|---|
| shared-funder | off | una wallet fondeó al creador antes del launch y a 2+ compradores tempranos | si el funder es un servicio, no se dispara (va a `funding-from-service`) |
| linked-share | off | wallets vinculadas (sin `weak`) suman ≥ 10% del supply | una señal por grupo, máx. 3 grupos; < 10%, no aparece |
| early-buys | off | el grupo compró ≥ 5% en los primeros 10 min | |
| value-back | off | el creador mandó tokens o SOL al funder después del launch | |
| creator-history | off | ≥ 2 lanzamientos previos con venta total < 24 h | "First token from this creator": no es `ok`, no aparece (ausencia de historia no es evidencia) |
| creator-holds | off | el creador conserva ≥ 5% | creador en 0% sin vender: no aparece |
| creator-sold-all | off | el creador vendió el 100% de su asignación | |
| deleted-post | off | un post capturado sobre el equipo o el dev fue borrado | |
| renamed-promoter | off | la cuenta vinculada promocionó otros tokens con otro username | |
| top10-share | off | top 10 (sin pool ni servicios etiquetados) ≥ 30% | |
| mint-authority | ok / off | revocada → ok "Nobody can mint more tokens"; activa → off "The creator can still mint more tokens" | |
| freeze-authority | ok / off | igual que mint | |
| metadata | ok / off | inmutable → ok; mutable → off "The creator can still change the name, logo and links" | |
| liquidity | ok / off / na | LP quemado → ok; LP en una wallet → off; sigue en la bonding curve → na "Still on pump.fun's curve: there is no pool yet" | sumar "the pool is thin" en `why` si un 2% de venta mueve ≥ 5% |
| transfer-fee | off | Token-2022 con fee o hook | sin extensiones: no aparece |
| funding-from-service | na | el rastro del funder termina en un exchange o bridge | nunca `off` (regla 3) |
| social-unread | na | X apagado, sin cuenta vinculada o archivos sin capturas en una ventana | |
| off-chain | na | siempre que no haya forma de verificar asignaciones fuera de la cadena | |

## 4. Casos extremos (que tengan test)

**Datos que faltan o están a medias**
- Módulo `building`: sus señales no aparecen, `complete: false`, y el gist dice "Still reading this token.
  What we found so far:". El front repregunta igual que con los módulos.
- Módulo `partial` o `failed`: las señales que dependían de él pasan a `na` con el motivo ("We couldn't read
  the holder list this time"), nunca desaparecen en silencio.
- Rastro cortado (bridge, exchange, límite de saltos): `na` con dónde se cortó, nunca `ok`.
- Proveedor de terceros caído (GoPlus, X, Wayback): `na` para lo que cubría, con el proveedor nombrado.
- Todo falló: `counts` en 0/0/N y gist "We couldn't read enough of this token to say anything. Try again in a few minutes."

**Tokens raros**
- Sin ninguna `off`: gist fijo "Nothing stood out in what we could read. Here is what we checked." Jamás
  "looks safe".
- Recién creado (< 10 min): `early-buys` y `linked-share` pueden cambiar; agregar en el gist "It launched N minutes ago, so this can change fast."
- Sigue en la bonding curve: `liquidity` = na, sin señales de pool.
- Muy viejo o con muchísimos holders: si la lectura de holders se corta en top N, `linked-share` dice "among the
  top N holders" y suma un `na` "We only read the largest N holders".
- Varios grupos vinculados: una señal por grupo hasta 3, ordenados por %; el resto en `more`.
- Un grupo con > 50%: `share()` dice "more than half", prioridad máxima.
- Creador con 100+ lanzamientos: `creator-history` agrega ("launched 140 tokens; sold everything within a
  day in 93% of them"), sin listar.
- El funder es el propio creador (misma wallet): no es "one wallet paid the creator"; la regla cambia a
  "The creator itself funded N early buyers".
- Evidencia contradictoria (dos lecturas que no cierran): baja a `hypothesis` y va a `na`, nunca a `off`.
- Mayhem Mode (desde 12/11/2025): las compras del agente de IA de pump.fun no cuentan como compradores
  tempranos ni como bundle. Sus wallets van en `address_labels`.

**Texto**
- Nombres o símbolos con palabras como "SAFE", "VERIFIED", "RUG" o con emojis: siempre por `quote()`, nunca como
  frase propia. Un token llamado "Verified by Threadline" no puede aparecer sin comillas.
- Ningún `title` pasa de 70 caracteres aunque los datos sean largos: si no entra, se recortan los huecos
  (direcciones, nombres), nunca el verbo.
- Política de lenguaje sobre el texto **ya renderizado** (con datos reales adentro): ni "scam", ni "rug", ni
  "insider", ni "safe", ni "common owner", ni nombres de herramientas de terceros como autoras ("made with
  Proxima"), salvo dentro de un `quote()` de terceros.
- Mismo caso y mismos hechos → mismo JSON byte a byte (test de snapshot con GRAIN y con 2 casos sintéticos).

**Tope**
- Máximo 15 ítems. Si hay más, se recortan primero los `ok`, después los `na`, y nunca un `off` con level
  `fact`. `more` dice cuántos quedaron afuera; el detalle sigue en los módulos.

## 5. Timeline (segundo pedido, menor prioridad)

Hoy la timeline sale de `social.timeline`. Estaría bueno un `GET /cases/{id}/timeline` que junte en orden los
eventos onchain (funding, create, buys, migración, ventas del creador, transfers) y los de social, con
`{ at, kind: "onchain" | "post" | "change", text, ev, deleted? }`, las mismas plantillas y el mismo glosario.
Tope de 30 eventos; el resto se agrupa ("12 smaller transfers between 03-15 and 04-02").

## 6. Para cerrar las secciones 1 a 5

- `CONTRACT_VERSION` minor (es aditivo), `pnpm openapi` y una entrada en `api-changelog.md`.
- ADR nuevo con el catálogo de reglas, los umbrales elegidos y por qué.
- Tests: uno por regla (se dispara / no se dispara / borde del umbral), los helpers, los casos extremos de
  arriba y el snapshot de GRAIN contra el mockup.
- `pnpm verify` en verde, y avisame cuando esté en una rama: el front deja de derivar y lee la ruta.

## 7. Launches bundleados (tercer pedido, después de 1 a 6)

Leé primero `docs/signals/research/detectar-bundles-proxima.md`: tiene el detalle, los umbrales y las fuentes.
Resumen de lo que importa para implementar:

- **Qué se puede probar y qué no.** Slot, orden de las tx en el bloque, firmantes, fee payer y transfers al tip
  account de Jito están en el ledger. Que varias tx viajaron en el mismo bundle de Jito **no** está en el ledger:
  `getBundleStatuses` solo acepta bundle IDs y no hay API documentada que busque por firma. Así que el texto dice
  "bought together with the launch, in the same block", nunca "Jito confirms a bundle".
- **Por qué no alcanza con el bloque 0.** Proxima arma launches en capas (las wallets que compran en el bloque
  del create no son las que se quedan con el supply), fondea vía exchanges y un swap sin KYC con 30+ minutos
  entre fondeos, y vende wallets envejecidas. Un "0% bundled" no significa nada; por eso hay señales `ok` que
  dicen qué se miró y señales `na` que dicen dónde se corta el rastro.
- **No se nombra a Proxima** ni a ninguna herramienta como autora. Hoy no hay forma onchain de atribuir un
  launch a una herramienta (ni fee wallet, ni program ID, ni memo públicos). Solo patrones.

### Señales nuevas

| id | kind | se dispara si | title (plantilla) | level |
|---|---|---|---|---|
| bundled-launch | off | en el slot del create, ≥ 2 compras de firmantes distintos en las posiciones i+1 a i+4 (o bundles encadenados del mismo slot), con ≥ 1 tip a un tip account de Jito en el grupo | "{n} wallets bought together with the launch, in the same block" | indication |
| cosigned-launch-buy | off | una wallet distinta del creador compra dentro de la tx del create, o varias compradoras firman la misma tx | "{n} wallets bought inside the transaction that created the token" | fact |
| dev-paid-buyer-fee | off | el fee payer de la compra de otra wallet es el creador (o su creator vault / fee-share) | "The creator paid the fee for {n} other wallets' buys" | fact |
| creator-funded-buyer | off | el primer SOL de una compradora temprana vino del creador en las 24 h previas | "{n} early buyers got their first SOL from the creator, {t} before launch" | fact |
| shared-funder | off | ≥ 3 compradoras de los primeros 3 slots con el mismo funder no etiquetado como servicio, a 1-3 hops | ya existe en la sección 3: sumá el caso de hops > 1 al `why` | indication |
| cex-funded-cluster | off | ≥ 5 compradoras tempranas con primer SOL desde hot wallets de exchange, en ≤ 48 h y montos dentro de ±15% | "{n} early buyers were funded from exchanges with similar amounts in the {h} hours before" | hypothesis |
| launch-group-supply | off | suma de supply de las wallets marcadas arriba ≥ 5% al launch; mostrar siempre inicial y actual | "Wallets linked to the launch bought {x}% of the supply and hold {y}% today" | fact |
| supply-rotation | off | wallets del grupo transfieren tokens a wallets nuevas, o venden mientras wallets frescas compran cantidades equivalentes en ≤ 5 min | "{n} launch wallets moved {x}% of the supply to {m} new wallets" | fact el transfer, hypothesis el vínculo vía mercado |
| coordinated-exit | off | ≥ 2 wallets del grupo mandan tokens a un mismo dumper que vende en la misma tx o dentro de 24 h | "{n} wallets sent tokens to one address that then sold" | indication |
| known-actor-relaunch | off | el creador o un funder ya figura en un caso previo con `bundled-launch` o `shared-funder` | "This address shows up in {n} earlier cases with a similar launch" | fact |
| stake-fee-leg | off | **experimental, detrás de un flag y oculta por defecto.** Stake account creada y retirada sin delegar, con valor ≈ 2,5% de una compra o venta adyacente | "A nearby transaction opened and emptied a stake account for about {x}% of the trade" | hypothesis |
| no-launch-block-buyers | ok | nadie más que el creador compró en el slot del create ni en los dos siguientes | "Nobody but the creator bought in the launch block or the two after" | fact |
| early-buyers-are-recurring-snipers | ok | las compras del bloque 0 son de wallets que compraron temprano en launches de ≥ 10 creadores distintos | "The {n} launch-block buyers are bots that snipe many tokens, not wallets tied to this one" | indication |
| no-funding-link-found | ok | no hay origen de fondos compartido entre las compradoras tempranas a {hops} saltos | "We found no shared source of funds among the {n} early buyers ({hops} hops)" | fact sobre la búsqueda; el `why` aclara que lo que pasa por un exchange no se puede seguir |
| bundle-membership-unverifiable | na | siempre que haya `bundled-launch` | "Jito doesn't publish which transactions traveled together" | |
| funding-stops-at-exchange | na | ≥ 1 compradora temprana fondeada desde un exchange | "{n} wallets were funded from an exchange; the trail ends there" | |
| history-too-large | na | la curva tiene más transacciones de las que se trajeron | "We couldn't rebuild the whole launch history" | |
| routed-buys | na | compras vía router donde el comprador no firma | "{n} buys went through a router, so we can't see who placed them" | |
| post-migration | na | el caso se abre después de la migración a PumpSwap y no se trajo la ventana del launch | "This token already moved to PumpSwap; we read the launch from history" | |

De dónde salen los umbrales: las 4 posiciones, de Bitquery (185 de 186 compras en esas posiciones estaban en el
bundle del launch). Los cortes de 5% y 20% de supply, del scorer open source opsec-bot (acá solo deciden si la
señal aparece, no la etiquetan). Los 1-3 hops con corte en servicios, del paper "Meme Coin Factories". El ±15% y
las 48 h son criterio nuestro, sin fuente validada: anotalo así en el ADR y calibrá con casos.

### Qué necesita el backend

- **Módulo `launch-forensics`** con cuatro queues de BullMQ:
  - `launch.window`: la curva con Helius `getTransactionsForAddress` (`sortOrder: "asc"`) hasta createSlot+N,
    y los bloques con `getBlock` para tener la posición de cada tx.
  - `launch.classify`: parser propio del IDL de pump.fun para `create`, `create_v2`, `buy`, `buy_exact_sol_in`
    y `sell`, sobre los dos token programs. Verificá el program ID: PumpSwap reusa los mismos sighashes.
  - `funding.trace`: Helius funded-by para el primer hop, raw RPC para los hops 2-3, con rate limit al RPS del plan.
  - `watchlist.event`: los webhooks de la sección siguiente.
- **Postgres:**
  - `launch_window_tx` (firma, slot, índice en el bloque, firmantes, fee payer, tip a Jito, compute budget).
  - `wallet_funding` como caché (address, funder, hop, monto, timestamp, label y fuente del label).
  - `address_labels` (exchange, sniper recurrente, agente de Mayhem, routers; con fuente y fecha). La de
    snipers recurrentes se alimenta sola a medida que se procesan casos y es la que más baja el ruido.
  - `watchlist` y `signals` (kind, level, inputs, txs de evidencia, versión de la regla).
- Los tip accounts de Jito se refrescan con `getTipAccounts`, no se hardcodean.
- **Costo estimado** (cuenta nuestra sobre la tarifa publicada de Helius, revalidar): un caso histórico entre
  2k y 15k créditos, menos de USD 0,10. Avisá si `getTransactionsForAddress` no está en nuestro plan.

### Cómo agarrar "el próximo"

Cuando un caso termina con `bundled-launch` o `shared-funder`, el front ofrece sumar a una watchlist el creador,
su creator vault y los funders que no son exchange. Cada dirección va a un webhook de Helius (100 créditos de
alta, 1 por evento). Dos disparadores:

1. Un funder vigilado manda SOL a varias wallets nuevas: se registra como evento de setup previo, sin publicar nada.
2. El creador o una wallet fondeada por un funder vigilado ejecuta un `create`: se arma un caso nuevo solo y se le
   adjunta `known-actor-relaunch`. El aviso habla de la dirección y del caso anterior, no de la persona.

Límite conocido: con funding vía exchange y wallets compradas no queda funder para vigilar. Vigilar todos los
launches (firehose por gRPC) queda para una fase dos.

### Preguntas para vos (contestalas en el ADR)

- ¿Qué plan de Helius tenemos y si incluye `getTransactionsForAddress`, con qué rate limit?
- ¿Etiquetas de exchange de Helius o de Solscan, y qué hacemos cuando discrepan?
- ¿Cómo armamos un set de casos etiquetados para calibrar? Idea: launches cuyos creadores admitieron usar un
  bundler, más el explorer de Jito como verificación puntual (su API no está documentada).
