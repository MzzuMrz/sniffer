# Primitivas onchain: cada hecho del token desde la fuente primaria

Fecha de acceso de todas las URLs y de todas las llamadas en vivo: **2026-11-12**. Llamadas en vivo contra `https://api.mainnet-beta.solana.com`, sin clave, a ≤0,8 req/s. El detalle completo (layouts, listas de cuentas, log de comandos) está en `notes/onchain.md`.

Marcas:
- **[V-doc]** verificado en docs oficiales, IDL o repo fuente, leídos en la fecha de acceso.
- **[V-vivo]** observado en mainnet en la inspección en vivo.
- **[I]** inferido, o tomado de una fuente no oficial (se nombra).

| Nombre corto | URL | Commit / versión |
|---|---|---|
| PUMP-DOCS | https://github.com/pump-fun/pump-public-docs | `639b87fb45c3adeffa6f7c4a1bf0cb85e392bf22` (2026-10-13) |
| PUMP-IDL | https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump.json | mismo commit |
| AMM-IDL | https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump_amm.json | mismo commit |
| PUMP-README-2025-11 | https://github.com/pump-fun/pump-public-docs/blob/bec9a97a5ce4586c7c889647122be0e9ca12f620/README.md | commit del 2025-11-07 |
| PUMP-IDL-2025-04 | https://raw.githubusercontent.com/pump-fun/pump-public-docs/df5013e0/idl/pump.json | commit del 2025-04-04 |
| PUMP-SDK-NPM | https://registry.npmjs.org/@pump-fun/pump-sdk | `latest` 4.3.1 (2026-10-22) |
| AGAVE-UI | https://github.com/anza-xyz/agave/blob/master/account-decoder-client-types/src/token.rs | master @ `91aa53d267cc` |
| T22-EXT | https://github.com/solana-program/token-2022/blob/main/interface/src/extension/mod.rs | main @ `58ac9918b66e` |
| TOKEN-STATE | https://github.com/solana-program/token/blob/main/interface/src/state.rs | main @ `ebff90aee6fa` |
| MPL-SRC | https://github.com/metaplex-foundation/mpl-token-metadata/tree/main/programs/token-metadata/program/src | main @ `7ce760f9e010` |
| SOL-DOCS-SRC | https://github.com/solana-foundation/solana-com/tree/main/apps/docs/content/docs/en | main @ `ea7971b5f4f6` |

SOL-DOCS-SRC son los `.mdx` fuente de solana.com/docs; las páginas renderizadas no cargaron (ver al final).

## Mint authority y freeze authority

- **Hecho**: quién puede emitir más tokens y quién puede congelar cuentas.
- **Método**: `getAccountInfo(<mint>, {"encoding":"jsonParsed"})`.
- **Campo**: `result.value.data.parsed.info.mintAuthority` y `.freezeAuthority` (string base58 o `null`). En el mismo objeto: `supply` (string en unidades base), `decimals`, `isInitialized`.
- **`null` = revocada**. `Option::None` se serializa como `null`; "setting an authority to `None` permanently" la revoca. [V-doc AGAVE-UI `UiMint`; TOKEN-STATE `Mint`; SOL-DOCS-SRC `tokens/basics/set-authority.mdx`]
- **Trampas**:
  - `supply` es string; no parsear como float.
  - `value` es `null` si la cuenta no existe.
  - pump pone como mint authority su PDA `["mint-authority"]` y la revoca en la misma instrucción de create; nunca setea freeze authority. [V-vivo, en las dos tx de create]
  - El sufijo `pump` es solo vanity; la procedencia se confirma con la PDA de la bonding curve.
- **Estado**: [V-doc] + [V-vivo] (dos mints: ambas authorities `null`, `decimals 6`). Offsets crudos del `Mint` (82 bytes): [I], no leí el `Pack`.
- Forma: `shapes/solana-rpc-getAccountInfo-mint.json`

## Programa dueño (Token vs Token-2022)

- **Método**: la misma llamada. **Campo**: `result.value.owner`; también `result.value.data.program` (`"spl-token"` o `"spl-token-2022"`).
- `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` = SPL Token; `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` = Token-2022. [V-doc PUMP-IDL, direcciones fijas en `create` / `create_v2`] [V-vivo]
- **Trampas**:
  - En `getTransaction` jsonParsed, las instrucciones de Token-2022 vienen con `"program": "spl-token"` y `"programId": "Tokenz…"`. Distinguir siempre por `programId`. [V-vivo]
  - La ATA de una misma wallet y mint cambia según el programa de token (entra en las seeds). [V-doc PUMP-README-2025-11]
  - Un mint legacy no trae la clave `extensions`; un mint Token-2022 sin extensiones tampoco (se omite si está vacía). [V-doc AGAVE-UI]

## Extensiones Token-2022 que importan

- **Método**: `getAccountInfo(<mint>, jsonParsed)`. **Campo**: `…parsed.info.extensions[]`, cada elemento `{"extension": "<nombre>", "state": {…}}`; las variantes sin datos no traen `state`. [V-doc AGAVE-UI: `serde(rename_all = "camelCase", tag = "extension", content = "state")`]
- Los nombres de la tabla son la forma camelCase de las variantes de `UiExtension`. En vivo solo vi `metadataPointer`, `tokenMetadata` e `immutableOwner`; el resto es [V-doc] para variante y campos, con el string derivado de la regla de serde.

