# Auditoría forense de informes — 2026-12-12

La revisión abarca la ingestión de transacciones, las reglas del motor, el contrato de la API,
la presentación y la exportación PDF. Se usaron las respuestas crudas ya guardadas y casos de
regresión. No constituye una nueva lectura de la cadena ni completa historiales que no se leyeron.

## Hallazgos y correcciones

| Hallazgo reproducido | Corrección | Límite que debe conservar el informe |
| --- | --- | --- |
| Las transacciones sin transferencias y las fallidas desaparecían de la contabilidad. | Se conservan comisión, estado de ejecución y balances; las instrucciones revertidas no generan movimientos. | Los historiales antiguos de sólo transacciones exitosas no prueban cobertura de todas las comisiones. |
| Un cambio neto de SOL se convertía en una transferencia a un bridge sin instrucción que la probara. | Se elimina el movimiento fabricado y se conserva el cambio observado con un gap de interpretación. | Invocar un programa de bridge no prueba monto, destinatario ni cruce entre cadenas. |
| Una autoridad/delegado podía presentarse como propietario de una cuenta SPL. | El titular se resuelve por cuentas e instrucciones de cambio de autoridad en orden. | Si falta el titular, el movimiento no se atribuye al delegado. |
| Movimientos de mercados podían confundirse con compras/ventas y compartir una contraparte de otra llamada CPI. | Se verifican instrucción, participantes, mint, moneda de cotización y ámbito de ejecución. | Las instrucciones de mercado no soportadas quedan sin clasificar y con gap; una etiqueta de pool no prueba una venta. |
| Una migración de otro mint podía alterar la clasificación del caso. | El evento se vincula al mint concreto; las operaciones se clasifican por instrucción. | No se interpreta una transacción mixta entera como una sola transferencia. |
| Importes negativos, fracciones pequeñas y enteros JSON inseguros podían presentarse incorrectamente. | Se formatean enteros con BigInt; se conservan signo y fracciones; se rechazan cantidades nativas que no son enteros seguros. | Un valor redondeado por el proveedor no se recupera mediante conversión a BigInt. |
| Saldos de cuentas SPL diferentes se comparaban como si fueran un inventario completo de wallet. | La continuidad y la procedencia usan cuentas individuales. | Los balances parciales no establecen el saldo completo del propietario. |
| El orden arbitrario de transacciones del mismo slot podía implicar continuidad o una ruta temporal. | Sin índices suficientes se retiran las conclusiones de orden, los extremos ambiguos del ledger y los límites inferiores de atribución afectados. | Compartir timestamp no establece qué transacción ocurrió primero. |
| Un historial con transacciones vacías podía certificarse como completo. | Las transacciones excluidas recortan los intervalos de cobertura; lecturas antiguas no cubren el presente. | Los huecos se devuelven, incluso cuando el estado actual de holders sí es legible. |
| La etiqueta «alta actividad» reducía la concentración sin identificar un servicio. | Se mantiene esa tenencia en el numerador; sólo categorías de servicio identificadas se excluyen. | Alta actividad no identifica exchange, cliente ni controlador común. |
| Ausencia de holders o de autoridad podía convertirse en concentración cero o autoridad revocada. | Se devuelve no verificado; también se detectan cuentas duplicadas contradictorias y tenencias superiores a la oferta. | Falta de dato y cero observado son estados distintos. |
| Una transacción con cobro de fees presentaba todo su cambio neto como ingreso por fees. | Se nombra el cambio neto combinado, incluyendo movimientos, rentas y comisiones. | No se aísla ingreso de fees sin desglose suficiente. |
| Vesting podía mostrar cantidades sin verificar autoridad o conciliación del escrow. | Se valida programa, layout, mint, estado, autoridad, PDA y saldo contra depósito pendiente más fees pendientes. Se conservan fechas/slots separados. | Los importes siguen el calendario; cancelación, pausas, cambios o saldo no conciliado impiden afirmar disponibilidad o bloqueo irrevocable. |
| Velas inválidas, días anteriores al lanzamiento o precios sin operaciones podían contaminar picos y gráficos. | Se validan OHLC, tiempos, volúmenes y duplicados; se excluyen precios sin volumen y períodos anteriores; se detecta truncamiento. | El máximo observado usa precio diario por oferta actual, no capitalización circulante histórica. |
| «Sigue operando al día 7» podía leerse como actividad ininterrumpida o extrapolarse a todo el launchpad. | La metodología define volumen que cumple el umbral en un día observado en/después del umbral. Se elimina la generalización sin muestra. | Ventana observada, cobertura y denominador siguen siendo necesarios; no es supervivencia continua. |
| Algunos gaps persistidos no llegaban a cada módulo ni al PDF. | C37/1.12.0 devuelve gaps por módulo, incluidos los abiertos y los antiguos recuperables; el PDF los recoge de todos los módulos. | Un módulo disponible no significa que todos sus chequeos o historiales estén completos. |

