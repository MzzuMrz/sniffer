> Copia exportada el 11/11/2026 del Claude Doc vivo: https://claude.ai/artifact/3r2iSKgFSeCKAqG2fUvfz4. Los 2 diagrama(s) no se exportan; verlos en el doc.

# Threadline · PRD

Oct 20, 2026 · @Thiago

## Resumen

Threadline arma un expediente de investigación de un token de Solana a partir de un solo contrato pegado: token, holders, deployer, flujo de fondos y cuentas sociales, con la evidencia detrás de cada vínculo.

**Problema.** Hoy investigar un lanzamiento de pump.fun pide unas doce pestañas: mapas de holders, escáneres de seguridad, exploradores, archivos de redes. Cada herramienta muestra una parte, nadie cruza los datos y casi ninguna dice qué tan firme es cada conclusión.

**Propuesta.** Un caso por token, nueve módulos que leen las mismas direcciones, montos y fechas, y cada hallazgo etiquetado según cuánto lo respalda la evidencia (hecho, indicio, hipótesis, vínculo débil). Solo lectura, sin conectar wallet, sin señales de compra.

**Estado hoy.** Existe el frontend como mockup clickeable con un caso ficticio ($GRAIN, caso 0142), un video promo y un explainer de los módulos. El backend arranca de cero y lo construye otra persona; este PRD es el contrato entre las dos partes.

**Éxito (a definir con números):** tiempo desde pegar el contrato hasta tener el caso armado, porcentaje de vínculos con evidencia transaccional, y casos guardados por usuario activo.

## Usuarios y casos de uso

El usuario principal es quien investiga un token antes de escribir, publicar o decidir algo sobre él, y necesita poder mostrar de dónde sale cada afirmación.

| Perfil | Qué necesita | Qué valora |
| --- | --- | --- |
| Investigador onchain | Mapear clusters y seguir fondos rápido | Evidencia exportable, gaps marcados |
| Periodista | Entender un caso y citarlo sin equivocarse | Fuentes, fechas de lectura, lenguaje prudente |
| Trader cauto | Saber si un lanzamiento tiene señales raras | Resumen claro, sin veredictos de compra |

Flujos principales:

1. Pegar un contrato y obtener el caso armado con los nueve módulos.
2. Abrir un vínculo entre dos wallets y ver por qué existe, con sus transacciones y su advertencia.
3. Guardar el caso, agregar notas y volver después a comparar el snapshot con los datos actuales.
4. Vigilar un token, una wallet o una cuenta y recibir alertas cuando cambian.
5. Compartir una vista de hallazgos con fuentes y fechas, sin las notas privadas.

## Alcance v1

La v1 cubre tokens SPL de Solana lanzados en pump.fun, en modo solo lectura y con datos públicos.

**Entra:**

- Tokens de pump.fun, incluida la migración a PumpSwap.
- Los nueve módulos con datos reales, en el orden del mockup.
- Casos guardados, notas, snapshots fechados y vista compartible.
- Watchlists con alertas dentro de la app.

**No entra:**

- Otras chains y otros launchpads (Raydium directo, Moonshot, EVM).
- Conectar wallet, firmar transacciones o cualquier trading.
- Puntajes de seguridad propios o señales de compra y venta.
- Seguir fondos más allá de un bridge: la traza se marca como "visibilidad termina".
- Alertas por email, Telegram o push (quedan para después de la v1).

## Los nueve módulos

Cada módulo responde una pregunta y lee el mismo caso; la columna de datos dice qué tiene que entregar el backend.

| # | Módulo | Pregunta que responde | Datos que necesita | Fuente probable |
| --- | --- | --- | --- | --- |
| 01 | Token overview | ¿Qué es este token y qué sabemos? | Mint, metadata, creación, migración, market cap, volumen, liquidez, cantidad de holders | RPC, metadata de Metaplex, precio de un agregador |
| 02 | Holder connections | ¿Quién tiene el supply y qué wallets están vinculadas? | Top holders, cuentas conocidas, vínculos con tipo y transacciones, grupos | Indexer de transfers + motor de vínculos propio |
| 03 | Token security | ¿Qué pueden cambiar todavía las autoridades? | Mint y freeze authority, mutabilidad, programa del token, LP, concentración | RPC + cálculo propio |
| 04 | Deployer research | ¿Quién lo creó y qué más lanzó? | Firmante del create, su fondeo, otros tokens creados y qué hizo con cada asignación | Historial de transacciones del deployer |
| 05 | Funding trace | ¿De dónde vino la plata y a dónde fue? | Saltos de SOL y tokens con fecha, monto, tipo (transfer, swap, liquidez) y dónde se corta | Indexer + etiquetas de servicios (exchanges, bridges) |
| 06 | Social history | ¿Qué cuentas están vinculadas y qué dijeron? | Cuenta por ID, renombres, posts que mencionan el mint, capturas archivadas | API de X o scraping, Wayback y archive.today |
| 07 | Research summary | ¿Qué está establecido, sospechado y faltante? | Hallazgos de los otros módulos con nivel de evidencia y alternativas | Derivado, sin fuente externa |
| 08 | Watchlists y alertas | ¿Qué cambió desde la última vez? | Reglas por token, wallet o cuenta y eventos que las disparan | Webhooks del indexer + jobs periódicos |
| 09 | Casos guardados | ¿Dónde están mis notas y snapshots? | Casos, evidencia, notas, snapshot vs dato actual, link compartible | Base propia |