| Tema | `extension` | Campos de `state` | Qué le permite a la authority | Fuente |
|---|---|---|---|---|
| Comisión de transferencia | `transferFeeConfig` | `transferFeeConfigAuthority`, `withdrawWithheldAuthority`, `withheldAmount`, `olderTransferFee`, `newerTransferFee` (cada uno `epoch`, `maximumFee`, `transferFeeBasisPoints`) | Cobra un fee en cada transferencia y lo retira; puede cambiar la tasa | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/transfer-fees.mdx` |
| Transfer hook | `transferHook` | `authority`, `programId` | Cada transferencia hace CPI a `programId`, que puede hacerla fallar; `authority` cambia el programa | AGAVE-UI; T22-EXT; `transfer-hook.mdx` |
| Delegado permanente | `permanentDelegate` | `delegate` | "can authorize transfers and burns for any token account for that mint"; el holder no puede revocarlo | AGAVE-UI; `permanent-delegate.mdx` |
| Estado por defecto | `defaultAccountState` | `accountState` (`initialized` / `frozen`) | Las cuentas nuevas nacen congeladas hasta que la freeze authority las descongele | AGAVE-UI; `default-state.mdx` |
| No transferible | `nonTransferable` | — | Los holders no pueden mover el token | AGAVE-UI; `non-transferrable-tokens.mdx` |
| Transferencias confidenciales | `confidentialTransferMint` | `authority`, `autoApproveNewAccounts`, `auditorElgamalPubkey` | Montos y saldos ocultos; el análisis de holders queda incompleto | AGAVE-UI; `confidential-transfer/index.mdx` |
| Cierre del mint | `mintCloseAuthority` | `closeAuthority` | Cerrar el mint cuando el supply llega a cero | AGAVE-UI; `close-mint.mdx` |
| Pausable | `pausableConfig` | `authority`, `paused` | Pausar transferencias, mints y burns de todo el mint | AGAVE-UI; `pausable.mdx` |
| Puntero de metadata | `metadataPointer` | `authority`, `metadataAddress` | Reapuntar la metadata a otra cuenta | AGAVE-UI; `metadata.mdx` |
| Metadata embebida | `tokenMetadata` | `updateAuthority`, `mint`, `name`, `symbol`, `uri`, `additionalMetadata` | Cambiar nombre, símbolo y uri; `null` = bloqueada | AGAVE-UI; `metadata.mdx` |
| UI amount escalado | `scaledUiAmountConfig` | `authority`, `multiplier`, `newMultiplierEffectiveTimestamp`, `newMultiplier` | Cambiar el multiplicador con que se muestran los saldos (`amount` crudo no cambia) | AGAVE-UI; `scaled-ui-amount/index.mdx` |
| Burn con permiso | `permissionedBurnConfig` | `authority` | Todo burn requiere su co-firma | AGAVE-UI; `permissioned-burn.mdx` |
| Fallback del parser | `unparseableExtension` | — | El nodo no pudo parsear una extensión: tratar como "extensión desconocida", nunca como "sano" | AGAVE-UI |

- **Qué trae un mint de pump**: exactamente `metadataPointer {authority: null, metadataAddress: <el mint>}` y `tokenMetadata {updateAuthority: null}`. [V-vivo, una muestra] [V-doc PUMP-DOCS `docs/instructions/COIN_CREATION.md`: "metadata pointer set to `mint`"]
- **Regla sugerida**: en un mint Token-2022 de pump, cualquier otra extensión es anómala y se muestra. [I] pump no publica una garantía explícita.

## Mutabilidad de metadata

Primero mirar `owner` del mint; eso decide el camino.

| Generación | Programa del mint | Dónde vive la metadata | Evidencia |
|---|---|---|---|
| `create` (legacy) | SPL Token | Cuenta de Metaplex Token Metadata | [V-doc PUMP-IDL, cuentas 6–7] [V-vivo] |
| `create_v2` | Token-2022 | Embebida en el mint | [V-doc PUMP-README-2025-11: "use the Token2022 program for token creations and to host the metadata, instead of Metaplex"] [V-vivo: la PDA de Metaplex devuelve `null`] |

**Cuál usa pump.fun hoy**: `create_v2`. La moneda creada el día de acceso lo usó y `Global.create_v2_enabled = true` [V-vivo]; anunciado desde "12:00 UTC, 11 November 2025" [V-doc]. Si `create` legacy sigue aceptando monedas nuevas: NOT FOUND.

**Metaplex (monedas legacy)**
- Programa `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s`. PDA: seeds `["metadata", <id del programa Metaplex>, <mint>]` bajo ese programa. [V-doc MPL-SRC `lib.rs`, `pda.rs`] [V-vivo]
- **Método**: `getAccountInfo(<pda>, {"encoding":"base64"})`. **Trampa**: aunque pidas `jsonParsed`, vuelve `[base64, "base64"]`; hay que decodificar Borsh. [V-vivo]
- **Campos**, en orden: `key: u8` (4 = `MetadataV1`), `update_authority`, `mint`, `data.name`, `data.symbol`, `data.uri`, `data.seller_fee_basis_points: u16`, `data.creators: Option<Vec<{address, verified, share}>>`, `primary_sale_happened: bool`, **`is_mutable: bool`**. [V-doc MPL-SRC `state/metadata.rs`, `data.rs`, `creator.rs`]
- **Trampas**: `is_mutable` está después de campos de largo variable, no tiene offset fijo; los strings vienen rellenos con `\u0000`.
- **Visto**: `update_authority` = PDA de mint authority de pump, `is_mutable = false`, `creators = [{<creador>, verified: false, share: 100}]`. [V-vivo, una moneda de 2025-03]

**Embebida (monedas `create_v2`)**
- **Campo**: en `extensions[]`, `tokenMetadata.state.updateAuthority` y `metadataPointer.state.authority` / `.metadataAddress`.
- **Inmutable si** `updateAuthority == null`, `metadataPointer.authority == null` y `metadataAddress == <mint>`. [I], regla armada con la semántica de `tokens/extensions/metadata.mdx`. Las tres condiciones se cumplían en vivo. [V-vivo]
- **Trampa común**: `uri` apunta a un JSON offchain (gateway de IPFS en las dos muestras). La inmutabilidad onchain no dice nada de ese contenido.
- Forma: `shapes/solana-rpc-getAccountInfo-metadata.json`

## Programas de pump.fun e IDL público

| Programa | Id | Estado |
|---|---|---|
| Pump (bonding curve) | `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P` | [V-doc `docs/PUMP_PROGRAM_README.md`, PUMP-IDL] [V-vivo] |
| PumpSwap (Pump AMM) | `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA` | [V-doc `docs/PUMP_SWAP_README.md`, AMM-IDL] [V-vivo] |
| Pump Fees | `pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ` | [V-doc PUMP-IDL] [V-vivo] |
| Mayhem | `MAyhSmzXzV1pTf7LsNkrNwkWKTo4ougAJ1PPg47MD4e` | [V-doc `docs/instructions/COIN_CREATION.md`] [V-vivo] |

- **IDL oficial**: existe, en PUMP-DOCS `idl/pump.json`, `idl/pump_amm.json`, `idl/pump_fees.json`. [V-doc]
- El IDL del paquete npm 4.3.1 es apenas más nuevo: mismas instrucciones, pero `TradeEvent` y los eventos del AMM suman un `quote_transfer_fee` al final. [V-doc PUMP-SDK-NPM, diff local]
- `Global` de pump: PDA `["global"]` = `4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf`. `GlobalConfig` del AMM: PDA `["global_config"]` = `ADyA8hdefvWN2dbGGWFotbzWxrAvLW83WG6QCVXvJKqw`. [V-doc] [V-vivo]
- **Trampa**: el IDL cambia seguido y los structs solo **agregan** campos al final ("read the missing trailing fields as `0` / `false` / `Pubkey::default()`"). Decodificar tolerando datos más cortos (viejos) y más largos (más nuevos que tu IDL). [V-doc] [V-vivo]
- Las instrucciones de pump nunca vienen parseadas por el RPC: llegan como `{programId, accounts[], data (base58), stackHeight}`. Se identifican por los primeros 8 bytes de `data`.

## create y create_v2

| | `create` (legacy) | `create_v2` |
|---|---|---|
| Discriminator | `181ec828051c0777` | `d6904cec5f8b31b4` |
| Programa de token | SPL Token | Token-2022 |
| Args | `name: string, symbol: string, uri: string, creator: pubkey` | los mismos + `is_mayhem_mode: bool` + opcionales al final `is_cashback_enabled: OptionBool`, `creator_fee_bps: OptionU64`, `is_holder_reward: OptionBool` |
| Línea de log | `Program log: Instruction: Create` | `Program log: Instruction: CreateV2` |
| Estado | [V-doc PUMP-IDL] [V-vivo] | [V-doc PUMP-IDL, `COIN_CREATION.md`] [V-vivo] |

| # | `create` | `create_v2` |
|---|---|---|
| 1 | `mint` (signer) | `mint` (signer) |
| 2 | `mint_authority` | `mint_authority` |
| 3 | `bonding_curve` | `bonding_curve` |
| 4 | `associated_bonding_curve` | `associated_bonding_curve` |
| 5 | `global` | `global` |
| 6 | `mpl_token_metadata` | **`user` (signer)** |
| 7 | `metadata` | `system_program` |
| 8 | **`user` (signer)** | `token_program` |
| 9 | `system_program` | `associated_token_program` |
| 10 | `token_program` | `mayhem_program_id` |
| 11 | `associated_token_program` | `global_params` |
| 12 | `rent` | `sol_vault` |
| 13 | `event_authority` | `mayhem_state` |
| 14 | `program` | `mayhem_token_vault` |
| 15 | — | `event_authority` |
| 16 | — | `program` |

- En `create_v2` pueden venir cuentas extra al final (`quote_mint`, `associated_quote_bonding_curve`, `quote_token_program`, y más si el quote es otra moneda de pump). [V-doc]
- **Trampas**:
  - `OptionBool` / `OptionU64` son tuple structs del IDL: un `bool` / `u64` pelado, no un `Option` de Borsh. Los args opcionales pueden faltar al final del `data`. [V-doc] [V-vivo]
  - Las cuentas de Mayhem se pasan en **todo** `create_v2`, aunque `is_mayhem_mode = false`. Ver el programa Mayhem en `accountKeys` no significa modo mayhem. [V-vivo]
  - La moneda puede no estar pareada con SOL: `BondingCurve.quote_mint` es `Pubkey::default()` para SOL, o USDC u otra moneda de pump. [V-doc PUMP-DOCS README] Una de tres migraciones muestreadas tenía quote de moneda pump. [V-vivo]
  - Qué hace el modo mayhem: NOT FOUND en PUMP-DOCS.
- Forma: `shapes/solana-rpc-getTransaction-pump-create.json`

## CreateEvent y dónde aparecen los eventos

- Discriminator del evento: `1b72a94ddeeb6376`. Campos en orden: `name, symbol, uri, mint, bonding_curve, user, creator, timestamp, virtual_token_reserves, virtual_sol_reserves, real_token_reserves, token_total_supply, token_program, is_mayhem_mode, is_cashback_enabled, quote_mint, virtual_quote_reserves, creator_fee_bps, is_holder_reward, depth`. [V-doc PUMP-IDL] [V-vivo]
- **Dónde está, en `getTransaction`** [V-vivo, en las dos generaciones]:
  1. Como instrucción interna self-CPI: en `meta.innerInstructions[].instructions[]`, entrada con `programId` = programa pump, una sola cuenta (`event_authority`) y `data` = `e445a52e51cb9a1d` (8 bytes fijos) + 8 bytes de discriminator del evento + payload Borsh.
  2. Como línea `Program data: <base64>` en `meta.logMessages` (discriminator del evento + payload).
- Preferir (1): los logs pueden truncarse en tx grandes. [I], ninguna muestra estaba truncada. El valor `e445a52e51cb9a1d` sale solo de los datos en vivo.
- **Trampa**: la muestra de 2025-03 termina después de `timestamp`; la de 2026-11 trae todos los campos.

## Quién firmó el create

- **Hecho**: la wallet que creó la moneda.
- **Método**: `getTransaction` de la tx de create; ubicar la instrucción con `programId` pump y discriminator de `create` / `create_v2`.
- **Campo**:
  - `user` = `accounts[7]` (`create`) o `accounts[5]` (`create_v2`), índices desde 0. Es signer y paga.
  - `creator` = argumento de la instrucción.
- **¿Son siempre iguales? No.** "In general, `user` and `creator` are the same pubkey, but they can be different, for example, on the `free coin creation` flow, when the first coin buyer also creates the coin on-chain… `creator` pubkey is not required to be a signer". [V-doc `docs/PUMP_PROGRAM_README.md`] O sea: `creator` no está autenticado; `user` sí. Guardar los dos y marcar cuando difieran.
- **Fee payer**: `accountKeys[0]`. En las dos muestras fue igual a `user` [V-vivo]. El IDL solo exige que firmen `user` y `mint`; un tercero puede pagar el fee. [I]
- **No usar `BondingCurve.creator` ni `CreateEvent.creator` como "la persona"**:
  - Monedas holder-rewards: "the program records a pump.fun controlled address as the coin's creator instead". [V-doc `docs/HOLDER_REWARDS_README.md`] En vivo: arg `creator` = wallet firmante, pero `CreateEvent.creator` = `BondingCurve.creator` = `Pool.coin_creator` = PDA `["holder-rewards", mint]` de pump. [V-vivo]
  - Fee sharing lo reescribe a la PDA `sharing_config`; también existen `set_creator`, `set_metaplex_creator`, `admin_cto`, `migrate_bonding_curve_creator`. [V-doc `docs/instructions/CREATOR_FEE_SHARING.md`, `docs/PUMP_CREATOR_FEE_README.md`, PUMP-IDL]
  - Ese campo significa "a dónde van hoy los fees de creador".

## Bonding curve

- **PDA**: seeds `["bonding-curve", mint]` bajo el programa pump. [V-doc] [V-vivo]
- **Método**: `getAccountInfo(<pda>, {"encoding":"base64"})`; el RPC no la parsea. Los tokens de la curva están en la ATA(bonding_curve, mint) del programa de token del mint.
- **¿Es moneda de pump?** La PDA existe, `owner` = pump y arranca con el discriminator `17b7f83760d8ac60`. [I], consistente con las muestras.
- **Layout** (offsets calculados del IDL y chequeados contra la cuenta viva de 166 bytes):

| Offset | Campo | Tipo |
|---|---|---|
| 8 | `virtual_token_reserves` | u64 |
| 16 | `virtual_quote_reserves` (antes `virtual_sol_reserves`) | u64 |
| 24 | `real_token_reserves` | u64 |
| 32 | `real_quote_reserves` (antes `real_sol_reserves`) | u64 |
| 40 | `token_total_supply` | u64 |
| 48 | `complete` | bool |
| 49 | `creator` | pubkey |
| 81 | `is_mayhem_mode` | bool |
| 82 | `is_cashback_coin` | bool |
| 83 | `quote_mint` | pubkey |
| 115 | `creator_fee_bps` | u64 |
| 123 | `can_edit_creator_fee` | bool |
| 124 | `is_holder_reward` | bool |
| 125 | `creator_fee` | u64 |
| 133 | `protocol_fees` | u64 |
| 141 | `depth` | u8 |
| 142 | `initial_virtual_quote_reserves` | u64 |
| 150 | `post_complete_base_out` | u64 |
| 158 | `post_complete_quote_in` | u64 |

- **Trampas**:
  - Tamaños vistos: 150 bytes (moneda 2025) y 166 (2026). Campos faltantes al final = cero. [V-vivo]
  - Después de migrar, la cuenta sigue existiendo con `complete = true` pero **las cuatro reservas en 0**. El estado histórico sale de los eventos. [V-vivo]
  - `complete == true` no dice si ya migró: la migración es una llamada aparte. Mirar la PDA del pool.
- Forma: `shapes/pump-bonding-curve-account.json`

## Compras en la curva y TradeEvent

| Instrucción | Discriminator | Args |
|---|---|---|
| `buy` | `66063d1201daebea` | `amount, max_sol_cost, track_volume, partial_fill` |
| `sell` | `33e685a4017f83ad` | `amount, min_sol_output` |
| `buy_exact_sol_in` | `38fc74089edfcd5f` | `spendable_sol_in, min_tokens_out, track_volume, partial_fill` |
| `buy_v2` | `b817ee6167c5d33d` | `amount, max_sol_cost, partial_fill` |
| `sell_v2` | `5df6823ce7e940b2` | `amount, min_sol_output` |
| `buy_v3` | `07051dc4f5176550` | `amount, max_sol_cost, partial_fill` |

También en el IDL: `buy_exact_quote_in_v2`, `buy_exact_quote_in_v3`, `sell_v3`, `multi_hop_curve_swap`. [V-doc PUMP-IDL] En vivo vi `buy` y `buy_v2`. [V-vivo]

- **No ramificar por variante de instrucción: leer el `TradeEvent`.**
- Discriminator `bddb7fd34ee661ee`. Campos útiles, en orden desde el inicio: `mint, sol_amount, token_amount, is_buy, user, timestamp, virtual_sol_reserves, virtual_token_reserves, real_sol_reserves, real_token_reserves, fee_recipient, fee_basis_points, fee, creator, creator_fee_basis_points, creator_fee, …, ix_name, …, quote_mint, quote_amount, …`. Lista completa en `notes/onchain.md`. [V-doc PUMP-IDL]
- **Trampas**:
  - Las reservas del evento son el estado **después** del trade; `sol_amount` no incluye fees. [V-vivo]
  - Evento de 2025-03: termina en `real_token_reserves`. Evento de 2026-11: completo, con `ix_name = "buy"` aunque la instrucción fue `buy_v2`. [V-vivo]
  - La compra v3 que completa la curva emite `TradeEvent` → `CompleteEvent` → `PostCompleteBuyEvent`; "the buyer's total is the `TradeEvent` amounts plus the `PostCompleteBuyEvent` amounts". [V-doc `docs/SYNTHETIC_MIGRATION.md`]
  - En monedas con quote distinto de SOL usar `quote_mint` / `quote_amount`; no lo inspeccioné.
  - Tx viejas pasan menos cuentas (12 en `buy` de 2025-03) y omiten args finales. [V-vivo]

## Cómo listar las primeras compras

1. Derivar la PDA de la curva.
2. `getSignaturesForAddress(<curva>, {"limit":1000})`; repetir con `"before": <última firma>` hasta que una página traiga menos de 1000. Orden: más nuevo → más viejo; `limit` entre 1 y 1000. [V-doc SOL-DOCS-SRC `rpc/http/getsignaturesforaddress.mdx`]
3. Invertir la lista; dentro de un mismo slot ordenar por `transactionIndex` ascendente.
4. Descartar `err != null`.
5. Por cada firma: `getTransaction(sig, {"encoding":"jsonParsed","maxSupportedTransactionVersion":1})` y juntar todos los `TradeEvent` self-CPI con `mint` igual al tuyo, en **todos** los grupos de instrucciones internas.

- **Trampas**:
  - Hay tx fallidas en la lista: 104 de 232 en la moneda de 2025. [V-vivo]
  - Volumen: la moneda de 2026 tuvo **7.915** firmas en la curva en ~2 h. Son 8 llamadas de paginado más miles de `getTransaction` para un replay completo. No hay opción "más viejo primero". [V-vivo]
  - `slot` y `blockTime` no son únicos. `transactionIndex` vino en vivo, pero no figura en la doc oficial del método. [V-vivo]
  - Trades vía routers o bots son CPIs anidados: la instrucción de pump está en `innerInstructions`. El `user` del evento puede ser un intermediario. [I]
  - Una tx puede tener varios trades; la tx de create suele traer la primera compra del creador (las dos muestras). [V-vivo]
- Forma: `shapes/solana-rpc-getSignaturesForAddress-pump-bonding-curve.json`

## Migración a PumpSwap

- "The LP tokens received from the PumpSwap pool are then burnt." La migración es idempotente y sin permisos: la puede llamar cualquiera. [V-doc `docs/PUMP_PROGRAM_README.md`]

| Instrucción | Discriminator | Cuentas | Visto |
|---|---|---|---|
| `migrate` | `9beae792ec9ea21e` | 25 en IDL (24 pasadas en 2025-03); solo SOL | 2025-03-31, log `Instruction: Migrate` |
| `migrate_v2` | `bbcb121fceedfe29` | 27 en IDL + 2 extra = 29 pasadas | 3 de 3 muestras del 2026-11-12, log `Instruction: MigrateV2` |

- **Evento**: `CompletePumpAmmMigrationEvent`, discriminator `bde95db95c94ea94`, campos `user, mint, mint_amount, sol_amount, pool_migration_fee, bonding_curve, timestamp, pool, quote_mint`. [V-doc PUMP-IDL] [V-vivo] En la misma instrucción el AMM emite `CreatePoolEvent`.
- **PDA del pool** [V-doc PUMP-IDL, `docs/PUMP_SWAP_CREATOR_FEE_README.md`] [V-vivo, coincide con el ejemplo de la doc y con las dos migraciones]:
  - `pool_authority = PDA(["pool-authority", mint], pump)`
  - `pool = PDA(["pool", u16le(0), pool_authority, base_mint, quote_mint], pAMM)`; `quote_mint` = `So11111111111111111111111111111111111111112` en monedas SOL.
  - `lp_mint = PDA(["pool_lp_mint", pool], pAMM)` (mint Token-2022, 9 decimales).
- **Hecho "migró a PumpSwap"**: `getAccountInfo(pool)` existe, `owner` = pAMM, `Pool.creator == pool_authority`, `Pool.base_mint == mint`. No hace falta historial.
- **Cómo encontrar la tx**: `getSignaturesForAddress(pool_authority)`; esa PDA solo se toca en intentos de migración (12 firmas en la moneda de 2025, 9 fallidas). Tomar la exitosa más vieja que tenga el evento. [V-vivo]
- **Trampas**:
  - Cualquiera puede crear pools **no canónicos** del mismo mint. Solo vale la PDA de arriba. [V-doc]
  - Existe el `migrate_v2` vacío: una tx exitosa con 55.575 CU y cero instrucciones internas. Identificar la migración por el evento, no por la instrucción. [V-vivo]
  - Desde cuándo se usa `migrate_v2`: NOT FOUND.
- Forma: `shapes/solana-rpc-getTransaction-pump-migrate.json`

## Quema del LP y cómo verificarla

Qué hace la instrucción de migración [V-vivo, mismo patrón en `migrate` 2025 y `migrate_v2` 2026]: el `create_pool` del AMM mintea el LP a la ATA(pool_authority, lp_mint); dentro de la misma instrucción de pump viene un `burn` de Token-2022 por exactamente ese monto y un `closeAccount` de esa cuenta. Se quema, no se bloquea. [V-doc + V-vivo]

- **A. En la tx de migración**: en las instrucciones internas buscar `programId` Tokenz…, `parsed.type == "burn"`, `parsed.info.mint == lp_mint`, `parsed.info.authority == pool_authority`, `parsed.info.amount` igual al `mintTo` previo sobre `lp_mint`.
- **B. Estado actual**:
  - `getTokenSupply(lp_mint)` → `result.value.amount`. `"0"` = no existe LP (moneda 2026).
  - `getAccountInfo(ATA(pool_authority, lp_mint, Token-2022))` → `null`.
- **Trampas**:
  - `Pool.lp_supply` **no** es el LP circulante: "is the total supply of the `lp_mint` without burns and lock-ups". [V-doc `docs/PUMP_SWAP_README.md`]
  - Terceros pueden depositar después y tener LP retirable. Moneda 2025: `Pool.lp_supply 4194352106721`, supply del LP mint `919287139`, todo en una cuenta ajena a pump. [V-vivo]
  - Para listar holders de LP sin `getTokenLargestAccounts`: `getProgramAccounts(Tokenz…, memcmp offset 0 = lp_mint)`; funcionó en el RPC público (5 cuentas). [V-vivo]
  - Fracción retirable ≈ `lp_mint.supply / Pool.lp_supply`. [I], no leí la matemática de `withdraw`.

## Liquidez real vs reservas virtuales (init_boost)

- **Hecho**: cuánto SOL hay de verdad en el pool.
- **Método y campo**: `getAccountInfo(Pool.pool_quote_token_account, jsonParsed)` → `…info.tokenAmount.amount`; aparte, `Pool.virtual_quote_reserves` (i128, offset 245 de la cuenta `Pool`).
- El precio usa `effective_quote_reserves = pool_quote_token_account.amount + Pool::virtual_quote_reserves`; `virtual_quote_reserves = boost_reserves − protocol_fees − creator_fees` y puede ser negativo. [V-doc `docs/PUMP_SWAP_README.md`, `docs/VIRTUAL_QUOTE_RESERVES_FEE_ADJUSTMENT.md`]
- **Boost**: en las tres muestras de 2026 la migración hace CPI a `init_boost` (`8ce9215e845ac28f`) del AMM. En la moneda SOL: 17,584505866 SOL salieron de la vault del pool a una boost vault (`PDA(["boost_vault", pool], pAMM)`), el pool quedó con 67,778711654 SOL y `virtual_quote_reserves = 17584505866`. [V-vivo] [V-doc AMM-IDL]
- El AMM-IDL tiene `boost_buy_and_burn`, firmado por `GlobalConfig.boost_authority`. No hay doc en prosa: que el SOL del boost se use para recomprar y quemar es [I].
- **Trampa**: `PUMP_SWAP_README.md` todavía dice que el campo "is `0` on all pools today"; está desactualizado. En vivo: `−752854` en el pool de 2025 (igual a `−creator_fees`).

## Migración histórica a Raydium

- "`withdraw(withdraw_authority, mint)` is a now-disabled instruction which allowed the `withdraw_authority` pubkey to withdraw the liquidity of a completed bonding curve and migrate it to Raydium from an off-chain server." [V-doc `docs/PUMP_PROGRAM_README.md`]
- `withdraw` no está en el IDL actual. En PUMP-IDL-2025-04: discriminator `b712469c946da122`. [V-doc]
- **Regla para distinguir** [I, no probada en vivo]: con `complete == true`, si existe la PDA canónica del pool → PumpSwap; si no existe y el historial de la curva tiene un `withdraw` exitoso → era Raydium; si ninguna → completó y todavía no migró.
- Id del programa de Raydium, cómo hallar su pool, qué pasó con ese LP y la fecha de corte: NOT FOUND en fuentes oficiales de pump. La migración a PumpSwap más vieja que vi es del 2025-03-31.

## Cómo encontrar la transacción de create con solo RPC

**Recomendado: paginar la PDA de la curva, no el mint.**
1. Derivar la curva y paginar `getSignaturesForAddress` hasta el final.
2. La entrada más vieja con `err == null` (menor `slot`, después menor `transactionIndex`) es el create.
3. Confirmar: tiene una instrucción de pump con discriminator `181ec828051c0777` o `d6904cec5f8b31b4` y `accounts[0] == mint`.

| Camino | Costo observado | Estado |
|---|---|---|
| PDA de la curva, moneda 2025 | **1 llamada** (232 firmas) | [V-vivo] |
| PDA de la curva, moneda 2026 | **8 llamadas** (7.915 firmas) | [V-vivo] |
| Mint, moneda 2025 | **45 llamadas (45.000 firmas) y solo llegué al 2025-04-29**, un mes antes de la creación; corté ahí | [V-vivo] |

- Por qué funciona: la cuenta de la curva se crea dentro del create y su historial deja de crecer al migrar; el mint lo referencia cada transferencia y cada swap para siempre.
- **Trampas de `getTransaction`**:
  - Pasar siempre `"maxSupportedTransactionVersion": 1` (entero JSON). Con `0`, la tx de create de 2026 falla con `-32015` "Transaction version (1) is not supported by the requesting client". [V-vivo] [V-doc SOL-DOCS-SRC `rpc/http/gettransaction.mdx`]
  - `result.version` puede ser `"legacy"`, `0` o `1`; las tres aparecieron en vivo. Las v1 traen `message.transactionConfig` y no traen instrucciones de ComputeBudget.
  - En v0 con lookup tables y `jsonParsed`, `accountKeys[]` ya incluye las direcciones resueltas, con `source` igual a `transaction` o `lookupTable`. [V-vivo]
  - El paginado es secuencial: cada página necesita la última firma de la anterior.
  - Una tx basura podría nombrar la PDA antes de la creación; por eso el paso 3. [I]

## Inspección en vivo

Forma de cada llamada: `curl -sS https://api.mainnet-beta.solana.com -X POST -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"<MÉTODO>","params":<PARAMS>}'`. Las PDAs las derivé localmente y los datos de pump los decodifiqué con el IDL oficial. Log completo en `notes/onchain.md`.

