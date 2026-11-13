# 0025 · Imagen, despliegue en OpenShift y observabilidad

Fecha: 2026-11-13 · Estado: propuesta

## Decisión

**Una imagen, tres comandos.** `api/Dockerfile` (multi-stage) construye la API, los workers y el watch
service: dependencias, build, dependencias de producción sin dev dependencies, y un árbol de solo
lectura sobre distroless Node 22 (sin shell). Corre con cualquier UID (el SCC restricted de OpenShift
asigna uno): los archivos son de root y legibles por todos, nada se escribe en disco. Puertos sobre
1024: 8080 API, 8088 webhooks, 9464 operaciones. El contexto es una lista blanca
(`api/Dockerfile.dockerignore`): ni `.env`, ni tests, ni respuestas grabadas. 387 MB.

**Manifests** en `api/deploy/` (kustomize): Deployments de API (2), workers (2) y watcher (1, Recreate:
sus jobs no se reparten), Services, Routes (la API, y solo el path del webhook para el watcher),
ConfigMap, PodDisruptionBudgets y una plantilla de Secret sin valores. Security context restringido,
raíz de solo lectura y `/tmp` en memoria. CORS solo para el origen de la web (`CORS_ORIGINS`; un
comodín se rechaza al arrancar).

**Probes.** Readiness (`/ready`) pregunta a Postgres y a Redis, dos segundos cada uno: un pod sin base no
recibe tráfico. Liveness (`/health`) no pregunta a nadie: un tercero lento nunca hace reiniciar un pod.
La API los sirve en su puerto; los workers, que no tienen API, en 9464.

**Logs.** Una línea JSON por evento (`time`, `level`, `service`, `msg` y campos): `case_id`, `build_id`,
`module`, `route`, `status`, `ms`. Cada request deja una línea con el id de caso cuando la ruta nombra
uno; cada módulo terminado, otra. Todo pasa por la redacción de secretos (key de Helius, token de X,
secreto del webhook, contraseñas de Postgres y Redis), valor por valor antes de serializar.

**Métricas** (formato Prometheus, en el puerto 9464 de cada proceso, nunca expuesto por la Route):

| Métrica | Qué |
| --- | --- |
| `threadline_provider_requests_total{provider,endpoint,outcome,cached}` | pedidos por fuente |
| `threadline_provider_request_seconds{provider}` | latencia de lo que llegó a la fuente |
| `threadline_provider_cache_hits_total{provider}` | aciertos de caché |
| `threadline_provider_errors_total{provider,outcome}` | fallas por tipo |
| `threadline_provider_credits_total` y `_cost_usd_total{provider}` | costo |
| `threadline_module_ready_seconds{module,status}` | tiempo hasta que el módulo termina |
| `threadline_http_requests_total` y `_request_seconds{route,method}` | API |
| `threadline_queue_entries{state}` | cola: esperando, armándose, cupo usado |
| `threadline_rate_limited_total{scope}` | rechazos por límite |
| `threadline_alert_latency_seconds` | del evento a la alerta (watch service) |

Sin librería de métricas: un registro chico propio (contadores, histogramas, gauges al scrapear).

**Postgres.** El pool espera como máximo 10 s una conexión, una sentencia corta a los 30 s y Postgres
cierra una transacción abierta a los 60 s: un atasco es un error, no un pod colgado. Un error en una
conexión inactiva ya no termina el proceso.

## Consecuencias

- El pipeline (`.github/workflows/api-image.yml`) construye la imagen, la corre con un UID al azar,
  revisa que no tenga secretos y, en `main`, la publica y deja el deploy esperando aprobación.
- Las métricas se pierden al reiniciar un pod (son del proceso); para agregados largos, Prometheus.
