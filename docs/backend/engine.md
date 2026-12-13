# Motor de evidencia

El motor arma, a partir de hechos crudos, lo que la pantalla muestra: links, grupos, hallazgos con su
nivel, gaps, chequeos, el trace de fondos y la historia social. Son funciones puras, sin I/O ni reloj:
los mismos hechos dan el mismo resultado. Se valida reconstruyendo el caso 0142 ($GRAIN) de
`web/js/data.js` y corriendo los casos B y C de `cases.md`.

```
CaseFacts (domain/facts.ts)
  -> analyzeCase (engine/analyze.ts): 32 reglas en orden, invariantes, alias (ADR 0013)
  -> CaseAnalysis (domain/analysis.ts)
  -> presentCase (presenters/index.ts) + CaseView (ADR 0016) + casos guardados
  -> payload de cada módulo, validado con su schema del contrato, y EVIDENCE
```

- `api/src/domain/`: hechos y análisis en Zod, crudos (direcciones y firmas completas, instantes ISO
  en UTC, montos como enteros en texto, `source` y `read_at` en todo dato leído).
- `api/src/engine/`: una regla por archivo en `rules/`, cada una con su `id` estable. Las reglas
  escriben a través de los constructores de `invariants.ts`, que tiran `InvariantError` antes de
  producir algo que rompa una regla de evidencia.
- `api/src/engine/config.ts`: todos los umbrales, con valor, unidad, fuente y por qué. Ninguna regla
  tiene un número propio.
- `api/src/text/`: plantillas con id y la política de lenguaje. Todo texto que sale del motor y de los
  presenters pasa por una plantilla, y la plantilla rechaza el texto que rompe la política.
- `api/src/format/`: el único módulo de formatos de pantalla (direcciones cortas, fechas, SOL,
  porcentajes, USD, duraciones).
- `api/src/presenters/`: un presenter por módulo, más EVIDENCE. Son el único código que conoce la forma
  del contrato.

## Reglas

Corren en este orden: links, grupos (que completan algunos caveats), trace, chequeos, historia social,
conflictos y fallas de fuentes y, al final, hallazgos, que leen todo lo anterior. El orden de los hallazgos es el
del summary.

