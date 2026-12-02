# Modelo de dominio

El dominio crudo que va debajo del contrato. Parte del modelo de datos de `docs/prd.md` (Case, Token,
Wallet, Holding, Link, Group, Evidence, Finding, Gap, Snapshot, Watch, Alert, Note) y lo lleva a datos
reales: lo que se lee de la chain y de las fuentes, tal como llega, con su fecha de lectura.

El contrato (`api/src/contract/`) describe la pantalla: direcciones cortas, fechas sin año, montos como
texto. El dominio no guarda nada de eso. Un **presenter** por módulo lee entidades del dominio y arma
el payload de `web/js/data.js`; es el único lugar donde existe el formato de pantalla (ADR 0014).

Los ejemplos de forma vienen de `docs/backend/research/shapes/` (respuestas reales o de la
documentación de cada proveedor). Los casos B y C de `cases.md` están escritos en este formato y
`api/src/docs/backend-docs.test.ts` comprueba que cierran.

## Convenciones

| Tipo | Forma en el dominio | Ejemplo | En pantalla (presenter) |
| --- | --- | --- | --- |
| `Address` | base58 completo, 32 bytes (32 a 44 caracteres) | `VgRH5815nodMcrpwAiyBdGSEY7nBT5wofoKEv3f5SGq` | `VgRH…5SGq` (4 + 4) |
| `Signature` | base58 completo, 64 bytes (86 a 88 caracteres) | ver `cases.md` | `2pXa…kW7c` |
| `Instant` | ISO 8601 en UTC, `Z` obligatorio. En Postgres, `timestamptz` | `2026-10-28T15:00:12Z` | `2026-10-28 15:00`, `10-28 15:00`, `10-28` según el campo |
| `Slot` | entero; acompaña a toda lectura de chain | `380123456` | no se muestra |
| `Amount` | `{ raw: string, decimals: number, asset: "SOL" \| Address }`; `raw` es el entero sin decimales (bigint en texto) | `{ raw: "6000000000", decimals: 9, asset: "SOL" }` | `6.00 SOL`, `1.1% GRAIN` |
| `Usd` | `{ value: string, source, read_at }`, decimal en texto | `{ value: "212400.00", … }` | `$212K` |
| `Share` | se deriva: `amount.raw / token.supply_raw`; no se guarda redondeado | `17000000000000 / 1e15` | `1.7%` |
| `SourceId` | id estable de fuente, no frase | `solana-rpc`, `helius-das`, `helius-wallet-identity`, `wayback`, `x-api` | el mismo id en `meta.sources` |

Reglas que valen para todo el dominio:

- Ninguna dirección, firma o fecha se trunca o se reformatea al guardarla. Ningún texto guardado lleva
  una dirección corta adentro: la prosa se genera en el presenter desde campos estructurados.
- Los montos nunca son `number` de JS: `raw` es entero en texto y `decimals` dice cómo leerlo. SOL usa
  `decimals = 9` (lamports); un token pump.fun, `decimals = 6` y supply `1000000000000000`.
- Todo dato leído de una fuente lleva `source` y `read_at` (regla 5). Lo que se lee de la chain lleva
  además `slot`.
- Lo histórico (snapshot) y lo vivo (lecturas) son tablas distintas. Nada actualiza un snapshot.

## Entidades

Las del PRD, con los campos que cambian marcados. Las que no están en el PRD van al final, cada una
con el problema que resuelve.

### Case

| Campo | Tipo | Nota |
| --- | --- | --- |
| `id` | uuid | interno |
| `number` | texto de 4+ dígitos | lo que el contrato llama `id` (`"0142"`). Secuencial global, nunca se reusa |
| `owner_id` | uuid | dueño; un caso por token y por usuario (índice único `owner_id, token_mint`) |
| `token_mint` | `Address` | |
| `opened_at` | `Instant` | |
| `last_read_at` | `Instant` | fin del último `CaseBuild` terminado |
| `status` | `open` \| `closed` \| `archived` | |

### CaseBuild y ModuleRun (no están en el PRD)

Cada armado del caso es un `CaseBuild { id, case_id, started_at, as_of_slot, as_of, finished_at }`.
`as_of` es el **corte**: ninguna entidad de ese armado puede tener fecha posterior (los casos B y C lo
comprueban). Sin esto, "histórico y vivo nunca se mezclan" no es verificable.

