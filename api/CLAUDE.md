# Sniffer · backend (`api/`)

Sniffer arma el expediente de investigación de cualquier token de Solana a partir de su mint (ADR 0036; de
pump.fun lee además la curva, la migración y la ventana de lanzamiento):
token, holders, deployer, flujo de fondos y cuentas sociales, con la evidencia detrás de cada vínculo.
Solo lectura, sin wallet, sin veredictos de compra.

## Territorio

- `api/` es el backend. Todo el trabajo de backend vive acá y en `docs/backend/`.
- `web/`, `src/`, `films/` y `out/` son de Thiago: no se tocan sin pedido explícito. Se leen, no se editan.
  Excepción pedida por la autoridad técnica (2026-11-13, rama `ux/end-to-end`): el front en React se
  conecta a la API real. `web/js/data.js` y `web/js/mock-api.js` siguen sin editarse.
  Excepción pedida por la autoridad técnica (2026-11-17, auditoría de producto): `web/src`, `web/test`,
  `web/index.html` y `web/public` se editan para las tres etapas del plan (confianza, recorrido e interfaz,
  foso). `data.js` y `mock-api.js` siguen sin editarse.
  Excepción pedida por la autoridad técnica (2026-12-03, plan de la hackatón Long Tail): `web/src`, `web/test`,
  `web/index.html`, `web/public`, `web/vite.config.js` y `web/vercel.json` se editan para el tablero de
  supervivencia (ADR 0038), los mini-gráficos del deployer (C35) y el deploy en Vercel (ADR 0039).
- Lo técnico (contrato, ADR, arquitectura, tests, deploy) lo decide la autoridad técnica y no se consulta
  con Thiago (2026-11-17). Thiago es dueño de la narrativa: copy público, films, cards e hilo.
- `scripts/dev.sh` (raíz) levanta Postgres, Redis, la API y la web con recarga en un solo origen.
- `pnpm tunnel` (raíz) publica todo por un túnel rápido de Cloudflare (`deploy/tunnel/`, ADR 0028).
  `ADMIN_WALLETS` en `api/.env`: wallets que prueban sin cupo ni límites; el tope diario de créditos sigue.
- `docs/prd.md`, `docs/docs-tecnicos.md` y `docs/tokenomics.md` también son de Thiago: solo lectura.

## Contrato

- El contrato es `web/js/mock-api.js` + `web/js/data.js`. El backend lo cumple tal cual: mismas rutas,
  mismo sobre `{ ok, data, error, meta }`, mismos nombres de campo, mismos códigos de error.
- `meta.read_at` es obligatorio en toda respuesta exitosa.
- Si el contrato y el PRD difieren, gana el contrato (es lo que el front ya consume).
- No se cambia ni se quita nada del contrato. Solo se proponen cambios aditivos, escritos en
  `docs/backend/contract-changes.md` antes de implementarlos.
- `docs/backend/inventory.md` es el inventario del contrato, con la lista de lo que todavía no define.

## Niveles de evidencia

Son cuatro, con estos identificadores exactos:

- `fact`: una transacción lo prueba.
- `indication`: patrón consistente; queda una alternativa razonable.
- `hypothesis`: falta un dato para confirmarlo.
- `weak`: solo timing o servicio compartido. No cuenta para grupos.

## Reglas de evidencia (reglas de código)

Son requisitos de producto (`docs/prd.md`, "Reglas de evidencia"). Se validan en el código y se cubren
con tests; no dependen de que el front las muestre.

Regla de oro: ningún Link, Finding o Alert se guarda sin al menos una Evidence o un Gap que explique
por qué falta. La capa de persistencia lo rechaza.

1. Todo Link se guarda con tipo, razón y caveat no vacíos. Un Link sin Evidence de tipo `tx` solo puede
   tener nivel `weak`; el código rechaza cualquier otro nivel.
2. Todo Link de fondeo compartido lleva un caveat que dice que un funder común no prueba dueño común.
   Ningún código deriva "mismo dueño" a partir de fondeo solo.
3. Un Link cuyo único sustento es un servicio compartido (mismo exchange, mismo bridge, mismo bloque)
   se crea como `weak`. Ningún Group se arma con links `weak`: el constructor de Group los rechaza.
4. Toda falla parcial produce un Gap persistido y devuelto en la respuesta: traza que sale de la chain,
   chequeo que no corrió, fuente que no respondió, captura que falta. El módulo responde `partial` con
   sus gaps; nunca se traga el error ni tira el caso entero.
5. Todo dato leído de una fuente lleva su fecha de lectura (`read_at`). Un Snapshot guarda `taken_at`
   y nunca se pisa ni se mezcla con el dato vivo.
6. El backend no calcula puntajes propios ni emite veredictos. Ningún texto generado presenta como
   hecho palabras como scam, rug o insider. Un puntaje de terceros se guarda con su fuente y qué mide.