| id | Qué detecta | Nivel | Umbral | Por qué |
| --- | --- | --- | --- | --- |
| `link.funding` | Transferencia directa de SOL entre dos wallets del caso | `fact` | `minFundingLamports`, `freshWalletHours` | La transacción prueba la transferencia. El caveat siempre dice que fondear no prueba dueño común (regla 2). |
| `link.token_transfer` | Transferencia directa del token, sin swap | `indication`, o `weak` debajo del mínimo | `freshWalletHours`, `minTokenTransferBps` | La transferencia es un hecho; la relación, una inferencia: nunca `fact`. Debajo del 0,1 % del supply es débil y no forma grupo. Si el receptor tenía historia propia y no usó los tokens (no los movió ni devolvió valor), se muestra y no forma grupo. Quien ya no tiene saldo sigue en el mapa (hardening, ADR 0008). |
| `link.mixed` | SOL en un sentido y token en cualquiera, entre el mismo par | `fact` | | Un solo link con las dos evidencias; el título nombra primero a quien mandó SOL. |
| `link.shared_service` | Dos wallets fondeadas por el mismo servicio etiquetado dentro de la ventana | `weak` | `sharedServiceWindowMinutes`, `evidenceGroupWindowMinutes`, `timingWindowSeconds` | Miles de personas retiran del mismo exchange (regla 3). Si además compraron juntas, se citan las compras. |
| `link.timing` | Dos holders que compraron dentro de la ventana o en el mismo slot, sin otro vínculo | `weak` | `timingWindowSeconds` | Una coincidencia no agrega nada a una transacción: no se crea si ya hay otro link entre ellas. |
| `group.components` | Componente conexa de links no `weak` con al menos dos holders actuales | (grupo) | | Un link `weak` nunca entra (regla 3). La wallet que fondea a dos o más miembros es el vínculo, no un miembro. Una transferencia que no puede unir grupos (no usada, receptor con historia) no entra, y dos clusters no se fusionan por un solo link entre miembros (hardening). |
| `trace.backward` | De dónde vino la plata del deployer y de cada funder de grupo | (gaps) | `traceDepthBackward`, `traceCoverage`, `traceMaxInflows` | Cada corte es un gap con su razón (regla 4): servicio (exchange, bridge, actividad de servicio), cuenta de programa, cobertura, profundidad, otro activo, sin entradas, historial no leído. "Sin entradas" solo con el historial leído hasta su primera transacción. |
| `trace.forward` | Adónde fue la plata de miembros y deployer después del lanzamiento, y lo que hicieron con ella las wallets a las que llegó | (gaps) | `traceDepthForward`, `traceMaxOutflows` | Un bridge o un exchange cortan la visibilidad: gap. También la profundidad, una cuenta de programa, las transferencias que no se siguen y las salidas no leídas. |
| `trace.hops` | La lista de saltos del módulo funding, en tres fases | | | Lo que siguió el trace, lo que hizo el deployer con el token y lo que los miembros sacaron por un servicio. |
| `check.curve_sanity` | Cotización implícita contra reservas observadas y tokens migrados contra supply inicial | (chequeo) | | Usa eventos reales y abre un gap si falta la cotización o no concilia la graduación. |
| `check.authorities` | Autoridades de mint y freeze, leídas de la cuenta | (chequeo) | | `unverified` con gap si la lectura falló: un chequeo que no corrió nunca es `clear`. |
| `check.metadata` | Si la metadata todavía puede cambiar | (chequeo) | | Igual: una lectura fallida es un gap y deja el módulo `partial` (caso C). |
| `check.transfer_fees` | Extensiones de Token-2022 que cobran o bloquean transferencias | (chequeo) | | Con SPL Token clásico no aplican y el chequeo queda `clear`. |
| `check.concentration` | Top 10 sin pools, curvas ni cuentas etiquetadas | (chequeo) | `concentrationDetectedPct` | `detected` arriba del umbral, `context` abajo. Ninguno es un veredicto. |
| `check.liquidity` | LP quemado, liquidez e impacto de vender una parte del supply | (chequeo) | `priceImpactSellPct` | Impacto medio en un pool de producto constante: vendido / (pool + vendido). |
| `check.third_party_score` | Puntaje de un tercero, con proveedor, qué mide y qué ignora | (chequeo) | | Nunca un puntaje propio (regla 6); el de terceros, con su fuente (regla 7) o un gap si no respondió. |
| `check.third_party_check` | El chequeo de un tercero sin puntaje (GoPlus), citado con proveedor, qué mide y qué no, página y fecha de lectura | (check) | — | Contraste, nunca combinado con lo propio ni con otro proveedor (regla 7). Si no respondió, gap `partial`; si no tiene nada del token, gap abierto (ADR 0020). |
| `check.offchain` | Asignaciones fuera de la chain | (chequeo) | | No se pueden verificar desde la chain: siempre `unverified` con gap. |
| `social.history` | Cuenta vinculada por id: usernames, bios, posts, capturas, huecos y timeline; en live, la cobertura de cada fuente y una cuenta cuyo username muestran dos ids | `fact` (dos ids) y gaps | `captureGapDays`, `timelineAfterLastPostHours`, `promotionWindowDays` | `deleted` solo con evento de borrado; si no, `inaccessible` con gap, y en live `captured` o `missing_later` con sus fechas. Ningún texto dice borrado (caso C, ADR 0019). |
| `sources.conflict` | Dos fuentes que no coinciden en un dato o una etiqueta | (gap) | | Quedan las dos, cada una con su fuente; nada se elige en silencio (regla 7, caso C). |
| `sources.unavailable` | Una lectura que no volvió: timeout, rate limit o error de un proveedor; o una fuente que respondió "no hay nada" | (gap) | | Regla 4: el módulo que la necesitaba queda `partial` con su gap; si la fuente respondió vacío, el gap es abierto y el módulo sigue completo. El puntaje de terceros y el módulo social redactan sus propias fallas. |
| `finding.accounting` | Reparto por destinatario, ventas observadas y conciliación de SOL | `fact`, (gaps) | | No equipara transferencia con venta; saldos y cobertura incompletos quedan abiertos. |
| `finding.common_funder_launch` | Una wallet fondeó al deployer antes del lanzamiento y a los miembros de un grupo | `fact` | | Cada transferencia es una transacción. No dice quién controla las wallets (regla 2). |
| `finding.two_way_flow` | El deployer le devolvió supply a quien lo fondeó | `fact` | | Valor en los dos sentidos. |
| `finding.post_vs_chain` | Un post de la cuenta vinculada al lado de lo que muestra la chain en ese momento | `fact` | | Se muestran lado a lado, sin calificar ninguno de los dos. |
| `finding.deployer_funder` | Quién fondeó al deployer para este lanzamiento | `fact` | | Servicio etiquetado (con su fuente), fondeador repetido o SOL que viene de vender otro token (caso C). |
| `finding.seen_before` | Una dirección del caso (creador, quien lo fondeó, miembro o fondeador de un grupo) que un caso anterior de Sniffer vio en uno de esos roles (memoria entre casos, ADR 0032) | `fact` | | La transacción del caso anterior lo prueba y se cita. Dice qué hizo la dirección, nunca quién está detrás; cuenta solo los tokens que Sniffer analizó, y el "por qué" lo dice. |
| `finding.upstream_wallet` | La wallet que le dio al fondeador el token que vendió | `hypothesis` | | La cadena no muestra que fondeó ni que controla al deployer: hipótesis con gap y con qué la confirmaría. |
| `finding.group_coordination` | Miembros de un grupo que recibieron SOL de su funder antes de su primera compra y compraron dentro de la ventana; el texto dice lo observado, nunca "acted in coordination" | `indication` | `coordinationWindowMinutes`, `freshWalletHours`, `evidenceGroupWindowMinutes`, `minFundingLamports` | Cada fondeo, anterior a la compra de su wallet: una ventana negativa no produce nada (auditoría P3). Siempre con la alternativa de un servicio de pagos u OTC (ADR 0008). |
| `finding.launch_cosigned` | Compras de otras wallets que el creador firmó, entre las primeras transacciones de la curva (ventana de lanzamiento, ADR 0033) | `fact` | | La firma lo prueba: la mandó la clave del creador, reciba quien reciba los tokens. Solo live: sale de la página que se lee para encontrar el create, sin créditos extra. |
| `finding.launch_fee_payer` | Compras de otras wallets cuyo fee pagó el creador, en la misma ventana | `fact` | | Pagar el fee de otra wallet es mandar esa transacción. |
| `finding.launch_same_block` | Wallets distintas del creador que compraron en el mismo bloque que la creación | `indication` | | Es la forma de comprar un lanzamiento antes que nadie, pero un bot de sniping también cae ahí: siempre con esa alternativa, nunca la palabra "bundle" como hecho. |
| `finding.deployer_pattern` | Cómo manejó el deployer su asignación en lanzamientos previos | `indication` | `patternMinLaunches`, `patternExitHours` | Con menos de tres lanzamientos no hay patrón (caso B). Lo pasado no dice nada de la intención. |
| `finding.launch_outcomes` | En cuántos lanzamientos previos el trading se apagó dentro de `launchFadeDays` desde la creación, según los volúmenes diarios de CoinGecko, y el pico más alto entre ellos (ADR 0037) | `indication` | `launchFadeDays`, `launchFadeMinShare`, `patternMinLaunches` | Solo con lanzamientos que tienen historia de mercado y que, al leerse, ya cumplieron el plazo. Habla si se apagó al menos la mitad. Cita la creación de cada uno; la alternativa dice que la mayoría de los tokens de un launchpad se apaga en días, lo cree quien lo cree. Solo live, con CoinGecko encendido. |
| `finding.common_source` | Valor en los dos sentidos entre deployer y fondeador | `hypothesis` | | Si los fondos de los dos pueden venir de un origen común, con lo que lo confirmaría. Nunca quién está detrás: la regla 2 prohíbe derivar o sugerir dueño común, también en una hipótesis. |
| `finding.sibling_launcher` | Otra wallet fondeada por el servicio donde empieza la cadena, que también lanzó tokens | `hypothesis` | | Compartir exchange no prueba nada (regla 3): hipótesis con gap. |
| `finding.earlier_launches` | Los lanzamientos previos del deployer; con uno solo, cuánto conserva | `fact` | | Caso B. |
| `finding.dev_buy` | Quién creó el token y cuánto compró en el create | `fact` | | La transacción de creación lo prueba. |
| `finding.authorities` | Qué pueden cambiar todavía las autoridades | `fact` | | Solo si se leyeron las dos cuentas; si una falló, no hay hallazgo y el chequeo dice qué no se sabe. |
| `finding.third_party_discrepancy` | Lo que un tercero dice de las autoridades, la metadata, el fee de transferencia o el supply y la lectura de la cadena contradice | `fact` | — | La lectura de la cadena queda como hecho; el hallazgo dice las dos cosas, con la cuenta y el slot. No concluye por qué difieren (ADR 0020). |
| `finding.account_promotions` | La cuenta vinculada promocionó lanzamientos previos con otros usernames | `indication` | `promotionWindowDays` | Una cuenta de promoción paga puede promocionar a cualquiera. Cita las capturas del perfil. |
| `finding.shared_service` | Los links `weak` de un servicio, como un hallazgo del mapa | `weak` | | Nunca más que `weak` y nunca un grupo (regla 3). |