`ModuleRun { build_id, module, status, started_at, finished_at, read_at, sources: SourceRead[] }`, con
`status` en `queued | building | ready | partial | failed`. Es lo que emite el stream de estado.

`SourceRead { source, read_at, outcome: ok | not_found | timeout | rate_limited | error, detail }`.
Toda lectura que no termina en `ok` o `not_found` produce un Gap (regla 4).

### Token

| Campo | Tipo | Fuente |
| --- | --- | --- |
| `mint` | `Address` | |
| `name`, `symbol`, `uri` | texto | cuenta de metadata (Metaplex) |
| `decimals`, `supply_raw` | entero, bigint en texto | cuenta del mint |
| `token_program` | `Address` | owner del mint: SPL Token o Token-2022 |
| `mint_authority`, `freeze_authority` | `Address \| null` | cuenta del mint |
| `metadata_mutable` | `boolean \| null` | `null` si la lectura falló (caso C) |
| `launchpad` | texto `\| null` | `pump.fun`, o el launchpad conocido cuyo programa corrió en la creación del mint (ADR 0036); `null` si ninguno |
| `created_at`, `create_signature`, `creator` | `Instant`, `Signature`, `Address` | pump.fun: transacción `create`/`create_v2` del programa pump. Otro token: la transacción que inicializó el mint, y `creator` es quien la firmó y pagó (ADR 0036) |
| `bonding_curve` | `Address \| null` | PDA `["bonding-curve", mint]`; `null` si no es un coin de pump.fun |
| `migrated_at`, `migrate_signature`, `pool` | nullable | instrucción `migrate`/`migrate_v2` y su CPI a `create_pool` |
| `lp_burned` | `boolean \| null` | burn de los LP en la migración |
| `links` | `{ website?, x?, telegram? }` | metadata off-chain al crear |
| `read_at`, `read_slot` | | |

Datos de mercado (precio, market cap, volumen, liquidez, cantidad de holders) no van en Token: son
`MarketReading { mint, field, value, source, read_at }`, una fila por lectura. Dos fuentes que no
coinciden quedan como dos filas (caso C: 1.204 contra 1.177 holders) y el presenter muestra las dos.

### Wallet, WalletRole y WalletLabel

`Wallet { address, first_seen_at, first_seen_signature }` es global: la misma wallet aparece en muchos
casos. Lo que una wallet es dentro de un caso va en `WalletRole { case_id, build_id, address, role }`,
con `role` en `deployer | holder | former_holder | funder | service | pool | program_owned`.

`WalletLabel { address, label, category, label_source, source_ref, read_at }` reemplaza a
`label`/`label_source` del PRD como tabla aparte, porque una dirección puede tener varias etiquetas de
fuentes distintas y pueden contradecirse (caso C: "exchange" según Helius, "market maker" según
InsightX). Se guardan todas; ninguna se elige en silencio. La tabla rechaza una fila sin `label_source`
(regla 7). Las etiquetas que deducimos de la chain (PDA de la bonding curve, pool creado por
`migrate`) usan `label_source = pump-program-pda` o `pump-migrate-instruction` y citan la transacción.

### Holding

`Holding { build_id, owner, token_account, amount: Amount, read_at, read_slot }`. `pct_supply` del PRD
no se guarda: se deriva de `amount.raw / token.supply_raw`. `getTokenLargestAccounts` devuelve cuentas
de token, no dueños (`shapes/solana-rpc-getTokenLargestAccounts.json`), así que `owner` se resuelve
aparte y `token_account` queda guardado.

### Transfer (no está en el PRD)

El movimiento de valor que todo lo demás cita. Una fila por transacción y otra por cada movimiento:

```
Transaction { signature, slot, block_time: Instant, fee_payer: Address, fee_lamports, kind, read_at }
Move        { signature, index, from: Address, to: Address, amount: Amount, program?: Address }
```

`kind` en `transfer | swap | create | migrate | liquidity_add | liquidity_remove | bridge_deposit`.
Un swap son dos movimientos (SOL hacia la curva, token hacia el comprador). `fee_lamports` incluye el
rent de las cuentas que la transacción crea. Con esto el motor puede reproducir saldos y comprobar que
ninguna wallet gasta lo que no recibió (`cases.md`).