Los niveles de evidencia que todos los módulos usan son cuatro: **hecho** (transacción que lo prueba), **indicio** (patrón consistente con alternativa razonable), **hipótesis** (falta un dato para confirmarlo) y **vínculo débil** (solo timing o servicio compartido, no cuenta para grupos).

## Modelo de datos

Todo cuelga de un Case, y cada afirmación del frontend apunta a una o más Evidence; es la propuesta inicial y backend la puede cambiar.

| Entidad | Campos clave | Notas |
| --- | --- | --- |
| Case | id, token\_mint, opened\_at, last\_read\_at, status (open, closed, archived), owner\_id | Un caso por token y por usuario |
| Token | mint, name, symbol, decimals, supply, created\_at, launchpad, migrated\_at, pool, authorities, metadata\_mutable | Datos leídos de la chain, con fecha de lectura |
| Wallet | address, first\_seen, label, label\_source, kind (holder, deployer, funder, service) | Las cuentas conocidas (pools, exchanges, bridges) tienen label |
| Holding | case\_id, wallet, pct\_supply, read\_at | Foto del reparto en un momento |
| Link | id, from, to, type (shared\_funding, token\_transfer, timing, mixed), strength (fact, indication, hypothesis, weak), reason, caveat, evidence\_ids | El corazón del módulo de holders |
| Group | id, case\_id, wallet\_ids, pct\_supply, link\_ids | Solo se forma con links que no son weak |
| Evidence | id (E-01, S-01), kind (tx, social), timestamp, summary, tx\_signature o url, source | Lo que el usuario puede abrir y citar |
| Finding | id, case\_id, module, text, strength, evidence\_ids, alternatives | Alimenta el Research summary |
| Gap | id, case\_id, module, text | Lo que falta verificar; se muestra, nunca se oculta |
| Snapshot | case\_id, taken\_at, values | Para comparar con el dato vivo |
| Watch | id, owner\_id, target (token, wallet, account), rules | Reglas de alerta |
| Alert | id, watch\_id, fired\_at, text, evidence\_ids, seen | Eventos que dispararon una regla |
| Note | id, case\_id, author\_id, created\_at, text, evidence\_ids | Privadas, nunca entran en la vista compartida |

Regla de oro del modelo: ningún Link, Finding o Alert existe sin al menos una Evidence o un Gap que explique por qué falta.

## Fuentes y arquitectura

Propuesta inicial: la API encola un job por módulo, cada job lee sus fuentes y guarda links, findings y evidencia en Postgres, así un módulo lento no frena a los demás.

&#91;embedded content: arquitectura propuesta · API, dos servicios de jobs, cuatro fuentes\]

Vigilancia corre aparte: escucha webhooks del indexer y jobs periódicos, y solo escribe alertas. Los proveedores concretos de cada fuente siguen abiertos (ver Preguntas abiertas).

## Contrato de API

Una API REST en JSON donde armar un caso es asíncrono: el frontend pide el caso, recibe un id y va mostrando cada módulo a medida que está listo.

| Método | Ruta | Devuelve |
| --- | --- | --- |
| POST | /cases | Crea o reabre el caso de un mint; responde case\_id y el estado de cada módulo |
| GET | /cases/{id} | Resumen del caso y estado por módulo (queued, building, ready, partial, failed) |
| GET | /cases/{id}/modules/{module} | Los datos de un módulo, con findings, gaps y evidence\_ids |
| GET | /cases/{id}/links/{link\_id} | Un vínculo con su razón, advertencia y transacciones |
| GET | /cases/{id}/evidence/{evidence\_id} | El detalle citable de una evidencia |
| POST | /cases/{id}/notes | Agrega una nota privada |
| POST | /cases/{id}/snapshots | Congela los valores actuales del caso |
| GET | /cases/{id}/share | Vista compartible: hallazgos, fuentes y fechas, sin notas |
| GET, POST, DELETE | /watches | Lista, crea y borra reglas de vigilancia |
| GET | /alerts | Alertas del usuario, nuevas primero |