Los módulos quedan `partial` si tienen un gap `source_unavailable`, `check_failed` o `trace_end` por un
límite propio (`depth`, `non_sol_asset`). Un corte por visibilidad (exchange, bridge) o por cobertura
es el final normal de un trace y deja el módulo `ready` (ADR 0012).

## Umbrales

| Umbral | Valor | Unidad | Fuente | Por qué |
| --- | --- | --- | --- | --- |
| `timingWindowSeconds` | 120 | s | ADR 0008 | Dos compras a menos de dos minutos, o en el mismo slot, son una coincidencia que vale mostrar como `weak`. Ventanas más anchas agarran el tráfico normal del día del lanzamiento. |
| `sharedServiceWindowMinutes` | 60 | min | ADR 0008, con los casos B y C | B espera el par a 39 minutos y ningún par a 3 días (holders 5 y 8); GRAIN y C tienen pares a dos minutos y a 98 segundos. |
| `evidenceGroupWindowMinutes` | 10 | min | ADR 0008 | Retiros o compras de un mismo patrón dentro de diez minutos son una sola evidencia (C: tres retiros en 3 minutos; GRAIN: tres compras en 3). Más separados, cada uno es la suya (B: 39 minutos). |
| `coordinationWindowMinutes` | 10 | min | ADR 0008 | Fondeo común y compras dentro de diez minutos son indicio de coordinación, siempre con su alternativa. |
| `minFundingLamports` | 10000000 | lamports | ADR 0008 | Menos de 0,01 SOL es polvo o spam de memo: nunca crea fondeo. |
| `minTokenTransferBps` | 10 | basis points of supply | ADR 0008 (enmienda de hardening) | Una transferencia del token por debajo del 0,1 % del supply es débil y no entra en ningún grupo: recibir es unilateral, y en la fase 1 676 de 1.208 links de token eran de menos de 0,05 %. |
| `freshWalletHours` | 24 | h | ADR 0008 | Una wallet cuya primera transacción es de menos de un día antes del movimiento es nueva. Es un dato del link, nunca un link. |
| `traceDepthBackward` | 3 | saltos | prd-answers.md (9), ADR 0012; `TRACE_DEPTH_BACKWARD` en live | Desde el deployer y cada funder, tres saltos llegan al origen en GRAIN (exchange, salto, funder) y acotan el costo. |
| `traceDepthForward` | 3 | saltos | prd-answers.md (9), ADR 0018; `TRACE_DEPTH_FORWARD` en live | Desde el deployer y los miembros, tantos saltos como hacia atrás (prd-answers.md); el ADR 0012 tenía dos. GRAIN, B y C salen iguales con los dos valores. |
| `traceCoverage` | 0.9 | fracción | ADR 0012 | Por wallet se siguen las entradas que suman el 90 % de lo que movió hacia el caso; el resto es un gap con monto y origen. |
| `traceMaxInflows` | 5 | entradas | ADR 0012 | Como mucho cinco entradas por wallet, para acotar el costo por caso. |
| `traceMaxOutflows` | 5 | salidas | ADR 0018 | Hacia adelante, las cinco transferencias de SOL más grandes de cada wallet; las demás son un solo gap por wallet, con cantidad y total. |
| `patternMinLaunches` | 3 | lanzamientos | `contract-changes.md`, caso B | Con menos de tres lanzamientos previos no hay patrón que describir; `deployer.pattern` lo dice. |
| `patternExitHours` | 24 | h | criterio de `deployer.pattern` en `data.js` | El patrón cuenta lanzamientos en los que el deployer vendió toda su asignación dentro de las 24 h. |
| `launchFadeDays` | 7 | d | ADR 0037 | Un lanzamiento previo se apagó si su último día activo (volumen de al menos el 1 % de su día de más volumen, según CoinGecko) cayó a menos de siete días de su creación. Los de menos de siete días al leerse no cuentan. |
| `launchLongDays` | 30 | d | ADR 0038 | El perfil del deployer dice también cuántos lanzamientos previos seguían operando de verdad a los treinta días de su creación, el plazo más largo del estudio de supervivencia. Los de menos de treinta días al leerse no cuentan. |
| `launchFadeMinShare` | 50 | % de los lanzamientos | ADR 0037 | El finding habla si se apagó al menos la mitad de los lanzamientos con historia de mercado; menos es lo habitual, no algo de este deployer. |
| `holderMapMinPct` | 2 | % del supply | legibilidad del mapa | Los holders de 2 % o más se dibujan aunque no tengan links; los más chicos, solo si un link o un rol los pone en el mapa. |
| `concentrationDetectedPct` | 20 | % del supply | casos B y C; `research/landscape.md` | B (9,8 %) es contexto y C (23,6 %) es `detected`. El chequeo público de GMGN usa 30 %, pero esta cifra ya excluye pools y cuentas etiquetadas. |
| `priceImpactSellPct` | 2 | % del supply | chequeo de liquidez de `data.js` | El chequeo dice qué le hace al precio vender esta parte del supply en el pool. |
| `shallowLiquidityRatio` | 0.1 | liquidez / market cap | chequeo de liquidez de `data.js` | Con liquidez menor a un décimo del market cap el pool se describe como poco profundo; si no, como profundo. Es una descripción, no un veredicto. |
| `captureGapDays` | 14 | días | historia social | Dos capturas a más de dos semanas dejan una ventana en la que no se sabe qué cambió: es un gap. |
| `timelineAfterLastPostHours` | 24 | h | historia social | El timeline social muestra los eventos onchain desde el create hasta un día después del último post relevante. |
| `promotionWindowDays` | 3 | días | historia social | Un post que nombra un token dentro de los tres días de su creación cuenta como promoción de ese lanzamiento. |
| `clusterChangePct` | 0.5 | % del supply | `domain-model.md`, regla `token.group_share_change` | Lo consume el motor de watches (etapa 9). |