### Evidence

| Campo | Tipo | Nota |
| --- | --- | --- |
| `key` | `sha256:<hex>` | identidad interna, global y estable (ADR 0013) |
| `kind` | `tx` \| `account` \| `social` | `account` es nuevo: una lectura de cuenta en un slot |
| `at`, `at_end?` | `Instant` | `at_end` para evidencia que agrupa varias transacciones |
| `summary` | texto | plantilla en inglés, generada desde campos estructurados |
| `signatures` | `Signature[]` | `tx`: todas, completas. `E-08` del fixture serían tres |
| `account`, `slot` | | `account` |
| `post_url`, `capture_url`, `captured_at` | | `social` |
| `source`, `read_at` | | |

El hash es de lo que la evidencia es, no de cuándo se leyó: `sha256("tx:" + firmas ordenadas)`,
`sha256("account:" + address + ":" + slot)`, `sha256("social:" + capture_url)`. La misma transacción
citada por dos casos es una sola fila.

`CaseEvidence { case_id, evidence_key, alias, attached_at }` da el alias citable por caso: `E-01`,
`E-02`… para `tx` y `account`, `S-01`… para `social`. Un alias se asigna al primer uso dentro del caso
y no cambia nunca, aunque el caso se rearme (una cita copiada sigue apuntando a lo mismo). En el primer
armado se asignan en orden cronológico. Después de `E-99` sigue `E-100`.

### Link

| Campo | Tipo | Nota |
| --- | --- | --- |
| `id` | `L-xx` por caso | |
| `case_id`, `build_id` | | |
| `from`, `to` | `Address` | direcciones completas, no claves de nodo |
| `type` | `funding` \| `token_transfer` \| `mixed` \| `shared_service` \| `timing` | ADR 0008 explica el cambio respecto del PRD |
| `level` | `fact` \| `indication` \| `hypothesis` \| `weak` | el PRD lo llama `strength`; se usa el nombre del contrato |
| `reason`, `caveat` | texto no vacío | |
| `evidence_keys`, `gap_ids` | | al menos uno de los dos (regla de oro) |

Invariantes que el repositorio valida antes de guardar:

- Regla 1: un Link de nivel distinto de `weak` necesita al menos una evidencia `tx` con un movimiento
  directo entre `from` y `to`. Sin eso, el único nivel aceptado es `weak`.
