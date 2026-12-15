# Auditoría de informes de Sniffer · 2026-12-13

## Builds examinados

Los dos formatos de cada caso se generaron a partir del mismo conjunto de respuestas públicas
de solo lectura. Se fijó el build en todas las lecturas de módulos, señales y evidencias y se
validó que las respuestas conservaran el identificador. Los JSON incrustados en los Forensic
permiten inspeccionar estos snapshots sin el API.

| Caso | Build guardado | Evidencias citadas |
| --- | --- | ---: |
| BROK · `tcihw5echhaj` | `bc3e0123-9a44-4f55-8e53-2d678f99f35f` | 128 |
| `ifcred9501am` | `c2d8779f-d067-447d-b1ff-44042327726e` | 386 |

## El nombre del segundo caso

El overview archivado conserva el nombre `👍` y el símbolo de presentación `$👍`.
`getAccountInfo` finalizado, con `encoding: jsonParsed`, devolvió `👍` como nombre y
símbolo crudos en la extensión `tokenMetadata` de la cuenta mint. El `metadataPointer`
apunta al mismo mint, y ambas autoridades de metadata estaban revocadas en la observación.
El valor es U+1F44D, en UTF-8 `f0 9f 91 8d`. La pérdida se producía en WinAnsi al
escribir el PDF. El filtro ASCII del nombre de archivo eliminaba el símbolo entero después
de haber decidido incluir el separador. La metadata JSON externa se utiliza para enlaces
públicos y no interviene en esa resolución de identidad.
[Cuenta del mint](https://solscan.io/token/28XczUtv3RQzVoK55Vnhyceg9URVpTAeqz9RjUfmpump)

El papel usa el nombre si es representable, luego el símbolo y finalmente el mint abreviado.
El registro muestra el punto de código y conserva los valores originales en JSON UTF-8.
El archivo usa un símbolo seguro o los extremos del mint. La web conserva los caracteres
visibles y neutraliza controles e invisibles en el encabezado. Nuevos builds también devuelven
la cuenta de metadata, su slot, fuente y fecha. El decodificador Metaplex valida longitudes y
distingue UTF-8 inválido del literal `?` mediante una marca explícita.

## Las 83 diferencias del ledger

El snapshot registró 465 balances del creador entre 2026-12-06 22:16:40 UTC y
2026-12-13 23:26:43 UTC. Doce filas tenían diferencias internas de **29.262180414 SOL**
brutos absolutos y netos. Otras 71 mostraban diferencias entre filas, de
**42.224496653 SOL** brutos absolutos y **+27.728919195 SOL** netos. Cada serie mide un
límite distinto. Sus cifras no se combinan ni se presentan como pérdidas, ganancias o
prueba de intenciones.

- **11 liquidaciones verificadas · 24.016656969 SOL.** Las lecturas públicas finalizadas de
  `getTransaction` en versión 1 confirmaron un `sell_v3` de Pump y su `TradeEvent` en el mismo
  alcance de CPI. El excedente coincidía, al lamport, con la cotización bruta del evento menos
  sus cargos de protocolo y creador. El programa actualiza directamente los lamports de la curva y
  del usuario. Esa liquidación no aparece como una instrucción `SystemProgram::Transfer`. El
  replay local del nuevo decodificador llevó esas once diferencias a cero sin editar los balances.
  [Contrato de sell_v3](https://github.com/pump-fun/pump-public-docs/blob/main/docs/instructions/TRADE_V3.md) ·
  [Transacción reproducida por el test](https://solscan.io/tx/2BFo6HoRNsz6Jje4BZAPE9jC5GJMgdAJrpahXKNpBSYHNDb6SuY2oADf6LjVyi8KvamvxVeagD1yQCg5LTCkgYgn)
- **1 ruta multihop · 5.245523445 SOL.** Hay una instrucción de ruta y eventos de más de
  un activo. El decodificador no aplica la regla de venta simple a esa ruta ni toma un delta
  residual como monto de liquidación. Conserva la diferencia y la firma para revisión.
  [Transacción multihop](https://solscan.io/tx/2ub98kQhagrCpVNsJG1y8nNusHdb85W6zHGsQ4BqkErMfnJP51DfzUmpPcursh7RDPomywuGG1kYpCrNkef34bKK)
- **71 discontinuidades de cobertura.** Una lectura independiente de `getSignaturesForAddress`
  para `DGjvzz69nHm2q2Z8LczydsPZatWyhwkXVc5Ax1pk4Qtr` encontró firmas omitidas entre ambos
  extremos de las 71 discontinuidades. Hay 336 intermedias distintas, de las cuales 188 fallaron.
  Dentro de todo el intervalo temporal, la página pública mostró 803 firmas, 465 de ellas en el
  ledger. El build declara una primera página de 100 transacciones para el historial del deployer
  y límites de traza de 40 páginas por caso y tres por wallet. La comparación acredita cobertura
  incompleta, pero no separa por firma aquello que quedó fuera del presupuesto de la consulta
  y aquello que el proveedor pudo haber omitido o filtrado. La lista por sí sola tampoco aísla
  el importe de las comisiones u otros movimientos de cada firma ausente.
  [Semántica de las firmas RPC](https://solana.com/docs/rpc/http/getsignaturesforaddress)

En cada transacción el ledger procesa la comisión una sola vez. Usa balances exactos
anteriores y posteriores, ejecuta instrucciones externas e internas en orden, registra
creación y fondeo de cuentas, y marca transacciones fallidas sin aplicar sus instrucciones
revertidas. La transferencia SPL de WSOL se registra como efecto de lamports en su cuenta.
`SyncNative` actualiza el monto SPL a partir del saldo de lamports. El cierre devuelve el
saldo rastreado y conserva diferencias si faltan instrucciones. El traspaso a WSOL y su
posterior cierre permanecen separados de la liquidación de Pump. Las lecturas sin orden de
bloque verificable quedan abiertas.
[Campos RPC de transacción](https://solana.com/developers/docs/rpc/http/gettransaction) ·
[SyncNative](https://solana.com/docs/tokens/basics/sync-native) ·
[Cierre de cuentas SPL](https://solana.com/docs/tokens/basics/close-account)

## Reproducción local

- El archivo incrustado `case-snapshot.json` contiene las respuestas de módulos, evidencias,
  metadatos de lectura y los miembros de cada grupo. En el segundo caso, la primera afirmación
  conserva los 179 alias de `EG-GDWD7IZB0GXR`. `creator-sol-ledger.csv` permite filtrar las
  doce firmas con `unexplained != 0` y las 71 con `discontinuity != 0`. Se pueden releer
  mediante `getTransaction` con `maxSupportedTransactionVersion: 1`.
- `pnpm --dir api test src/live/transaction-integrity.test.ts src/engine/forensic-accounting.test.ts`
  valida la liquidación grabada, el comportamiento sin el evento y el orden ambiguo.
- `pnpm --dir web test test/report.test.js test/pdf.test.js` valida ambos formatos,
  identidad anómala, límites parciales y consistencia de las citas y destinos.
- Los PDFs de ejemplo muestran los builds publicados originales. Las once correcciones son el
  resultado del replay local del parser sobre las transacciones fuente. Los archivos y el
  build publicado mantienen su ledger histórico.
- CoinGecko se muestra únicamente cuando la lectura congelada lo permite. La trayectoria
  diaria del token principal se conserva en la API para nuevos builds que ya leen esas velas.
  Los snapshots anteriores pueden ofrecer métricas fechadas o trayectorias de otros lanzamientos
  sin contar con la serie del token principal.
  [Velas onchain de CoinGecko](https://www.coingecko.com/learn/how-to-pull-crypto-prices-from-dexs)

## Archivos verificados

| Archivo | Páginas A4 | Enlaces PDF | SHA-256 |
| --- | ---: | ---: | --- |
| `sniffer-case-tcihw5echhaj-BROK-executive.pdf` | 4 | 23 | `f517ead5c660612831f5cc6d26b97289b88e73ca89a6f608c3a9b845c93cd525` |
| `sniffer-case-tcihw5echhaj-BROK-forensic.pdf` | 18 | 322 | `e860627429d5612afb3fae27a8b07cd45fcde81e475b9037ef98c2b7c507d50a` |
| `sniffer-case-ifcred9501am-28XczU-fmpump-executive.pdf` | 4 | 37 | `2e1da94140423b91a3d541004adcb7215011835868f9cb3fc1689ce356889653` |
| `sniffer-case-ifcred9501am-28XczU-fmpump-forensic.pdf` | 92 | 2614 | `7190609a8f22de021aa988173d2dcec34d1e06eea1eaf4334631061b37b94ac2` |

Se rasterizaron las 118 páginas, se revisaron portadas, lectura, tablas, cierres de anexos y
el selector de exportación. Se comprobaron los márgenes de todos los bloques de texto, destinos
navegables, alias impresos únicos, firmas enlazadas, hashes y correspondencia de cada registro
con las respuestas fijadas. Chromium comprobó ambos formatos, tanto con la demo como con
los casos grabados, en escritorio y móvil. Probó también la expansión y el enlace directo
al grupo de 179 registros.