Cada umbral tiene un test en su borde (`engine/thresholds.test.ts`): el valor que todavía cuenta y el
siguiente que ya no. Los de trace (`traceDepthBackward`, `traceDepthForward`, `traceCoverage`,
`traceMaxInflows`), `holderMapMinPct`, `priceImpactSellPct`, `shallowLiquidityRatio`,
`timelineAfterLastPostHours` y `clusterChangePct` todavía no tienen test de borde: se ejercitan con
GRAIN, B y C, pero no en el límite.

## Invariantes

| Regla (PRD) | Dónde se valida | Test |
| --- | --- | --- |
| De oro: link y hallazgo con evidencia o gap | `makeLink`, `makeFinding` (un `fact` necesita evidencia, no alcanza un gap) | `invariants.test.ts` |
| 1. Link sin transacción entre sus dos wallets: solo `weak` | `checkLink`: un link no `weak` necesita una transacción citada que mueva valor entre sus extremos | `invariants.test.ts` |
| 2. Fondeo compartido no afirma dueño común; el caveat lo dice | `checkLink` exige `FUNDING_CAVEAT` en todo link `funding`; la política rechaza "same owner", "controls both" fuera de una hipótesis | `invariants.test.ts`, `policy.test.ts` |
| 3. Servicio etiquetado: `weak`, nunca en un grupo | `checkLink` (`shared_service` y `timing` solo `weak`), `makeGroup` (rechaza links `weak` y cuentas conocidas) | `invariants.test.ts`, caso B |
| 4. Todo corte del trace es un gap | `makeGap` exige `reason` en un `trace_end`; `makeCheck` exige gap en un chequeo `unverified` | `invariants.test.ts`, casos B y C |
| 5. Todo dato con fecha de lectura | schemas: `read_at` obligatorio en hechos, evidencia, grupos y chequeos | `invariants.test.ts` |
| 6. Sin veredicto ni puntaje propio | plantillas (`text/templates.ts`) y constructores pasan la política; el schema de chequeo no tiene puntaje | `policy.test.ts`, `invariants.test.ts` |
| 7. Datos de terceros con su fuente | schemas: `label_source` y `source` obligatorios; `makeCheck` exige fuente al puntaje | `invariants.test.ts` |