El estado de armado llega por polling cada 2 s o por un stream (SSE); lo elige backend.

Cada respuesta usa el mismo sobre:

```json
{
  "ok": true,
  "data": { },
  "error": null,
  "meta": { "read_at": "2026-10-19T14:22:00Z", "sources": ["solana-rpc", "indexer"] }
}
```

`read_at` es obligatorio: el frontend muestra en cada módulo cuándo se leyeron los datos. Un módulo que no pudo completarse devuelve `partial` con sus gaps, nunca un error que tire el caso entero.

## Reglas de evidencia

Estas reglas son requisitos de producto, no estilo: el backend las tiene que cumplir aunque el frontend no las muestre.

1. **Todo vínculo tiene razón.** Un Link guarda su tipo, las transacciones que lo sostienen y una advertencia sobre lo que no prueba. Sin transacciones, es weak.
2. **Fondeo compartido no es dueño compartido.** Un funder común puede ser un servicio que le paga a varios clientes; el Link lo dice en su caveat.
3. **Servicios no unen grupos.** Retiros de un mismo exchange, pagos de un mismo bridge o compras en el mismo bloque son timing: vínculo débil, fuera de cualquier Group.
4. **Los gaps se muestran.** Si una traza sale de la chain, si un chequeo no corre o si un archivo no tiene captura, se crea un Gap visible.
5. **Cada dato tiene fecha de lectura.** Histórico y vivo nunca se mezclan: el snapshot dice cuándo se tomó.
6. **Sin veredictos.** Ningún puntaje propio, ninguna palabra como scam, rug o insider presentada como hecho. Los puntajes de terceros se muestran con su fuente y lo que miden.
7. **Lo que se atribuye se cita.** Etiquetas de wallets y conclusiones de terceros llevan su fuente ("según Bubblemaps"), nunca se afirman como propias.

## Requisitos no funcionales

Los números son objetivos propuestos para discutir con backend, no compromisos medidos.

| Requisito | Objetivo propuesto |
| --- | --- |
| Primer módulo visible (overview) en un caso nuevo | menos de 5 s |
| Caso completo en un token típico de pump.fun | menos de 60 s |
| Reabrir un caso ya armado | menos de 1 s, desde cache |
| Frescura de precio, volumen y liquidez | 1 min |
| Frescura de holders y vínculos | 15 min, o bajo demanda |
| Alertas de watchlist | menos de 5 min desde el evento onchain |
| Rate limit público | por usuario y por IP, para cuidar el costo de RPC |

Seguridad y privacidad: sin custodia de fondos ni claves; notas privadas por usuario; la vista compartible no expone notas ni el email del dueño; las claves de proveedores viven en el servidor, nunca en el cliente.

## Roadmap

Tres fases, y no se pasa a la siguiente hasta cumplir su gate; las fechas las ponemos cuando backend estime la fase 1.

&#91;embedded content: roadmap · 3 fases, 2 gates\]

La fase 1 va primero por overview, security y holders porque son los módulos que más datos comparten con el resto: si el modelo de Link y Evidence aguanta ahí, aguanta en todos.

## Preguntas abiertas para backend

Estas decisiones son de backend; cuando se cierra una, se tilda y se anota la respuesta al lado.

- [ ] ¿Qué proveedor de RPC e indexer (Helius, Triton, QuickNode, un indexer propio) y cuánto cuesta por caso armado?
- [ ] ¿Cómo se detectan los eventos de pump.fun (create, compras en la curva, migración): decodificando el programa o con un servicio que ya lo hace?
- [ ] ¿Qué heurísticas de vínculo entran en la v1 y con qué umbrales (ventana de tiempo para timing, profundidad de fondeo)?
- [ ] ¿De dónde salen las etiquetas de servicios (exchanges, bridges, pools) y cómo se citan?
- [ ] ¿Cómo se consigue el historial social: API de X paga, scraping o solo archivos públicos?
- [ ] ¿Qué base de datos y dónde se hostea (Postgres, Supabase, otra)?
- [ ] ¿Auth con email, con wallet (solo para identificarse, sin firmar transacciones) o las dos?
- [ ] ¿Polling o SSE para el estado de armado del caso?
- [ ] ¿Hasta cuántos saltos sigue el funding trace antes de marcar un gap?
