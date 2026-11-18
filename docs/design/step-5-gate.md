# Paso 5 · El gate como login de MUD

Rama `feat/ui-soul`, en el lenguaje de la dirección C (`direction-c.md`).

## La regla

El gate es la pantalla de login de un MUD (board p. 3):

1. El arte arriba: la marca ASCII que se arma, con un alto máximo de un tercio de la pantalla.
2. Una cabecera: `-=( SOLANA · PUMP.FUN · RESEARCH, NOT TRADING )=-`.
3. Qué es Threadline, en una línea.
4. Las líneas de sistema: qué es verdad ahora (qué se lee, qué abre gratis, qué pide una wallet, cuánto queda de la semana gratis).
5. **Un solo prompt**: `Paste a contract:`.

Las otras dos entradas son teclas, como en un MUD:
- `[e]` abre el caso de ejemplo;
- `[c]` conecta una wallet.

Ninguna actúa mientras escribís en el campo. El gato de la terminal (pixel, con el hilo cian) dice qué hace con lo que pegues.

Va dentro del mismo tubo que la etapa: bordes redondeados, scanlines apenas visibles y viñeta.

## Qué salió

- **Los llamados a ver el ejemplo, de cuatro a uno.** Salen el link «Open the full case file →» de Findings y la sección Closing entera. Queda `[e]` en el gate. El «See it on the holder map» del juego queda, porque es contextual.
- **El kicker y las viñetas** pasan a ser cabecera MUD y líneas de sistema.

## Abajo, en el mismo idioma

Findings, el juego y las reglas abren con su cabecera `-=( … )=-`. Los ids del juego, que no abren nada en el gate, dejan de pintarse como hilos (cian) y pasan a ser referencias en gris (`.ev-ref`).

## Tour

El tour sigue el orden del índice (`01. summary` primero). El contador y el número coinciden: `TOUR 1/9 · 01. summary`.