## Política de lenguaje

`text/policy.ts` prohíbe como palabra los términos de veredicto (scam, rug, insider, fraud, honeypot,
safe, guaranteed, legit, trustworthy, clean, dump, ponzi, red flag, "our score" y variantes) y buy o
sell solo como consejo ("should buy", "buy signal", "strong sell", "sell now"…). Describir un trade
("bought 6.9%", "sells 2.0% for 38.40 SOL") está permitido. Afirmar dueño común solo se permite en una
hipótesis. La única excepción son las palabras de una fuente: citas de evidencia marcadas con `quote()`
(se muestran entre comillas) y valores de terceros marcados con `verbatim()` (una etiqueta, un bio).

`policy.test.ts` corre la política sobre todas las plantillas con sus ejemplos y sobre todo el texto
emitido para GRAIN, B y C, tal como la plantilla lo produjo y tal como llega al payload. No tiene
excepciones fuera de esas marcas.

## GRAIN desde hechos

`domain/fixtures/grain.ts` escribe el caso 0142 como hechos crudos, a partir de EVIDENCE y FIXTURE de
`data.js`:

- Direcciones y firmas sintéticas completas, válidas en base58, cuya forma corta es la del fixture. El
  mint de `data.js` decodifica a 31 bytes: es la única excepción declarada, y los schemas lo validan
  con un sustituto válido.
- Cada transacción de EVIDENCE, más lo que FIXTURE afirma sin evidencia: los retiros de b7 y c22, la
  venta de Hq7m del 03-15, los lanzamientos MOSS, TALLOW y BRINE con sus ventas, los de Kp2v, el
  historial del perfil, las 23 capturas (la 1 y la 7 son de los posts), las lecturas de mercado y el
  evento de borrado de S-02.
- Los alias previos son los de `data.js` (E-01 a E-16, S-01 y S-02, ADR 0013). La evidencia nueva que
  cita el motor toma E-17 en adelante y S-03 en adelante, en orden temporal.
- `domain/fixtures/grain-view.ts`: la vista guardada del caso (claves de nodo, posiciones, wallet foco y
  nombres de los links, ADR 0016) y los casos guardados del usuario (0142, 0139 y 0128).

## Diferencias con data.js

`api/src/presenters/grain-differences.ts` es la lista cerrada. El test de reconstrucción aplica la
lista a `data.js` y exige que la salida del motor sea igual al resultado, orden de claves incluido; y
que, sin la lista, difieran exactamente esas rutas. Una entrada cuyo valor `data.js` ya tiene hace
fallar el test: la lista no puede quedar vieja. La paridad, el cliente HTTP y el e2e cargan el mock con
la misma lista aplicada y comparan todo lo demás exacto.

