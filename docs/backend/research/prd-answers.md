# Respuestas a las preguntas abiertas del PRD

Thiago: estas son respuestas propuestas para las nueve "Preguntas abiertas para backend" de `docs/prd.md`. Salen de
una investigación hecha el 2026-11-12 sobre la documentación oficial de cada proveedor y de llamadas en vivo a
endpoints públicos, sin API keys. Cada respuesta dice qué está verificado y qué es una propuesta mía.

- **[V]**: verificado en documentación oficial o visto en una llamada en vivo.
- **[I]**: inferido o propuesto; es una decisión, no un dato.

Ninguna respuesta queda cerrada hasta que la tildes en el PRD. Las decisiones que se tomen van a ADR en
`docs/backend/decisions/`.

## Resumen

| # | Pregunta | Respuesta propuesta | ¿Lista para tildar? |
|---|---|---|---|
| 1 | Proveedor de RPC e indexer y costo por caso | Helius, plan Developer (49 USD por mes). Costo variable de un caso como el 0142: ~0,30 USD, casi todo X API | Sí |
| 2 | Cómo detectar los eventos de pump.fun | Decodificar el programa con su IDL oficial, que es público; Helius Parsed Events como atajo | Sí, con una prueba paga pendiente |
| 3 | Heurísticas de vínculo y umbrales | Tres tipos de vínculo, top 50 holders, ventana de timing de 10 minutos | No: los umbrales son producto |
| 4 | De dónde salen las etiquetas de servicios | Helius Wallet API (base de identidad de Orb) + PDAs de pump.fun calculadas por nosotros | Falta un mail a Helius |
| 5 | Cómo conseguir el historial social | API oficial de X + Wayback, sin scraping | **No: bloqueada por los términos de X** |
| 6 | Qué base de datos y dónde | Postgres con pg-boss como cola, en Supabase Pro o Neon | Sí |
| 7 | Auth con email, con wallet o las dos | Wallet (Sign In With Solana) primero, email con magic link después | Sí |
| 8 | Polling o SSE | Polling cada 2 s ahora; SSE más adelante si hace falta | Sí |
| 9 | Hasta cuántos saltos sigue el funding trace | 3 saltos, o menos si llega a un exchange o un bridge con etiqueta | No: el número es producto |

## 1. ¿Qué proveedor de RPC e indexer, y cuánto cuesta por caso armado?

**Propuesta [I]: Helius, plan Developer, con el RPC estándar de Solana como forma de acceso.** Costo variable de
armar el caso 0142 con datos reales: entre 0,24 y 0,32 USD, de los cuales Helius es entre 0,007 y 0,036 USD. El resto
es la X API. El desglose consulta por consulta está en `cost-case-0142.md`.

Por qué:

- Un solo proveedor cubre lo que pide el PRD: RPC, holders de un mint (DAS), historial de una wallet con filtros
  (`getTransactionsForAddress`), transferencias por wallet y mint (`getTransfersByAddress`), transacciones
  decodificadas (Parsed Events), etiquetas de exchanges y bridges (Wallet API) y webhooks para la vigilancia
  (https://www.helius.dev/docs/billing/credits.md) [V].
- El plan Developer cuesta 49 USD por mes con 10 M créditos, y el crédito extra 5 USD por millón
  (https://www.helius.dev/docs/billing/plans.md, https://www.helius.dev/docs/billing/additional-credits.md) [V]. Un
  caso del tamaño del 0142 usa entre 1.335 y 7.176 créditos.
- El plan Free no alcanza: la Wallet API (etiquetas y `funded-by`) devuelve 403
  (https://www.helius.dev/docs/wallet-api/overview.md) [V].
- El RPC público de Solana no sirve para producción: la doc oficial dice que "The public RPC endpoints are not
  intended for production applications" (fuente de solana.com/docs/references/clusters en
  https://github.com/solana-foundation/solana-com) [V], y en vivo bloquea `getTokenLargestAccounts` con 429 [V].
- No comparé Triton ni QuickNode; si querés una segunda opción para no depender de un solo proveedor, es lo próximo
  a investigar [NE].

Contra el fee de 20 USD de `docs/tokenomics.md`: el costo variable es menos del 2% del fee. La respuesta a la
pregunta de tokenomics ("¿El precio de 20 USD cierra con el costo real de RPC por análisis?") es sí, con mucho
margen. Lo que puede mover la cuenta no es el RPC sino X Enterprise y las licencias de datos de terceros (ver 5 y
`cost-case-0142.md`).

## 2. ¿Cómo se detectan los eventos de pump.fun?

**Propuesta [I]: decodificando el programa con su IDL oficial, que es público.** Helius Parsed Events sirve como
atajo para listar creates y trades, pero la fuente de verdad es nuestra decodificación.

Por qué:

- pump.fun publica sus IDL oficiales (bonding curve, PumpSwap y fees) en https://github.com/pump-fun/pump-public-docs
  [V], y un SDK en npm (`@pump-fun/pump-sdk` 4.3.1) [V]. Con eso se decodifican el create (`create` y `create_v2`),
  las compras y ventas (`TradeEvent`) y la migración (`CompletePumpAmmMigrationEvent`) directamente de las
  transacciones. Todo está documentado paso a paso en `onchain-primitives.md`.
- Hay dos generaciones de tokens: `create` (SPL Token con metadata Metaplex) y `create_v2` (Token-2022 con la
  metadata adentro del mint), que es la que se usa hoy (PUMP-README-2025-11 en pump-public-docs) [V]. El backend
  tiene que leer las dos.
- El firmante del create se lee de la instrucción, no de la bonding curve: en algunos tokens el `creator` de la
  curva es una cuenta de pump.fun, no una persona (`docs/HOLDER_REWARDS_README.md` en pump-public-docs) [V].
- La transacción de create se encuentra paginando la cuenta de la bonding curve, no el mint: en vivo fueron 1 y 8
  páginas, contra más de 45 páginas sin llegar al create paginando el mint (`notes/onchain.md`, sección 6) [V].
- No conviene depender de los tipos de Helius Enhanced Transactions: la lista publicada no tiene un tipo para la
  bonding curve de pump.fun, solo `PUMP_AMM` (https://www.helius.dev/docs/webhooks/transaction-types.md) [V], y esa
  API está en modo mantenimiento (https://www.helius.dev/docs/enhanced-transactions.md) [V]. Parsed Events sí
  decodifica pump.fun (`protocol: "pump_fun"`, https://www.helius.dev/docs/api-reference/parsed-events/scan.md) [V],
  pero no hay un ejemplo publicado de un create.

Cuidado: el IDL de pump.fun cambia seguido (unos 40 commits entre 2025-04 y 2026-10) y solo agrega campos al final
(`docs/PUMP_PROGRAM_README.md` en pump-public-docs) [V]. El decodificador tiene que aceptar cuentas y eventos más
cortos y más largos que su versión del IDL.

## 3. ¿Qué heurísticas de vínculo entran en la v1 y con qué umbrales?

**Propuesta [I]**, para que la discutamos. Los umbrales no salen de ninguna documentación: son decisiones de producto
que hay que poder cambiar sin tocar código, y cada vínculo guarda el umbral con el que se creó.

| Tipo de Link | Regla | Nivel | ¿Cuenta para Group? |
|---|---|---|---|
| `shared_funding` | Dos wallets recibieron SOL de la misma wallet, que no es un servicio con etiqueta, antes de su primera compra del token | `fact` (la transferencia existe), con el caveat de que fondeo común no prueba dueño común | Sí |
| `token_transfer` | Transferencia directa del token entre dos holders, sin pasar por un pool, la curva ni un servicio | `fact` | Sí |
| `timing` | Dos wallets fondeadas por el mismo exchange o bridge con etiqueta dentro de 10 minutos, o compras en el mismo slot | `weak` | No (regla 3 del PRD) |
| `mixed` | Combinación de las anteriores entre las mismas dos wallets | el nivel más alto de sus partes | Si alguna parte cuenta |

Umbrales propuestos:

- **Qué wallets se analizan:** los 50 holders más grandes sin contar pool, curva ni cuentas con etiqueta, más los
  compradores de las primeras 100 compras en la curva. Analizar los 2.317 holders del caso 0142 con `funded-by`
  costaría 231.700 créditos (1,16 USD); con 50, 5.000 (`cost-case-0142.md`).
- **Ventana de timing:** 10 minutos. Es un número arbitrario mío; GMGN usa una regla parecida ("share the same
  creation time, funding source and transfer time", https://docs.gmgn.ai/index/featured-icon-definition) [V] pero no
  publica la ventana.
- **Profundidad del fondeo para crear un vínculo:** 1 salto (funder en común). Dos wallets con un "abuelo" en común
  son una `hypothesis`, no un vínculo que forme grupo.
- **Indicios:** un patrón sin transacción directa entre las wallets (mismo funder, compras dentro de 4 minutos,
  wallets nuevas) es `indication` y lleva su alternativa, como el item de Cluster A en el fixture.

Lo que no conviene hacer: copiar la definición de cluster de un tercero. Cada herramienta define "cluster",
"insider", "sniper" y "bundler" distinto, y ninguna da la transacción detrás de cada vínculo (`landscape.md`) [V].
Se pueden usar como contraste.

## 4. ¿De dónde salen las etiquetas de servicios y cómo se citan?

**Propuesta [I]: dos fuentes.**

1. **Pools, curvas y cuentas de pump.fun: las calculamos nosotros.** Son direcciones derivadas del mint con las
   semillas del IDL (`["bonding-curve", mint]`, pool canónico de PumpSwap), así que son un hecho, no una etiqueta
   de terceros (`onchain-primitives.md`) [V].
2. **Exchanges, bridges y demás servicios: Helius Wallet API identity.** Usa la base de identidad de Orb, el
   explorador de Helius: más de 32.500 etiquetas y 21,5 M de tags, con categorías como "Centralized Exchange" y
   "Cross-chain Bridge" (https://www.helius.dev/docs/wallet-api/identity.md) [V]. Cuesta 100 créditos cada 100
   direcciones (https://www.helius.dev/docs/billing/credits.md) [V].

Cómo se citan: ni la doc ni los términos de Helius dicen cómo atribuir sus etiquetas
(https://www.helius.dev/terms, actualizados el 2026-09-28) [V]. Propongo guardar en cada Wallet `label_source =
"Helius Wallet API (Orb identity)"` y la fecha de lectura, y mostrarlo como "según Helius (Orb)", que es lo que pide la
regla 7 del PRD. Antes de lanzar hay que preguntarle a Helius por escrito si se pueden mostrar, porque sus términos
prohíben "distribute, or provide the Services to third parties" [V] y no está claro si eso incluye etiquetas
mostradas dentro de un producto.

Una dirección sin etiqueta no es una persona: se muestra como "sin etiqueta", no como wallet personal.

## 5. ¿Cómo se consigue el historial social?

**Propuesta [I]: API oficial de X con pago por uso + Wayback Machine, sin scraping. Pero el módulo está bloqueado
hasta tener una respuesta de X sobre sus términos.**

Lo que hay:

- **X API**, pago por uso desde 2026: 0,010 USD por usuario leído, 0,005 USD por post, 0,010 USD por request de
  conteo sobre el archivo completo (https://docs.x.com/x-api/getting-started/pricing) [V]. Da el id numérico estable,
  el username y la bio actuales, y los posts vivos que mencionan el mint. Para vigilar, la Activity API avisa de
  cambios de handle, bio y posts nuevos o borrados, desde que te suscribís
  (https://docs.x.com/x-api/activity/introduction) [V]. Costo por caso: ~0,25 USD.
- **Wayback Machine**: gratis. Tiene capturas de perfiles de X desde 2008, pero indexadas por handle: solo encuentra
  los renombres si ya conocés el handle viejo (`notes/social.md`, sección 2.4) [V].
- **No existe un historial oficial de renombres.** La API de X solo da los valores actuales [V]. Los servicios que lo
  ofrecen (memory.lol, Lolarchiver) no son oficiales y arrastran el riesgo de scraping [I].
- **archive.today no cargó** desde ningún dominio, y el agregador Memento está discontinuado (`notes/social.md`) [V].

Por qué está bloqueado:

- El Developer Agreement de X (VII.B) prohíbe, sin aprobación escrita de X, usar contenido de X para "investigating or
  tracking X users or X Content" (https://docs.x.com/developer-terms/agreement) [V]. Una ficha de la cuenta con sus
  renombres y una vigilancia de cambios es exactamente eso.
- El mismo acuerdo obliga a borrar lo que se borra en X (IV.B) [V], lo que choca con mostrar posts borrados.
- Los términos de X prohíben el scraping "in any form, for any purpose without our prior written consent", con multas
  de 15.000 USD por cada millón de posts en 24 horas (https://x.com/en/tos) [V].
- Pay-per-use es para "applications with a limited number of end-users"; más allá hay que pasar a Enterprise, sin
  precio publicado (Agreement III.L) [V].

Qué hacer: pedirle a X la aprobación por escrito antes de construir el módulo 06, o decidir con un abogado. Si la
respuesta es no, el plan B es un módulo 06 solo con Wayback y la metadata del token, con links a X en vez de datos de
X. Ojo que los términos de Internet Archive que pude leer (una copia de 2014, la página viva no carga) hablan de
"scholarship and research purposes" [I].

## 6. ¿Qué base de datos y dónde se hostea?

**Propuesta [I]: Postgres, con pg-boss como cola de jobs, en Supabase Pro (25 USD por mes) si usamos su Auth, o en
Neon si no.**

Por qué:

- La carga es chica: 100 a 1.000 casos por mes son menos de 10.000 jobs y unos pocos GB.
- **pg-boss** usa el mismo Postgres como cola: reintentos con backoff, cron, dead letter queues y límites de
  concurrencia, con tipos de TypeScript, versión 12.38.2 (https://github.com/timgit/pg-boss) [V]. Sirve para el
  límite de 5 análisis en paralelo de `docs/tokenomics.md` sin sumar Redis, que BullMQ sí pide por defecto [V].
- **No usar planes gratis para datos de producción:** Supabase Free pausa el proyecto tras una semana sin actividad
  y no tiene backups (https://supabase.com/pricing) [V]; Neon Free da 6 horas de historial para restaurar
  (https://neon.com/pricing) [V]; Render Free borra la base a los 30 días más 14 de gracia (`notes/infra.md`) [V].
- **Supabase Pro** suma Auth con email y con wallet de Solana (`signInWithWeb3({ chain: 'solana' })`,
  https://supabase.com/docs/guides/auth/auth-web3) [V], backups diarios y colas propias. **Neon** cobra por uso
  (0,106 USD por CU-hora y 0,35 USD por GB-mes; su ejemplo da unos 15 USD por mes) [V].

## 7. ¿Auth con email, con wallet o las dos?

**Propuesta [I]: wallet primero (Sign In With Solana), email con magic link después.**

Por qué:

- `docs/tokenomics.md` ya pide firma de wallet como anti-bot y "1 análisis gratis por wallet", y el pago en SOL o
  $THREAD sale de una wallet. Identificarse con la wallet sale casi gratis.
- **Sign In With Solana firma un mensaje, no una transacción**: el usuario no mueve fondos ni aprueba nada en la
  cadena. El estándar es la feature `solana:signIn` de Wallet Standard, con dominio, nonce, fecha de emisión y
  vencimiento (https://github.com/anza-xyz/wallet-standard/blob/master/packages/core/features/src/signIn.ts) [V]. El
  servidor lo verifica con `verifySignIn` de `@solana/wallet-standard-util` [V]; el nonce de un solo uso lo
  guardamos nosotros.
- El email sirve a periodistas sin wallet y para recuperar acceso. Supabase Auth trae magic link, pero su email
  integrado manda solo 2 mails por hora: hace falta un SMTP propio
  (https://supabase.com/docs/guides/auth/rate-limits) [V].
- **Sesión:** si la API vive en un subdominio del sitio (`api.<dominio>`), la cookie de sesión es del mismo sitio y
  funciona sin `SameSite=None` [I]. Si viven en dominios distintos, la cookie necesita `SameSite=None; Secure` y CORS
  con origen exacto, y los navegadores igual pueden bloquearla como cookie de terceros
  (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) [V]. El `fetch` de ejemplo de
  `docs/docs-tecnicos.md` ya usa `credentials: "include"`.

## 8. ¿Polling o SSE para el estado de armado del caso?

**Propuesta [I]: polling a `GET /cases/{id}` cada 2 segundos mientras haya módulos sin terminar.** SSE queda para más
adelante, si el polling molesta.

Por qué:

- El contrato ya lo soporta sin cambios: `onStatus(fn)` en `mock-api.js` se puede implementar con polling y la vista
  no se entera (`docs/docs-tecnicos.md`, "Pasar del mock al backend real", paso 3).
- Un caso tiene 9 módulos que tardan de segundos a un minuto; el PRD apunta a menos de 60 s. Son 30 requests por caso
  como mucho.
- SSE tiene costos que el polling no: `EventSource` no deja mandar headers propios, así que no hay `Authorization:
  Bearer` (https://html.spec.whatwg.org/multipage/server-sent-events.html) [V]; sobre HTTP/1.1 hay un límite de 6
  conexiones por navegador y dominio
  (https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) [V]; y los hostings
  cortan conexiones largas: Cloudflare a los 125 s
  (https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/) [V],
  Vercel a los 300 s (https://vercel.com/docs/functions/limitations) [V].
- Si más adelante hace falta SSE, `EventSource` reconecta solo y manda `Last-Event-ID` (WHATWG, misma URL) [V], así
  que se puede sumar sin tocar el contrato.

## 9. ¿Hasta cuántos saltos sigue el funding trace antes de marcar un gap?

**Propuesta [I]: hasta 3 saltos hacia atrás desde el funder del deployer, y antes si se llega a un exchange o un
bridge con etiqueta.** Hacia adelante, lo mismo: 3 saltos o hasta un servicio con etiqueta. Al cortar, se crea un
Gap que dice por qué (regla 4 del PRD).

Por qué:

- En el caso 0142 alcanzan 2 saltos aguas arriba del funder para llegar a un exchange (hot wallet → hop → funder);
  un tercero deja margen.
- Pasado un exchange o un bridge no se puede seguir: el cliente de un exchange no se ve en la cadena, y seguir fondos
  fuera de Solana está fuera de la v1 según el PRD.
- Cada salto cuesta entre 10 créditos (`getTransactionsForAddress` ascendente) y 100 (`funded-by`), más 10 por cada
  página de transferencias (https://www.helius.dev/docs/billing/credits.md) [V]. Tres saltos cuestan centavos.
- El límite real no es el costo sino que el árbol crece: cada wallet puede tener varias entradas. Propongo seguir
  solo la entrada más grande de cada salto y marcar las demás como "second inflow, not traced", como hace el
  fixture.
- `funded-by` de Helius solo ve la primera transferencia de SOL de cada wallet y no cubre wallets anteriores a la
  función, sin fecha publicada (https://www.helius.dev/docs/wallet-api/funded-by.md) [V]. Por eso conviene armar la
  traza con `getTransactionsForAddress` y `getTransfersByAddress` y usar `funded-by` solo como atajo.
