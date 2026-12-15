# La API en una VM gratis de Google (ADR 0039)

> Historical deployment option. The hackathon release uses Cloudflare static assets; see
> [ADR 0041](../../../docs/backend/decisions/0041-hackathon-static-release.md). Do not provision this VM for the submission.

Una e2-micro del free tier corre la API (con sus workers y el job horario del estudio), Postgres, Redis y Caddy.
Vercel sirve el front y reenvía `/api/*` a la VM con el header `x-origin-secret`; sin ese header, la VM responde 421.

| Archivo | Qué es |
|---|---|
| `compose.yaml` | Los cuatro servicios. Solo Caddy escucha afuera (80 y 443). |
| `Caddyfile` | HTTPS con Let's Encrypt, el filtro del secreto y `/_edge` para verificar la IP real. |
| `bootstrap.sh` | Prepara la VM una vez: swap, Docker, actualizaciones automáticas, DuckDNS y el dump nocturno. |
| `deploy.sh` | Arma la imagen en tu máquina, la manda por SSH y levanta todo. También `status`, `logs` y `study`. |
| `.env.example` | Las variables. La copia llena, `.env`, la ignora git y viaja a la VM en modo 600. |

## Primera vez

Lo marcado con (vos) necesita tus cuentas.

1. **DuckDNS (vos).** Entrá a https://www.duckdns.org, creá un nombre (por ejemplo `sniffer-api`) y copiá el token.

2. **Vercel (vos).** Creá el proyecto desde `MzzuMrz/sniffer`, con raíz `web`, y anotá su dominio
   (`https://<proyecto>.vercel.app`). Variables del proyecto:
   - `VITE_API_URL=/api`
   - `VITE_SITE_URL=https://<proyecto>.vercel.app`
   - `ORIGIN_SECRET`: generalo con `openssl rand -hex 32` y guardalo, porque va igual en la VM.

3. **Google Cloud (vos).**
   - Creá una cuenta de facturación. Pide tarjeta, pero dentro del free tier no cobra.
   - En Facturación → Presupuestos, armá una alerta de US$1, así te enterás si algo sale del free tier.
   - Creá una clave SSH solo para la VM:
     ```sh
     ssh-keygen -t ed25519 -f ~/.ssh/sniffer_vm -C sniffer
     ```
     El usuario en la VM va a ser `sniffer`.
   - Compute Engine → Instancias de VM → Crear:
     - Región `us-central1` (o `us-east1` / `us-west1`). Máquina **E2 · e2-micro**.
     - Disco de arranque: **Debian 12**, tipo **Disco persistente estándar**, **30 GB**. El "balanceado" que viene
       por defecto no es gratis.
     - Firewall: **Permitir tráfico HTTP** y **HTTPS**.
     - Seguridad → Administrar acceso → Agregar elemento: pegá el contenido de `~/.ssh/sniffer_vm.pub`.
   - Con la IP externa que te da, agregá esto a `~/.ssh/config`:
     ```
     Host sniffer-vm
       HostName <IP externa>
       User sniffer
       IdentityFile ~/.ssh/sniffer_vm
     ```

4. **Preparar la VM** (una vez; tarda unos minutos):
   ```sh
   ssh sniffer-vm 'sudo bash -s' < api/deploy/vm/bootstrap.sh
   ```

5. **Variables:**
   ```sh
   cp api/deploy/vm/.env.example api/deploy/vm/.env
   ```
   Llenalas así:
   - `API_HOST=<nombre>.duckdns.org`, `DUCKDNS_DOMAIN=<nombre>` y `DUCKDNS_TOKEN`;
   - `ORIGIN_SECRET`, el mismo de Vercel;
   - `HELIUS_API_KEY` y `COINGECKO_API_KEY`, las de `api/.env`;
   - `CORS_ORIGINS=https://<proyecto>.vercel.app`, `AUTH_DOMAIN=<proyecto>.vercel.app` y
     `AUTH_URI=https://<proyecto>.vercel.app`.

6. **Deploy:**
   ```sh
   SSH_TARGET=sniffer-vm api/deploy/vm/deploy.sh
   ```
   Arma la imagen `linux/amd64` (cerca de 1 minuto), la manda (unos 75 MB), levanta todo y espera a que
   `https://<nombre>.duckdns.org/health` responda. La primera vez Caddy saca el certificado, y tarda un poco más.

7. **`web/vercel.json`.** Cambiá `API-HOST.invalid` por `<nombre>.duckdns.org`. Commit y push: Vercel arma desde el
   repo.

8. **Pruebas:**
   - `curl https://<nombre>.duckdns.org/health` devuelve `{"ok":true}`.
   - `curl -i https://<nombre>.duckdns.org/launch-survival` devuelve **421**: sin Vercel no se entra.
   - Abrí `https://<proyecto>.vercel.app/api/_edge`. Antes de `vercel:` tiene que aparecer **un solo IP, el tuyo**.
     Eso confirma `TRUST_PROXY_HOPS=2`. Si aparecen dos, avisá antes de abrir el sitio.
   - El resto de las pruebas de producción están en el ADR 0039.

## Día a día

```sh
export SSH_TARGET=sniffer-vm
api/deploy/vm/deploy.sh                 # deploy de lo que tenés en el checkout
api/deploy/vm/deploy.sh status          # contenedores, últimas líneas de la API, memoria y disco
api/deploy/vm/deploy.sh logs            # sigue la API (o: logs sniffer-caddy-1, logs sniffer-postgres-1)
```

**El estudio.** El job corre solo cada hora, dentro de los topes diarios (`STUDY_DAILY_CREDITS` y
`STUDY_COINGECKO_DAILY_CALLS`). Para el backfill desde `STUDY_FROM`, con un tope de créditos propio para esa corrida,
hay que aprobar antes el gasto de Helius:

```sh
api/deploy/vm/deploy.sh study --count --credits 60000
api/deploy/vm/deploy.sh logs sniffer-study
```

**Backups.** Todas las noches, a las 04:30 UTC, se guarda un dump en `/opt/sniffer/backups`, y quedan los últimos 3.
Para restaurar uno:

```sh
ssh sniffer-vm 'sudo docker exec -i sniffer-postgres-1 pg_restore -U sniffer -d sniffer --clean --if-exists' \
  < sniffer-AAAA-MM-DD.dump
```

Para bajarlo a tu máquina:

```sh
ssh sniffer-vm 'sudo cat /opt/sniffer/backups/sniffer-AAAA-MM-DD.dump' > sniffer-AAAA-MM-DD.dump
```

**Si cambia la IP de la VM** (solo si la detenés y la volvés a prender), DuckDNS se actualiza solo en 5 minutos.
Actualizá también `HostName` en `~/.ssh/config`.