7. Toda etiqueta de wallet y toda conclusión de terceros se guarda con su fuente (`label_source` o
   equivalente) y se devuelve con ella. Una etiqueta sin fuente no se persiste.

## Cómo se trabaja

- Todo es TypeScript, estricto (`tsconfig.json`, con `noUncheckedIndexedAccess`). Sin `any`, sin
  `@ts-ignore`, sin archivos `.js` propios (excepción: `clients/http-api.js`, script de navegador).
- pnpm y Node 22. Los comandos se corren dentro de `api/`.
- Stack: NestJS sobre Fastify, BullMQ sobre Redis, Postgres con Drizzle, oxlint (ADR 0002 a 0004, 0006, 0015).
- Código, identificadores, comentarios y mensajes de commit van en inglés. Commits con Conventional
  Commits y scope `api` (ejemplo: `feat(api): add case repository`).
- Las decisiones de arquitectura se registran en `docs/backend/decisions/` (formato en el ADR 0001).
- `DATA_MODE=demo|live` (ADR 0017 y 0018, con presupuesto por armado en `CASE_BUDGET_CREDITS`). La key vive solo en `api/.env`: nunca en código, logs ni commits.
- Fuentes de social y de terceros (ADR 0019 y 0020): la metadata del token sin key. GoPlus, la cuenta
  de holders de Jupiter y Wayback están apagados por defecto en live (`GOPLUS_ENABLED`,
  `JUPITER_HOLDERS_ENABLED`, `SOCIAL_ARCHIVE_ENABLED`) hasta tener permiso escrito. X queda apagado
  salvo con `X_BEARER_TOKEN`, `X_API_APPROVED=true` y `X_API_APPROVAL_REF` (dónde está archivada la
  aprobación escrita). No se integra un proveedor sin revisar sus términos y anotarlo en el ADR 0020.
- Hardening (`docs/backend/progress.md`, etapa de hardening): las escrituras llevan `x-csrf-token`
  (`HttpSession` y `clients/http-api.js` lo hacen solos); la cookie es `SameSite=Lax`;
  `TRUST_PROXY_HOPS` es la cantidad real de proxies; `/internal/*` pide `ADMIN_TOKEN`; el tope diario de
  créditos es `DAILY_CREDIT_CAP`. Las pruebas de ataque del informe viven en `test/adversarial/` y no se
  tocan para que pasen. Solo se lee `api/.env`; el `.env` de la raíz es de otro proyecto.
- Memoria entre casos (ADR 0032): cada caso live deja sus direcciones clave en `address_observations` y lee lo
  que vieron los anteriores. `pnpm cases:replay --case <id> | --all` rearma casos offline desde sus respuestas
  crudas (0 créditos) y así también rellena la memoria; reemplaza el armado actual de cada caso que toca.
- El watch service (ADR 0021) es otro proceso: `pnpm watcher`, con `WATCH_WEBHOOK_AUTH` y, para
  registrar el webhook de Helius, `WATCH_PUBLIC_URL`. Solo escribe alertas.
- Acceso con wallet (ADR 0022), cola de la semana gratis (ADR 0023) y límites (ADR 0024): en live, un mint
  nuevo pide una wallet firmada con historial y gasta cupo. Los tests firman con `testing/wallet.ts`.
  Contra muchas wallets (ADR 0035): `FREE_WALLET_FIRST_TX_BEFORE` pide que la wallet existiera antes de la
  semana, y `FREE_PER_IP` (3) topa los gratis por conexión (IPv6 por `/64`), guardada como HMAC, nunca la IP.
- El contrato se publica como OpenAPI (ADR 0026): un cambio en `src/contract` pide `pnpm openapi`, subir
  `CONTRACT_VERSION` (la mayor si rompe) y una entrada en `docs/backend/api-changelog.md`; `pnpm verify`
  corre `openapi:check` y falla si falta algo de eso.
- Imagen y deploy (ADR 0025): `docker build -f api/Dockerfile .` desde la raíz del repo; manifests en
  `api/deploy/` (sin secretos: el Secret es una plantilla vacía). Logs JSON y métricas en el puerto 9464.

## Terminado

- Terminado significa `pnpm verify` en verde dentro de `api/`.
- `pnpm verify` corre typecheck, lint, tests y build; los tests usan Postgres y Redis reales
  (`pnpm services:up`). `pnpm test:e2e` corre `web/dist` contra la API en Chromium.
- Está prohibido debilitar, saltear o borrar tests para que pasen (nada de `.skip`, `.only`, asserts
  aflojados ni umbrales bajados). Si un test falla, se arregla el código; si el test está mal, se
  explica por qué antes de cambiarlo.
- Si algo no se pudo verificar, se dice. No se reporta como hecho lo que no se corrió.

## Cierre de sesión

Cada sesión termina actualizando `docs/backend/progress.md`: estado de la etapa, fecha y notas de lo
que quedó hecho y lo que quedó abierto.
