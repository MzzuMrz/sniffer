# Prueba de carga (autocannon)

Fecha: 2026-11-13. Código: rama `api/production`. Script: `api/src/load-test.ts` (una corrida de autocannon
por ruta; cada tiempo de respuesta se registra, así los percentiles son exactos: autocannon por sí solo
da p97,5, no p95).

## Resumen contra el PRD

| Objetivo del PRD | Medido | |
| --- | --- | --- |
| Reabrir un caso ya armado: < 1 s, desde caché | `GET /cases/{id}`: p95 **34 ms** (demo) y **31 ms** (20 casos reales); `POST /cases` de un mint analizado: p95 **14 ms** | cumple |
| Módulos desde caché | `GET /cases/{id}/modules/{module}`: p95 **37 ms** (demo) y **38 ms** (reales) | cumple |
| Caso nuevo: el pedido | `POST /cases` (visitante nuevo, build de nueve jobs): p95 **104 ms** | cumple |
| Primer módulo visible (overview) en un caso nuevo: < 5 s | de la fase 3 (20 tokens reales, sin cola): p50 1,4 s, **p95 6,2 s**, máx. 8,3 s | **no cumple en p95** |
| Caso completo: < 60 s | de la fase 3: p50 14,8 s, p95 37,0 s, máx. 50,1 s | cumple |
| Rate limit por usuario y por IP | una IP a 14.000 pedidos/s recibe sus 600 del minuto y el resto 429 en 1 ms; la API sigue lista | cumple |
| Alertas: < 5 min | de la fase 3 (test de integración): 21 a 27 ms del webhook a `GET /alerts` | cumple |

Ningún error ni 5xx en ninguna corrida, y ninguna llamada a proveedores en la corrida live (1.942
llamadas en la base antes y después).

## p95 por ruta

20 segundos por ruta. Demo: base nueva. Live: la base de la fase 3 con 20 casos reales analizados
(`research/phase3-report.md`), leídos desde Postgres.

| Ruta | Modo | Conexiones | Pedidos/s | p50 | **p95** | p99 | Máx. | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /cases/{id}` (reabrir) | demo | 20 | 1.128 | 15,0 ms | **33,7 ms** | 70,9 ms | 251 ms | 22.569 × 200 |
| `GET /cases/{id}/modules/{module}` | demo | 20 | 906 | 19,6 ms | **36,9 ms** | 62,9 ms | 138 ms | 18.127 × 200 |
| `POST /cases` (visitante nuevo, build nuevo) | demo | 10 | 127 | 77,2 ms | **104,1 ms** | 118,3 ms | 142 ms | 2.547 × 201 |
| `GET /cases/{id}` (reabrir, workers armando) | demo | 20 | 747 | 25,0 ms | **39,3 ms** | 55,1 ms | 174 ms | 14.946 × 200 |
| `POST /cases` (reabrir un mint analizado) | live | 10 | 991 | 9,5 ms | **14,4 ms** | 21,6 ms | 78 ms | 19.823 × 201 |
| `GET /cases/{id}` (reabrir) | live | 20 | 922 | 20,3 ms | **31,4 ms** | 43,6 ms | 79 ms | 18.432 × 200 |
| `GET /cases/{id}/modules/{module}` | live | 20 | 799 | 23,1 ms | **37,8 ms** | 62,6 ms | 121 ms | 15.987 × 200 |
| `GET /cases/{id}` (visitante nuevo, sin cookie) | live | 20 | 358 | 53,2 ms | **77,3 ms** | 98,5 ms | 177 ms | 7.166 × 200 |

- "Visitante nuevo": cada pedido llega sin cookie, así que crea una sesión y le copia el seed. Es lo más
  caro por pedido después de crear un caso.
- "Workers armando": la misma ruta mientras los workers procesan los ~2.500 builds que dejó la corrida
  anterior (22.900 jobs de módulo).
- En demo, `POST /cases` arma el caso 0142 con las latencias simuladas del mock; mide el pedido y el
  encolado, no las fuentes. El tiempo de las fuentes reales está en la fila de overview del resumen.

## Lo que encontró y se corrigió

- **Un bloqueo del pool de Postgres con visitantes nuevos a la vez (live).** Crear una sesión abría una
  transacción y, adentro, resolvía los targets de los watches del seed con otra consulta al pool. Veinte
  visitantes nuevos a la vez tomaban las diez conexiones esperando una undécima: todos los pedidos se
  colgaron y la readiness respondió `postgres: false`. Ahora se resuelve antes de la transacción, el pool
  tiene esperas acotadas (10 s por conexión, 30 s por sentencia, 60 s para una transacción abierta) y un
  test manda 40 pedidos sin cookie a la vez en modo live. Es la fila "visitante nuevo" de arriba.
- **Una consulta por pedido para la sesión** en vez de dos (existe, y después quién es). No se midió
  aislado: las corridas de antes y después tuvieron condiciones distintas (backlog de builds, carga de la
  máquina).

## Primer módulo visible: por qué no cumple y qué cambia la cola

El overview de un caso nuevo depende de las fuentes, no de la API: en la fase 3 terminó en p50 1,4 s y p95
6,2 s, con Helius más lento ese día que en la fase 1 (p95 2,1 s). Con la cola de la semana gratis se suma
la espera: con 5 builds a la vez y p50 de 14,8 s por caso, pasan unos 20 casos por minuto. Si los 100
gratis se piden de golpe, el último espera unos 5 minutos antes de empezar (estimación, no medida). La
posición en la cola se muestra (`queue.position`) para que esa espera sea visible.

Para bajar el p95 del overview: armar overview fuera de la cola (es barato: 1 a 3 pedidos) y que la cola
limite solo los módulos caros (holders, funding, deployer). Queda como propuesta.

## Cómo se midió

- **Máquina.** Apple M4 (10 núcleos), Postgres 16 y Redis 7 en Docker local. Un proceso de API y uno de
  workers (`RUN_WORKERS=false`, como en producción), `NODE_ENV=production`, logs JSON a archivo, límites
  apagados para medir capacidad (`RATE_LIMITS=false`) salvo la corrida de límites. Load average de la
  máquina entre 4 y 11 durante las corridas; una primera corrida demo con load average 20 dio p95 entre 2 y
  3 veces más altos (reabrir 98 ms, módulos 105 ms, caso nuevo 265 ms), todavía muy por debajo de 1 s.
- **Límites.** `autocannon -c 20 -d 15` a `GET /cases/1001` desde una IP con los límites por defecto:
  212.321 pedidos, 600 con 200 y 211.721 con 429 (p50 1 ms, p99 2 ms), `threadline_rate_limited_total`
  lo cuenta, y `/ready` sigue en 200.
- **Lo que no se midió.** Varias réplicas de API (el despachador y los límites están en Postgres y Redis
  para eso, y los tests los prueban, pero no hubo un cluster), carga sostenida de horas, y casos nuevos
  reales en paralelo (cuestan créditos; el tiempo por caso es el de la fase 3).