| id | Qué cambia | Tipo | Por qué |
| --- | --- | --- | --- |
| D-01 | El caveat de f-w2 y f-w3 empieza con la frase de la regla 2 | texto | Regla 2. `data.js` la dice solo en f-subj; en los otros dos la reemplaza por otro caveat, que se conserva después. |
| D-02 | La razón de f-w3 dice "on the bonding curve" | texto | Redacción: una plantilla para todos los links de fondeo. `data.js` lo dice en f-w2 y no en f-w3, con los mismos hechos. |
| D-03 | El timeline social dice "three wallets" (no "fresh") y el indicio de coordinación "one of them with no earlier history" | texto | No derivable: `data.js` se contradice. Los links dicen que solo E41x no tenía actividad previa; el timeline y el summary dicen que las tres. Los hechos siguen a los links. |
| D-04 | El link b7-c22 cita E-27 | ev | Regla de oro: en `data.js` no tiene evidencia ni gap. E-27 son los dos retiros del exchange. |
| D-05 | "2,306 others" en vez de "2,304 others" | valor | No derivable: `data.js` resta los 13 nodos del mapa, pero dos (deployer y Hq7m) tienen 0 % y no son holders. |
| D-06 | Impacto de vender 2 %: "about 8%" en vez de 7 % | valor | No derivable: con el pool en 21,7 %, 2 / 23,7 = 8,4 %. Ninguna lectura de los hechos da 7 %. |
| D-07 | La conexión del funder cita también E-17 y E-20 | ev | Regla de oro: el texto dice que fondeó al deployer antes de MOSS y TALLOW; esas son las transferencias. |
| D-08 | La hipótesis de Kp2v cita E-23, E-24 y E-26 (deployer y summary) | ev | Regla de oro: su fondeo desde el exchange y sus dos lanzamientos. La pregunta abierta sigue siendo el gap G-07. |
| D-09 | Indicios e hipótesis del summary citan su evidencia | ev | Regla de oro. Coordinación: fondeos, compras y la transferencia entre miembros; patrón: creates y ventas de MOSS y TALLOW; mismo operador: el flujo en dos sentidos. |
| D-10 | Las promociones citan S-03 y S-04 (overview y summary) | ev | Regla de oro: las capturas del perfil como @mossmarkets y @tallow_sol muestran las promociones. S-01 es un post posterior que no nombra esos lanzamientos. |
| D-11 | Gap nuevo en el summary: el fondeo del deployer termina en el exchange | extra | Regla 4. El caso B tiene el mismo gap (su G-01). |
| D-12 | "31 items" en vez de "18 items" | valor | No derivable: es la evidencia que tiene el caso, que suma la de D-04 y D-07 a D-10 (sin las lecturas de cuenta, hasta C15). |
| D-13 | La referencia de E-12 termina en d4c9 | valor | No derivable: `data.js` la acorta a 7be2…d4c0, y 0 no es un carácter base58. |
| D-14 | Evidencia nueva: E-17 a E-27, S-03 y S-04 | extra | Consecuencia de D-04 y D-07 a D-10, y de los tres lanzamientos previos (E-18, E-21, E-25). |
| D-15 | Las dos hipótesis del summary hablan del origen de los fondos ("may come from a common source upstream of 8eZ1…44dQ", "may come from the same chain of wallets as the deployer's"), no de quién está detrás | texto | Regla 2, como la fija la fase 2: ningún texto de links, hallazgos ni summary afirma o sugiere que dos wallets tienen el mismo dueño, tampoco una hipótesis. Misma evidencia y mismo "Would be supported by". |
| D-16 | Los dos links de transferencia de token son `indication`, no `fact`; el caveat de w2 -> w4 dice por qué suma a w4 (wallet nueva, supply real) sin llamarlo evidencia fuerte | valor | Regla 1 como la lee el hardening (ADR 0008 enmendado): la transferencia es un hecho, la relación es una inferencia y el receptor no puede rechazarla. |
| D-17 | La coordinación dice lo observado: cuántas wallets recibieron SOL del funder, entre qué horas y en cuánto compró cada una después de su fondeo | texto | Regla 6 (auditoría P3): "acted in coordination" funciona como veredicto. Mismo nivel y evidencia. |
| D-18 | El patrón del deployer, en números ("In 2 of its 3 earlier launches, the deployer sold its entire allocation within 24 hours") | texto | Regla 6: "a pattern of fast, full exits" funciona como veredicto. |
| D-19 | El bloque de hechos del summary se titula "Facts" | texto | Regla 6: "Verified" se lee como juicio sobre el token. |
| D-20 | La concentración dice qué une al grupo ("joined by one common funder and one direct token transfer between them") | texto | Regla 6: "related wallets" afirma una relación. |
| D-21 | La cuenta vinculada por la metadata dice quién la listó ("listed by the token's creator; it does not show that the account took part") | extra | No derivable de las reglas: lo pide el hardening (auditoría III), porque el creador puede listar cualquier cuenta. |

| D-22 | Retorno al funder con ambas patas citadas; transferencias separadas de ventas directas | texto y evidencia | Un destino distinto o dos salidas no prueban un retorno; la hipótesis identifica el ingreso pendiente. |
| D-23 | Inmutabilidad limitada a campos onchain; denominador explícito en la compra del timeline | texto | Una URI inmutable no fija su contenido remoto; supply inicial y actual no son intercambiables. |
| D-24 | Tiempos de venta en lanzamientos anteriores | texto | Los timestamps permiten distinguir la primera venta, el tramo observado y el momento en que las ventas alcanzaron el tamaño de la asignación. |

