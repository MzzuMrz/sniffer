# 0036 · Cualquier token de Solana, no solo pump.fun

Fecha: 2026-11-25 · Estado: aceptada (autoridad técnica, 2026-11-25) · Amplía los ADR 0017, 0018 y 0033.

## Contexto

El modo live leía solo coins de pump.fun. `readToken` buscaba la bonding curve del mint. Sin curva, cortaba con
`not_pump`, y los nueve módulos respondían "Not a pump.fun coin… Live mode reads pump.fun coins only".

`POST /cases` solo verificaba que la dirección fuera un mint (hardening B12). Un mint de otro launchpad pasaba esa
verificación, consumía el análisis gratis de la semana y no mostraba nada. Así pasó con `4WSZ…nmeta` ("Final", $FINAL),
creado por el launchpad de MetaDAO.

El PRD deja afuera "otros launchpads". La autoridad técnica pidió que Sniffer funcione como buscador universal:
cualquier token de Solana tiene que poder analizarse.

## Decisión

**Ningún mint real se rechaza por no ser de pump.fun.** `readToken` sigue leyendo en una sola llamada el mint, la
metadata, la curva y el pool. Con curva, el camino de pump.fun no cambia. Sin curva, el token se lee a partir de la
creación de su mint:

- **La creación.** Es la transacción que ejecutó `InitializeMint` o `InitializeMint2` (SPL Token o Token-2022)
  sobre este mint. Se busca entre las primeras 10 transacciones exitosas del mint, con la misma llamada y el mismo
  costo que la página de la curva en pump.fun. Si no aparece ahí, el token queda `unavailable` con un gap, igual
  que un coin de pump.fun sin su `create`.
- **El deployer.** Es la wallet que firmó y pagó esa transacción. Un launchpad que paga las creaciones de sus
  usuarios aparece en su lugar, y la nota del overview lo dice.
- **El launchpad.** Es el launchpad conocido cuyo programa corrió en esa transacción. Es un hecho de la chain, con
  los program ids verificados el 2026-11-25 en `src/live/launchpads.ts`: pump.fun, Raydium LaunchLab (incluye
  bonk.fun), Meteora DBC (incluye Bags, Believe y Jupiter Studio), Moonshot y MetaDAO v0.7. Si no corrió ninguno,
  queda `null` y se muestra "none identified".
- **Lo que es solo de pump.fun no se lee:** curva, migración, ventana de lanzamiento (ADR 0033) y burn del LP.
  `bonding_curve`, `migrated_at`, `pool` y `lp_burned` quedan en `null`. El overview y security muestran un gap
  abierto que lo dice: "The launch on MetaDAO was not read: Sniffer reads the bonding curve, the migration, the
  launch window and the LP burn of pump.fun coins only…". No marca el módulo como `partial`.
- **Lo demás se lee igual que en cualquier token:** holders, fondeo, traza, deployer, social, mercado (DexScreener)
  y los chequeos de mint y freeze authority, metadata y extensiones.

**Cambios en los facts.** `Token.launchpad` pasa de `"pump.fun"` a texto o `null`, y `Token.bonding_curve` admite
`null`. Los facts guardados siguen siendo válidos y el contrato no cambia, porque estos campos no salen en la API.
Los textos dependen de qué token es:

- Chips: `["Solana", launchpad]`.
- Fila Launchpad y nota del deployer, con su evidencia en la creación.
- La evidencia de la creación dice "mint creation, creator …" cuando no hay launchpad.
- La señal "Still on pump.fun's curve" sale solo si hay curva.

## Lo que se descartó

- **Rechazar en `POST /cases` los mints sin curva:** evitaba consumir el cupo, pero dejaba a Sniffer limitado a
  pump.fun.
- **Leer la mecánica de cada launchpad** (curvas de LaunchLab y DBC, presales de MetaDAO): cada uno tiene sus
  propias cuentas y eventos. Se agrega uno por uno cuando haga falta. Mientras tanto, el gap lo dice.
- **Tomar como deployer la mint authority inicial:** en un launchpad es una PDA del programa, no una persona.

## Consecuencias

- Los lanzamientos anteriores del deployer siguen siendo solo los de pump.fun (Parsed Events con `create` y
  `create_v2`), como ya decía la atribución del módulo.
- `finding.seen_before` dice "not over every token on Solana" en lugar de "not over all of pump.fun".
- El placeholder del front ("pump.fun mints end in pump") es copy de Thiago y no se tocó en este cambio.
- El stack publicado por el túnel corre una imagen anterior: necesita reconstruirse para tomar este cambio.
