# 0022 · Acceso con la wallet: firmar un mensaje, sesión en cookie httpOnly

Fecha: 2026-11-13 · Estado: propuesta · Reemplaza al ADR 0011 (email con enlace mágico).

## Contexto

La semana gratis (`docs/tokenomics.md`, sección 1) reparte un análisis por wallet y pide como anti-bot
"firma de wallet + wallet con al menos 1 tx previa". Hace falta saber qué wallet pide cada análisis
sin pedirle que firme una transacción. Hasta ahora cada visitante era una sesión anónima (cookie
`tl_sid`) con sus notas, snapshots, watches y alertas.

## Decisión

**Sign-In With Solana, un mensaje de texto.** `POST /auth/nonce {wallet}` devuelve el texto exacto a
firmar:

```
threadline.example wants you to sign in with your Solana account:
<wallet>

Sign in to Threadline. This is a message, not a transaction: signing it moves no funds and grants no permission.

URI: https://threadline.example
Version: 1
Chain ID: mainnet
Nonce: <32 hex>
Issued At: <ISO>
Expiration Time: <ISO>
```

La web lo firma con `signMessage` (nunca `signTransaction`) y manda wallet, mensaje y firma (base58)
a `POST /auth/verify`. El servidor verifica la firma Ed25519 con la clave pública que es la dirección,
y gasta el nonce una sola vez: solo desde la sesión que lo pidió, para esa wallet y ese mensaje exacto
(el que emitió y guardó), antes de que venza (`AUTH_NONCE_TTL_MS`, 5 min). La firma se verifica antes
de gastar el nonce, así una firma equivocada no lo quema. Dominio y URI del mensaje vienen de
`AUTH_DOMAIN` y `AUTH_URI`.

**Sesión.** Al entrar, la cookie cambia de id (la sesión anónima nunca se promueve: evita la fijación
de sesión). Es `httpOnly`; detrás de HTTPS, `Secure` y `SameSite=None`, porque la web vive en otro
origen. Dura `SESSION_MAX_AGE_S` (30 días). `POST /auth/logout` la borra. `GET /auth/me` dice la wallet.

**Los datos del usuario viven en una sesión propia que ninguna cookie nombra** (`users.data_session_id`).
Al entrar, lo de la sesión anónima pasa ahí: notas, watches, alertas y builds se mueven; los
snapshots se copian con el mismo contenido y fecha y se borran los originales (la regla 5 prohíbe
actualizarlos y un trigger lo impide). Lo repetido (el seed copiado en cada navegador, la misma nota o
el mismo watch) queda una vez. La cookie anónima vieja no llega a esos datos. Entrar desde otro
navegador suma lo de ese navegador.

**Privacidad.** Las notas son del dueño de los datos y nadie más las lee. La vista compartida
(`GET /cases/{id}/share`) no lleva notas ni nada del dueño (un test lo verifica con la wallet).

**Escrituras de otro origen.** Con `SameSite=None` el navegador manda la cookie en un POST desde
cualquier sitio. Un POST o DELETE con `Origin` que no es el de la web se rechaza (403) antes de la ruta.

**Anti-bot.** La regla de "al menos una transacción previa" se aplica al pedir un análisis nuevo, no
al entrar (ADR 0023): entrar no da nada que haya que proteger.

## Consecuencias

- Sin email en la v1: quien no tiene wallet usa la app sin entrar (casos ya analizados, notas y watches
  en su sesión anónima). Email puede sumarse como segundo método de la misma cuenta.
- La web necesita un adaptador de wallet (Phantom, Solflare, Backpack) y dos llamadas nuevas
  (`docs/backend/api-changelog.md`).
- No hay revocación por dispositivo más allá de borrar sesiones; queda para cuando haya cuentas pagas.