**Moneda A, generación legacy** — mint `7LSsEoJGhLeZzGvDofTdNg7M3JttxQqGWNLo6vWMpump` (sale del ejemplo de `Pool` en PUMP-DOCS).
- Mint: owner Tokenkeg…, 82 bytes, authorities `null`, `supply "999203433930456"`, sin `extensions`.
- Curva `3MUkKMbuornHohtAtzrToSzqkj1gEEhQqYVz8sZnmQg1`: 232 firmas en una página, 104 fallidas. Cuenta de 150 bytes, reservas en 0, `complete true`.
- Tx de create `64aiyxEirauvgQbbQovRAWQvUscF1Qmz9s8mjWWEEWVkTcFfyxoYHvsLb5AESTRrL7MthLb1oo38NdKm95dkFmeU`: 2025-03-31 16:34 UTC, versión 0. Fee payer = `user` = arg `creator` = `5L5k7gtNLbeXdzpvNrFshg1E1id1ceUDfc6vPUTxp98q`. Instrucciones: ComputeBudget ×2, `create`, creación de ATA, `buy`. Compra del creador: `sol_amount 1000000000`, `token_amount 34612903225806`.
- Metadata Metaplex `DmwqzAppxfZoXLB3CXRxMxMWTkG2DSWeMfup9JBg7Kzx`: 607 bytes en base64, `is_mutable false`.
- Tx de migración `3xP4ZANkJexrT75PmWKEAA5bjhNnzJcK6JkV1pxwkHJZmMtt4KpB9tj3aw9fK6N7wRCCPGakkzYzhB76TRLXPGHN`: 2025-03-31 17:27 UTC, legacy. Última `buy` + `migrate` en la misma tx; `mintTo 4193388284700` de LP y `burn 4193388284700`.
- Pool `GseMAnNDvntR5uFePZ51yZBXzNSn7GdFPkfHwfr6d77J`, LP mint `6dpnPD6UWDw5hbJEuPQwnCCMba1JYwHANKuL6GQ6otAH` con supply `919287139`.

