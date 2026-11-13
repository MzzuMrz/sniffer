# 0024 · Límites: por usuario y por IP en la API, por proveedor hacia afuera

Fecha: 2026-11-13 · Estado: propuesta · Lleva a Redis el limitador por proceso de la fase 1 (5-06).

## Contexto

El PRD pide rate limit público por usuario y por IP para cuidar el costo de RPC. Con varias réplicas,
un límite en memoria se multiplica por la cantidad de pods, y lo mismo pasa con los límites de cada
proveedor (Helius 10 por segundo en el plan Free, Jupiter 0,5, GoPlus 1…).

## Decisión

**API.** Ventanas fijas de un minuto contadas en Redis (`INCR` + `PEXPIRE`, un script atómico), así las
comparten todas las réplicas. En orden: por IP (antes de crear una sesión, para que un bot sin cookie no
llene la base), por usuario (o sesión anónima), y para `POST /cases` uno más bajo por usuario y por IP.
`POST /auth/*` tiene el suyo por IP. Valores por defecto (por minuto): IP 600, usuario 240, casos nuevos
6 por usuario y 30 por IP, sign-in 20. Pasado el límite: 429 con el sobre (`rate_limited`), el mensaje
"Too many requests. Try again in N s." y `Retry-After`. Probes y métricas no cuentan. La IP es la que
manda el router (`trustProxy`). Si Redis no responde, los pedidos pasan y el log lo dice una vez por
minuto: los límites cuidan el costo, y rechazar a todos sería peor.

**Proveedores.** Cada pedido toma el próximo turno de su proveedor en Redis: un script guarda el
siguiente instante libre y devuelve cuánto esperar, con el reloj de Redis. Los pedidos de todos los
procesos (API, workers, watch service) hacen fila en el orden en que piden y, juntos, nunca pasan el
ritmo configurado (`HELIUS_RPS` es del cluster, no del pod). Si Redis falla, el proceso vuelve a sus
propios turnos por 30 s y lo dice una vez. El presupuesto por caso (ADR 0018) sigue igual.

## Consecuencias

- Medido en `research/load-report.md`: con los límites puestos, una IP que manda 14.000 pedidos por
  segundo recibe sus 600 del minuto y el resto 429 en 1 ms; la API sigue lista.
- Detrás de un NAT grande, muchos usuarios comparten IP: el límite por IP es holgado a propósito y el
  fino es el de usuario.