## Casos B y C

`engine/cases-bc.test.ts` compara links (par, tipo, nivel, evidencia), grupos, hallazgos (módulo,
nivel, evidencia, gaps), gaps (módulo, tipo, tag, evidencia), chequeos, estados de módulo y alias con
los bloques JSON de `cases.md`, y tiene una aserción por cada ítem de "El motor NO concluye". Los ids
de gap son la numeración propia del motor; se comparan por contenido.

El motor agrega a lo que dice `cases.md` una lista cerrada (`EXTRAS` en el test):

- B y C: el chequeo `transfer_fees` (`clear`: SPL Token clásico). Corre en todo caso.
- C: el chequeo `offchain_allocations` y su gap `unverifiable`. La regla 4 lo pide siempre; `cases.md`
  lo lista en B (G-02) y no en C.

Los textos de `cases.md` usan nombres de narración ("wallet X", "K1"); el motor usa direcciones cortas.
Se comparan nivel, evidencia y gaps, no la redacción.

## Límites conocidos

- Otro token que no es el del caso se lee con los decimales del token del caso (los mints de pump.fun
  usan 6). Con datos reales se lee la cuenta del mint.
- La evidencia `account` (lecturas de mint y metadata) existe en el análisis pero no se muestra hasta
  que se apruebe C15 de `contract-changes.md`.