**Moneda B, generación `create_v2`** — mint `3tM2sPnYv5RytAUZHShFHzc9gUcSSDtfEemLWnhSpump`, encontrada desde la cadena listando firmas de la `withdraw_authority` de pump (`39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg`).
- Mint: owner Tokenz…, 416 bytes, authorities `null`, `supply "936391684020386"`, extensiones `metadataPointer` y `tokenMetadata` con authorities `null`. PDA de Metaplex: `null`.
- Curva `8DWZs2rHCiNa2JX5nnHbd87k6v5HD8MRh8iPPhqURMy4`: 7.915 firmas en 8 páginas. Cuenta de 166 bytes, `is_holder_reward true`, `creator` = PDA holder-rewards `6xs1Eznpx5A8BT1ej4RzV4MWo7E8kEmUShMqmQDm67QD`.
- Tx de create `2efKXQFuLH7R4md3VLhY9M5Qd4QrzGwfm7KyppFcvSntqdWrmMJwkmBMSQ2gqszhkFxoPireEi8UtfzKX62HcryM`: 2026-11-12 16:49 UTC, **versión 1**. Fee payer = `user` = arg `creator` = `5YastnoFsq2qGVxYi32mLBhhYrbQ9XBnSEbYEeASyZ75`; `CreateEvent.creator` = la PDA holder-rewards. Instrucciones: transfer, `create_v2`, creación de ATA, `buy_v2`, transfer.
- Tx de migración `nuYyniCCS7bgKr6aHZQcuYSqo4eYSDTkFVhWH8u2b8ogNzMV87A5UFiZW4MXuvGjrnkN3RyxAU1GbtC5mhLPoc1`: 2026-11-12 18:53 UTC, versión 0 con lookup table. `migrate_v2` con 50 instrucciones internas: `create_pool`, `mintTo 4193388351407`, `init_boost`, `burn 4193388351407`, evento.
- Pool `HePvL3uwEmmgPB7U3VRYNDMC6jsBf8FpQXkC919tMYN5`: `virtual_quote_reserves 17571687938`. LP mint `6yWW1LeuqqaohB7xvZQmPE6ryKMUMkBsbvHeGwkJnzJv`: supply `"0"`.

