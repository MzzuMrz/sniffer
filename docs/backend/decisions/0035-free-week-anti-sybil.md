# 0035 · La semana gratis contra muchas wallets: antigüedad de la wallet y tope por conexión

Fecha: 2026-11-18 · Estado: aceptada (autoridad técnica, 2026-11-18) · Amplía el ADR 0023.

## Contexto

El cupo gratis es uno por wallet (ADR 0023) y el anti-bot pide una sola transacción previa. Hacer una wallet y
fondearla cuesta centavos, así que una persona con veinte wallets se lleva veinte de los cien lugares. Los
límites por IP del ADR 0024 son por minuto: frenan una ráfaga, no a alguien que pide de a uno.

Contar solo por IP tiene falsos positivos. Detrás de una IP de salida de VPN, de una red móvil con IP compartida
o de una universidad hay muchas personas. Con tope 1, el primero se lleva el lugar y el resto queda afuera sin
haber hecho nada. Además, cambiar de IP le cuesta poco al atacante.

## Decisión

**La barrera es la antigüedad de la wallet.** Con `FREE_WALLET_FIRST_TX_BEFORE` (ISO, el inicio de la semana
gratis), un análisis gratis pide una wallet cuya primera transacción sea anterior a ese instante. No depende de
la red: diez personas detrás de la misma VPN pasan si sus wallets son viejas. Y obliga a preparar las wallets
antes del anuncio.

- El chequeo de historial ya leía una firma por 10 créditos. Ahora lee la más vieja (`sortOrder: asc`) en
  lugar de la más nueva, al mismo costo.
- La fecha queda en `users.first_tx_at` y no se vuelve a leer: la primera transacción de una wallet no cambia.
- Una primera transacción sin `blockTime` no se puede fechar: responde `history_unavailable`. No se deja
  entrar sobre una suposición.
- Sin la variable, alcanza una transacción previa (el ADR 0023 tal como estaba).
- La wallet nueva recibe `wallet_not_eligible` con un mensaje que dice la fecha, y `/auth/me` da
  `eligible: false` desde que firma (C28).

**La IP es una red secundaria, con tope holgado.** `FREE_PER_IP` (3 por defecto; 0 lo apaga) es la cantidad de
análisis gratis por conexión en toda la semana.

- Una conexión es la dirección IPv4, o el `/64` de una IPv6: una sola conexión IPv6 trae millones de
  direcciones para rotar. Una IPv4 escrita como IPv6 (`::ffff:a.b.c.d`) cuenta como la IPv4.
- La IP es la que deja `trustProxy` (`TRUST_PROXY_HOPS`, ADR 0024).
- Se cuenta bajo el mismo advisory lock de la admisión: dos pedidos a la vez no se pasan del tope.
- Pasado el tope se responde `free_analysis_used` con otro mensaje: "The free analyses for this connection
  are taken. If you are on a VPN, try without it." Así quien está detrás de una VPN tiene una salida. Dice
  "connection" y no "network", porque la red es la blockchain.
- La wallet rechazada no gasta su análisis: desde otra conexión lo toma.
- Las wallets admin no cuentan. Un mint ya analizado se abre igual: no gasta cupo.

**La IP no se guarda.** `analysis_queue.ip_key` guarda un HMAC-SHA256 de la conexión, truncado a 128 bits.

- La clave la genera el servidor una vez y queda en `server_keys`; todas las réplicas leen la misma.
- Sin la clave no se pueden probar las 2^32 IPv4 una por una.
- Con un volcado entero de la base sí se puede (la clave está en la misma base), y esto se acepta: son
  como mucho cien filas.

**Sin contrato nuevo.** No cambia ningún campo ni código de error, solo mensajes (OpenAPI 1.8.1).

## Lo que se descartó

- **Tope 1 por IP:** demasiados falsos positivos detrás de VPN y de redes móviles.
- **Detectar si una IP es de VPN o de un datacenter:** pide una fuente externa (proceso del ADR 0020) y no
  resuelve nada, porque igual habría que decidir qué hacer con ese usuario.
- **Una clave HMAC por variable de entorno:** otro secreto que configurar en cada despliegue, y si falta, el
  tope queda apagado sin que nadie lo note.

## Consecuencias

- Un atacante que preparó wallets antes del lanzamiento se lleva `FREE_PER_IP` lugares por conexión. Para más
  tiene que rotar IPv4 o `/64` de IPv6. Lo prueba `test/adversarial/sybil-wallets.test.ts`.
- La regla de "una transacción previa" de `docs/tokenomics.md` queda más estricta en el código. El documento es
  de Thiago y se actualiza por su lado.
- En los tests el tope por conexión arranca apagado (todos los clientes son 127.0.0.1), como `RATE_LIMITS`.
  Se prueba en `http/anti-sybil.test.ts` y en el test adversarial.
- **Siguiente etapa: el fondeador.** Rechazar una wallet cuyo primer fondeo vino de quien ya fondeó otra wallet
  que usó su análisis. Pide leer esa transacción, y una IP repetida podría contar solo para wallets con poco
  historial.