- Regla 2: un Link `funding` lleva el caveat de fondeo ("does not show that one person controls
  both"). Ningún código deriva "mismo dueño" de fondeo solo.
- Regla 3: `shared_service` y `timing` solo pueden ser `weak`.

### Group

`Group { id, case_id, build_id, label, wallets: Address[], link_ids }`. `pct_supply` se deriva de los
Holdings del mismo armado. El constructor rechaza un link `weak` y exige que los links unan a todas
las wallets del grupo (componente conexa). Las cuentas conocidas (pool, exchanges) nunca entran.

### Finding

`Finding { id, case_id, build_id, module, level, text, evidence_keys, gap_ids, alternatives[],
confirm_with?, headline }`. Además de la regla de oro:

- `indication` necesita al menos una alternativa ("Alternative: a payout service…").
- `hypothesis` necesita `confirm_with`: el dato que falta.
- `fact` necesita evidencia `tx`, `account` o `social` que lo pruebe; un Gap solo no alcanza.
- `headline = true` marca los que el overview muestra arriba (máximo tres).

### Gap

`Gap { id, case_id, build_id, module, kind, tag, text, subject?, evidence_keys, source?, created_at,
resolved_at? }`. `kind` en `trace_end | source_unavailable | check_failed | capture_missing |
unconfirmed_deletion | conflicting_sources | unverifiable | link_unconfirmed`; `tag` es el valor del
contrato (`open`, `partial`, `trace`, `link`, `social`, `off-chain`) y lo fija el presenter según el
`kind`. Un Gap se resuelve en un armado posterior, no se borra.

### Snapshot

`Snapshot { id, case_id, seq, taken_at, taken_by: user_id | null, values: SnapshotValue[] }`, con
`SnapshotValue { field, value, read_at }` y `field` de un catálogo fijo (`holder_count`,
`market_cap_usd`, `group_wallets:<group>`, `group_share:<group>`, `deployer_share`, `account_bio`).
`seq` da el `snap-N` del contrato. `taken_by = null` es el snapshot que toma el sistema al abrir el
caso ("case opened"). Inmutable: la tabla no tiene UPDATE.

### Watch

`Watch { id, owner_id, target_kind: token | wallet | account, target: { mint } | { address } |
{ x_user_id }, target_display, rules: WatchRule[], created_at }`, con
`WatchRule { rule_id, params }`. Catálogo de `rule_id` y los textos del contrato que cubre:

| `rule_id` | `params` | Texto en `WATCH_RULES` o en el seed |
| --- | --- | --- |
| `token.group_share_change` | `{ group_id, threshold_pct: 0.5 }` | "cluster changes by more than 0.5%" |
| `token.authority_or_metadata_change` | `{}` | "authority or metadata changes" |
| `token.new_pool` | `{}` | "a new pool appears" |
| `wallet.creates_token` | `{}` | "creates a token" |
| `wallet.sends_sol_over` | `{ min_lamports: "5000000000" }` | "sends more than 5 SOL" |
| `wallet.funds_fresh_wallet` | `{}` | "funds a never-active wallet" |
| `account.profile_change` | `{ fields: ["username", "name", "bio", "link"] }` | "username or bio changes" |
| `account.posts_about_mint` | `{ mint }` | "posts about the mint" |
| `account.new_capture` | `{}` | "new archive capture" |

El target de una cuenta es el id numérico de X, que no cambia con los renombres; `@usuario` es solo
`target_display`. Un duplicado es el mismo `owner_id`, `target`, `rule_id` y `params`.

### Alert

`Alert { id, watch_id, rule_id, case_id?, event_at, fired_at, text, evidence_keys, gap_ids, seen_at }`.
`seen` del contrato es `seen_at !== null`. La regla de oro también vale: las alertas `a4`, `a2` y
`a1` del fixture no tienen evidencia; con datos reales tendrían la transacción (`a4`), el evento de
perfil o la captura (`a2`) y la captura (`a1`).

### Note

`Note { id, case_id, author_id, created_at, text, evidence_keys }`. Privada: el presenter de share
no tiene acceso a la tabla.

### Otras entidades (no están en el PRD)

| Entidad | Campos | Por qué |
| --- | --- | --- |
| `Launch` | `creator, mint, symbol, created_at, create_signature, dev_bought: Amount, dev_sold_24h: Amount, dev_holds: Amount, peak: Usd + at, current: Usd, promoted_by?` | el módulo deployer lista otros tokens y qué hizo el creador con cada asignación |
| `SecurityCheck` | `build_id, check, state: clear \| detected \| context \| unverified, observed (json tipado por check), evidence_keys, gap_id?, source, read_at` | un chequeo que falla queda `unverified` con su Gap, nunca `clear` |
| `ThirdPartyScore` | `provider, measures, value, scale, fetched_at, source_url` | regla 6: un puntaje ajeno se guarda con su fuente y qué mide |
| `SocialAccount` | `platform, account_id, linked_by, linked_evidence` | la cuenta se sigue por id, no por usuario |
| `ProfileState` | `account_id, observed_at, username, name, bio, url, evidence_key` | historial de renombres y bios, cada estado con su captura |
| `SocialPost` | `post_id, account_id, created_at, text, state: online \| deleted \| inaccessible, last_check, delete_event?` | `deleted` solo con prueba (evento `post.delete` de la Activity API); si la URL no responde, `inaccessible` y un Gap `unconfirmed_deletion` (caso C) |

## Reglas de evidencia como invariantes

| Regla | Dónde se valida | Qué rechaza |
| --- | --- | --- |
| Oro | repositorio de Link, Finding, Alert | guardar sin evidencia y sin Gap |
| 1 | constructor de Link | nivel ≠ `weak` sin `tx` directa entre las dos wallets |
| 2 | constructor de Link + generador de texto | `funding` sin el caveat; cualquier conclusión de dueño común desde fondeo |
| 3 | constructor de Link y de Group | `shared_service`/`timing` con nivel ≠ `weak`; un Group con un link `weak` |
| 4 | runner de jobs | una lectura fallida sin Gap; un módulo con fallas que responde `ready` |
| 5 | tipos del repositorio | una lectura sin `read_at`; un UPDATE sobre Snapshot |
| 6 | generador de texto | `scam`, `rug`, `insider` en texto generado; un puntaje propio |
| 7 | repositorio de WalletLabel y ThirdPartyScore | una etiqueta o un puntaje sin fuente |

Cada una tiene su historia y su test en `backlog.md`.

## Presenters: de qué entidades sale cada payload

Cada presenter recibe el último `CaseBuild` terminado y arma el payload del contrato. Conversiones
comunes: `Address` a corta, `Instant` al formato del campo, `Amount` a texto, `evidence_key` a alias
del caso. Si el módulo terminó `partial`, el payload sale igual, con sus gaps.

| Módulo | Entidades que lee | Cómo arma el payload |
| --- | --- | --- |
| `overview` | Token, MarketReading, WalletRole (deployer), Evidence del `create` y de la migración, Finding (`headline`), Gap | `name`, `symbol`, `chips` de Token; `token[]` kv con mint, red, `created_at` (`ev` = create), launchpad (`noteEv` = migrate), market cap, volumen, liquidez y holders desde MarketReading, deployer, links de metadata; `findings` = Findings `headline`; `gaps` = Gaps abiertos de mayor prioridad del caso |
| `holders` | Holding, Wallet, WalletRole, WalletLabel, Link, Group | `holders` = cantidad (MarketReading); `supply[]` desde Groups, cuentas conocidas, top holders y resto; `nodes` = una entrada por wallet relevante, con clave = dirección completa; `links` = Links con `from`/`to` = esas claves y `ev` = alias; `groups[]` kv desde Group y cuentas conocidas; `x`/`y` del layout (ver `contract-changes.md`) |
| `security` | SecurityCheck, ThirdPartyScore, Gap | un `checks[]` por SecurityCheck; `state` tal cual; `source` = fuente + fecha de lectura; el puntaje ajeno va como check `context` con su proveedor y qué mide |
| `deployer` | WalletRole (deployer), Transaction/Move (fondeo del deployer), Launch, Finding (`deployer`), Link con el deployer en un extremo | `address`; `profile[]` (first seen, fondeo, cantidad de transacciones, tenencia); `pattern` desde las Launch con su criterio; `launches[]`; `attribution`; `connections` = Findings del módulo |
| `funding` | Transaction, Move, WalletLabel, Gap (`trace_end`) | `groups[]` por fase relativa a `token.created_at` (origen, día del lanzamiento, después); un hop por Move, `tags` desde `kind`, `end` donde hay un Gap `trace_end`; `fromNote`/`toNote` desde WalletLabel |
| `social` | SocialAccount, ProfileState, SocialPost, Evidence `social`, Transaction (lado onchain), Gap | `account_id`, `account[]`, `handles[]` desde ProfileState, `timeline[]` intercalando Transactions y SocialPosts por fecha, `gone` solo si `state = deleted`; `partial` = `status === "partial"` |
| `summary` | Finding (todos los módulos), Gap (todos) | `blocks` por nivel (`fact`, `indication`, `hypothesis`); `why` = alternativa o `confirm_with`; `gaps` = Gaps abiertos; `note` fija |
| `watchlists` | ninguna | payload vacío; watches y alertas tienen sus rutas |
| `cases` | Case (del dueño), CaseEvidence, Note, Snapshot, último armado | `cases[]` con conteos; `live` = valores actuales del catálogo de SnapshotValue con sus etiquetas de pantalla |

Rutas que no son módulos:

| Ruta | Entidades |
| --- | --- |
| `GET /cases/{id}` | Case, ModuleRun del último armado |
| `GET /cases/{id}/links/{link_id}` | Link, CaseEvidence |
| `GET /cases/{id}/evidence/{evidence_id}` | CaseEvidence → Evidence; `cited_in` = módulos cuyo payload cita el alias |
| `GET /cases/{id}/notes` | Note del autor |
| `GET /cases/{id}/snapshots` | Snapshot + SnapshotValue |
| `GET /cases/{id}/share` | lo mismo que `summary` + la unión de fuentes; nunca Note |
| `GET /watches`, `/alerts` | Watch, Alert del usuario |