**Métodos bloqueados**
- `getTokenLargestAccounts` en `api.mainnet-beta.solana.com`: HTTP 429, `{"code": 429,"message":"Too many requests for a specific RPC call"}`, header `x-ratelimit-method-limit: 0`, en 5 intentos. En `solana-rpc.publicnode.com`: HTTP 403, `-32602` "Indexed requests require a personal token". La forma en `shapes/solana-rpc-getTokenLargestAccounts-public-rpc.json` es el ejemplo de la doc oficial.
- El resto (`getAccountInfo`, `getSignaturesForAddress`, `getTransaction`, `getTokenSupply`, `getTokenAccountsByOwner`, `getProgramAccounts` con un memcmp) respondió 200 siempre.

## No confirmado

1. Top holders por RPC público: `getTokenLargestAccounts` bloqueado; no probé `getProgramAccounts` por mint en una moneda con miles de holders.
2. Monedas legacy anteriores a 2025-03: no inspeccionadas. No sé si su metadata también es `is_mutable = false` ni si su `create` trae el arg `creator`.
3. Migraciones de la era Raydium: solo texto de la doc; la regla para distinguirlas no está probada.
4. Si `create` legacy sigue creando monedas hoy, y fecha de baja.
5. Boost: sin prosa oficial; propósito y relación con `supply < 1e15` inferidos.
6. Qué hace el modo mayhem; no inspeccioné ninguna moneda mayhem.
7. Garantía de que un mint Token-2022 de pump nunca trae otras extensiones.
8. `transactionIndex` en `getSignaturesForAddress`: presente en vivo, ausente de la doc; no sé si otros proveedores lo dan.
9. Casos `user` ≠ fee payer y `user` ≠ arg `creator`: documentados o posibles, no vistos.
10. Desde cuándo `migrate_v2` reemplazó a `migrate`.
11. Fórmula de la fracción retirable del LP.
12. Semántica de `sol_amount` en monedas con quote distinto de SOL.
13. Límites publicados del endpoint público: solo vi headers de respuesta.

## Páginas que no cargaron

- https://solana.com/docs/rpc/http/getsignaturesforaddress, `/gettokenlargestaccounts`, `/gettransaction`, `/getaccountinfo`, https://solana.com/docs/tokens/extensions y https://solana.com/llms.txt — HTTP 429 ("Vercel Security Checkpoint"). Leí el mismo contenido en SOL-DOCS-SRC.
- https://developers.metaplex.com/token-metadata/accounts — redirige a https://metaplex.com/docs/token-metadata/accounts, que dio HTTP 404. Usé MPL-SRC.
- https://github.com/pump-fun/pump-sdk — HTTP 404 (repo no público). Usé el tarball de npm.
- spl.solana.com: no lo intenté; lo cubrieron los repos de solana-program y SOL-DOCS-SRC.