- Los presenters de pool y curva toman el nombre del venue de su etiqueta ("PumpSwap", "pump.fun bonding
  curve"); una etiqueta con otro formato se muestra tal cual.
- **El demo muestra más de lo que entrega live** (medido el 2026-11-17 sobre `threadline_labels`, último
  armado de cada caso): `finding.sibling_launcher` dispara en GRAIN (caso 0142, módulos deployer y summary)
  y en **0 de los 20 casos live**. La regla solo mira destinatarios que ya están en los hechos del caso
  (`finding-sibling-launcher.ts:36-39`), y live no lee los otros clientes del servicio donde empieza la
  cadena. Hasta que exista la memoria entre casos (etapa 3 del plan de producto), el ejemplo no debería
  prometerlo como algo que todo caso trae.
- **Cobertura de holders**: links y fondeo se leen para los 20 mayores holders (`TOP_HOLDERS`). Desde el
  2026-11-17 un holder list más largo deja un gap abierto en holders que dice cuántos quedaron afuera y qué
  % del supply tienen (`beyondTopHolders`, `live/live-source.ts`). El fondeo de cada holder sale de sus
  primeras transacciones (`firstTransactions`): falta confirmar qué dice el motor cuando ahí no hay
  ninguna entrada de SOL antes de escribir un gap propio.

## Modo live (fase 1)

Con `DATA_MODE=live` el motor corre sobre hechos leídos de la cadena (ADR 0017), con las mismas reglas
de links y grupos. Tres cosas son propias de este modo:

- **Etiqueta `high_activity`.** Una wallet sin etiqueta de terceros que firmó 100 transacciones o más
  en la hora alrededor de su transferencia a una wallet del caso. El motor la trata como servicio
  (regla 3): links `weak`, nunca un grupo. Cubre la falta de la Wallet API en el plan actual.
- **`sources.unavailable`.** Toda lectura que falló es un gap del módulo que la necesitaba, y el
  módulo queda `partial`.
- **Análisis acotado (`scopeToLive`).** Se descartan hallazgos y gaps de módulos que todavía no son
  live, y el trace de fondos. Sus hechos no se leyeron, y el motor trata sus hechos como completos.
  En la fase 2 el alcance es por módulo (ver abajo).

Lo que midió `research/phase1-report.md` sobre 20 tokens reales, sin cambiar reglas:

- **Transferencias ínfimas del token.** Una transferencia directa del token es un link `fact` sin
  importar el monto. El 56 % de los links del muestreo fueron transferencias de 0,0 % del supply,
  repartos masivos, y armaron clusters de hasta 81 wallets. Falta un mínimo, como los 0,01 SOL del
  fondeo.
- **Fondeador común fuera del caso.** Un fondeador común de varios holders que no tiene el token ni
  fondeó al deployer no es wallet del caso y no aparece. Casi siempre es un servicio, pero no siempre:
  el caso 1017 del informe muestra tres fondeos idénticos que el mapa no muestra.

Corregido por la revisión de casos reales: los links de fondeo dan día y hora cuando alguno de los dos
movimientos no es del día del lanzamiento, y los links mixtos ya no dicen "before launch" ni "later" si
no corresponde.

## Modo live (fase 2)

La fase 2 (ADR 0018) suma deployer, funding trace y summary en vivo. Cambia cómo el motor lee sus
hechos y cuatro cosas de las reglas:

- **Historial leído (`history_reads`).** Los hechos live dicen qué tramo del historial de cada wallet se
  leyó completo. El trace concluye solo sobre eso: "sin entradas de SOL" exige el historial leído hasta
  su primera transacción; si no, el corte es `not_read` y el motor anota el tramo que le falta
  (`needs`). Live lee esos tramos por rondas y vuelve a correr el motor. Los hechos de GRAIN, B y C no
  traen la lista: son un mundo cerrado y salen iguales (un test lo compara: GRAIN con todo leído da los
  mismos gaps, saltos y estados que sin la lista).
- **Cortes nuevos.** `not_read` (deja funding `partial`), `program` (cuenta que controla un programa:
  no se sigue) y `service_activity` (wallet con ritmo de servicio y sin etiqueta de terceros). Hacia
  adelante, el último salto que permite la profundidad se muestra y su destino es un corte `depth`; las
  transferencias que no entran en las 5 más grandes de cada wallet son un corte `coverage`. Varias
  transferencias al mismo servicio son un solo corte, y más de tres cortes `not_read` son un solo gap
  que nombra los tres primeros.
- **Polvo.** Menos de 0,01 SOL no es el fondeo del deployer ni hace a nadie su funder.
- **Dev buy.** Es la transferencia más grande del deployer a la curva en el create: el create también
  paga alquiler a la curva.

Lo que muestra cada módulo en live sale de sus lecturas (`SCOPE` en `live/live-source.ts`): deployer,
solo hallazgos del deployer; funding, los de holders y funding; summary, todos, y queda `partial` si
alguno de los módulos de los que sale lo está. Las lecturas que no se hicieron (presupuesto, límites de
páginas, scans que pararon antes) son gaps `source_unavailable` del módulo, con el motivo.

## Modo live (fase 3)

La fase 3 (ADR 0019 y 0020) suma social y el chequeo de GoPlus en vivo. El motor recibe tres hechos
nuevos, todos opcionales, así que GRAIN, B y C salen iguales:

- **`social_link`**: qué linkea la metadata del token en X (cuenta, post u otra cosa). Solo una cuenta
  arma `social`; un post linkeado no vincula ninguna cuenta.
- **`coverage`**: qué hizo cada fuente para social (`answered` con ventana, `nothing`, `failed`,
  `not_queried` con motivo). Lo no consultado es un gap `unverifiable`; lo vacío, un gap
  `capture_missing`; lo que falló ya es un gap `source_unavailable` por su lectura y deja el módulo
  `partial`.
- **`third_party_checks`**: lo que dice un tercero de authorities, metadata, fee de transferencia y
  supply, con proveedor, página y hora. `check.third_party_check` lo muestra citado y
  `finding.third_party_discrepancy` emite un hallazgo `fact` por cada diferencia con la cuenta del mint
  leída; la cadena queda como hecho.

En social, los posts vistos en capturas tienen dos estados nuevos: `captured` (una captura lo muestra;
dónde está hoy no se leyó) y `missing_later` (una captura posterior de la misma URL ya no lo muestra:
las dos fechas). Con X encendido, el estado de hoy de la cuenta entra como un perfil más, sin captura, y
su id manda. Social reúne además holders y deployer para la línea de tiempo onchain, y el summary suma
social.

## Modo explain

`GET /cases/{id}/modules/{module}?explain=1` (C18 de `contract-changes.md`, fuera del contrato) suma al
sobre un campo `explain` con, por cada link, hallazgo, gap y chequeo que el módulo muestra, la regla que
lo produjo, su evidencia, los hechos que leyó (firmas, cuentas en un slot, capturas, direcciones) y los
umbrales con su valor. Se arma con los presenters (`presenters/explain.ts`), se guarda con el resultado
de cada módulo y no cambia `data` ni `meta`.

## Cómo se agrega una regla

1. Un archivo en `engine/rules/` con `export const id` y `run(ctx)`, textos con `template()` y salidas
   con los constructores de `invariants.ts`.
2. Sus umbrales en `config.ts`, con unidad, fuente y por qué, y un test de borde en
   `thresholds.test.ts`.
3. Sumarla a `RULES` en `analyze.ts`, en el lugar que le corresponde, y a la tabla de arriba.
4. `pnpm verify`. Si cambia algo de GRAIN, la reconstrucción falla: o la regla está mal, o la
   diferencia se agrega a la lista cerrada con su razón, y acá.

C36 / ADR 0040 corrige D-05 (impacto medio vs caída spot) y D-20 (denominador total; PDAs desconocidas incluidas). D-22 exige ambas patas citadas para un retorno al funder, nombra el ingreso concreto sin resolver y separa ventas directas de transferencias. Los mocks originales no se modifican.

La segunda revisión de C36 también fija la unidad por activo al presentar movimientos: WSOL tiene
nueve decimales; un mint ajeno sin decimales leídos conserva sus unidades base. La condición de antiguo
holder requiere movimientos del token observados, no basta con una conexión de fondeo y saldo cero.
Los textos de seguridad describen autoridades/LP observados y distinguen metadata onchain de contenido
remoto. Estos límites se conservan en el PDF y en las regresiones del caso FUD.