La tabla de distribución distingue los titulares mostrados en el mapa del ranking de concentración.
Conserva las tenencias pequeñas y sólo atribuye a «otros titulares observados» los balances realmente
leídos. La diferencia con la oferta se muestra como oferta no conciliada, sin inventar propietarios.

## Fuentes de estructura y semántica

- [Pump IDL](https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump.json):
  discriminadores, participantes, mint y campos del evento de trade/migración.
- [PumpSwap IDL](https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump_amm.json):
  instrucciones buy/sell y cuentas de base/quote.
- [CoinGecko OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address):
  límite de 1.000 velas, ventana máxima por solicitud y tratamiento de intervalos sin operaciones.
- Streamflow SDK, revisión fijada `06daf1a`:
  [layout](https://github.com/streamflow-finance/js-sdk/blob/06daf1a/packages/stream/solana/layout.ts),
  [cálculo de calendario](https://github.com/streamflow-finance/js-sdk/blob/06daf1a/packages/stream/solana/contractUtils.ts)
  y [derivación del escrow](https://github.com/streamflow-finance/js-sdk/blob/06daf1a/packages/stream/solana/StreamClient.ts).

## Regresiones y cambios de expectativas

Se añaden casos negativos sobre fees, rollback, delegados, bridge, enteros inseguros, ámbitos CPI,
quote no nativo, mint de migración, concentración, autoridades ausentes, continuidad de cuentas,
orden no conocido, velas y precisión. No se modifican las pruebas adversariales.

Se corrigen expectativas antiguas cuando exigían el comportamiento defectuoso: bridge inferido de
deltas, montos redondeados como exactos, el caso fixture con una transacción vacía posterior a la
creación declarado completo, gaps ocultos, y la comparación no sustentada con todos los tokens.
La identidad del replay sigue comprobándose con igualdad completa de los módulos; los gaps se
ordenan de forma determinista para que la concurrencia de lecturas no cambie el payload.

## Reproducción y límites de entrega

La regeneración FUD usa una copia aislada de la base, `sniffer_fud_review_20261209`, caso
`p1cabrvkcdyh`. El export solicita un único `build_id` para módulos y evidencias. Las respuestas
conservan sus fechas originales. No se actualiza el caso de la base original ni sus snapshots.

Los datos históricos del estudio conservan su muestra y fechas; esta auditoría no convierte el
piloto en una cohorte exhaustiva. El demo GRAIN sigue siendo ficticio y está identificado como tal.
La reproducción de cuatro mercados prueba esos cálculos sobre las respuestas guardadas, no que
los mercados compartan deployer.

Protocolos, layouts o datos que no se pueden verificar quedan explícitamente sin interpretar.
Las cifras de ventas son observadas y, cuando corresponde, límites de procedencia, no pruebas de
propietario común ni de ausencia de ventas fuera de la cobertura. Los informes guardados antes de
esta corrección requieren un replay para incorporar las nuevas interpretaciones; no se reescriben
silenciosamente.

Los comandos y resultados finales de validación se registran en `docs/backend/progress.md`.

FUD export final: build `e14839ef-697c-4604-aba0-5b27e8f0d774`; SHA-256 del PDF `e18459c425079979ebf6bd509b116613eb3ad2eafd94579bbd44a5ce223a73db`.
