# Auditoría de producto · 2026-11-17

Pedido de la autoridad técnica: revisar lo hecho (la interfaz, cómo se usa, qué hace que alguien se vaya y
qué lo hace quedarse) y asegurar que Threadline no sea solo un wrapper de Helius. Tres auditores revisaron el
código por separado (interfaz, recorrido del usuario, valor propio) y los hallazgos de más peso se
verificaron a mano. **[V]**: verificado en el código. **[J]**: juicio.

## En una línea por frente

- **Confianza.** Varias cosas prometían y no cumplían: un link de compartir a un dominio inexistente,
  snapshots vacíos en live, alertas que no se generaban, un análisis gratis prometido y después negado, y
  solo 20 holders leídos sin avisarlo.
- **Recorrido.** La primera pantalla no decía qué es ni para qué token, el botón principal pedía la wallet,
  el CTA tardaba unos 2,5 s en verse, en el celular no había cómo firmar y, sin cupo, no quedaba nada para
  hacer.
- **Valor propio.** El motor de evidencia es propio y bueno (niveles, gaps, política de lenguaje, heurísticas
  calibradas), pero nada se acumula entre casos: cada caso arranca de cero. El 70-80 % de lo que se ve se
  copia en un fin de semana con Helius y un LLM.

## Confianza (lo que la etapa 1 arregló)

| Hallazgo | Dónde | Estado |
| --- | --- | --- |
| El link de compartir era `threadline.example/case/…` [V] | `api/src/http/api-service.ts` (`getShare`) | Arreglado: C27 |
| En live, casos guardados no leía datos y el snapshot congelaba `{}` [V] | `presenters/live.ts` (`LIVE_MODULES`) | Arreglado: lee de las mismas lecturas, sin créditos extra |
| El túnel no levantaba el watcher: no había alertas [V] | `deploy/tunnel/docker-compose.yml` | Arreglado, y el webhook se mueve cuando cambia la URL |
| "1 free analysis" a cualquier wallet; después `wallet_not_eligible` [V] | `Wallet.jsx`, ADR 0022 | Arreglado: C28 |
| Solo 20 holders leídos y ningún aviso; "sin grupo" se leía como "limpio" [V] | `live/config.ts` (`topHolders`) | Arreglado: gap abierto con cuántos y qué % |
| Un módulo `failed` decía "rebuilding reads it again" sin botón [V] | `views/common.jsx` | Arreglado: C30 y botón |
| Tope diario gastado → "Try again in a minute" [V] | `auth/wallet-history.ts`, `live/readers.ts` | Arreglado: C29, se chequea antes de gastar nada |
| "Open the demo case" llevaba al gate [V] | `CaseApp.jsx` | Arreglado: abre `?case=0142` |
| Rutas `GET /cases/…` visibles para el lector [V] | `common.jsx`, `Evidence.jsx`, `Holders.jsx` | En un caso real quedan en `data-route`; el caso de ejemplo las sigue mostrando |
| Casi todos los errores eran un callejón sin salida [V] | `Landing.jsx` (`Desk`) | Arreglado: `errorAction`, "Try again" donde sirve |
| El demo muestra `sibling_launcher`; live casi nunca [V, medido] | `finding-sibling-launcher.ts` | Medido: 0 de 20 casos live. Anotado en `engine.md` |

## Recorrido: por qué alguien se va (etapa 2)

| Paso | Fricción | Abandono [J] |
| --- | --- | --- |
| Llegada | La primera pantalla no nombra Solana, pump.fun, token ni contrato (`Landing.jsx`); el CTA es invisible hasta `fonts.ready` + 1,9 s (`styles.css:100`, `Brand.jsx:53`) | media |
| Gate | El botón principal es "connect wallet"; el ejemplo es un link gris de 13 px. La API ya abre casos armados sin sesión | media |
| Celular | Solo wallets inyectadas (`wallet.js`): quien llega desde X o Telegram tiene Phantom pero no puede firmar en el navegador interno | alta |
| Sin cupo | Una wallet, un análisis; después, nada para hacer: no hay lista de casos ni se ve cuántos quedan | alta |
| El ejemplo | Deja la respuesta 3 o 4 pantallas más abajo; el resumen es el módulo 07 | media |
| Compartir | Sin vista previa en X o Telegram (sin `og:*`); el link era falso | — (arreglado en la etapa 1) |
| Medir | No hay analítica: el embudo y los objetivos del PRD no se pueden medir | — |

Legibilidad y accesibilidad [V]: `--dim` da 3,3:1 de contraste (AA pide 4,5:1); los bordes de botones e
input, 1,4:1; el input no tiene foco visible; el chip de evidencia mide unos 18 px de alto; `fact`/`detected`
e `indication`/`context` comparten estilo; `aria-live` cubre todo el panel; el tour arranca con audio.

## Recorrido: qué hace que alguien se quede

- **Lo que funciona y no se toca:**
  - el drawer de evidencia (cita copiable, foco, Escape);
  - los niveles siempre con texto y forma;
  - PartialBanner y "Still to check" (los gaps nunca se esconden);
  - el BuildLog con reloj y la cola en palabras;
  - `?case=` y `#módulo`;
  - la identidad visual, el PDF y el bundle chico (104 KB gzip).
- **Lo que existe pero se aprovecha poco [J]:**
  - Los casos live ya son públicos y reabrirlos es gratis: falta una lista de casos recientes, que da valor a
    quien no tiene cupo ni wallet.
  - "Watch token" está en la barra, pero las alertas solo se ven si uno vuelve.
  - Los snapshots, que ahora tienen valores reales.
- **Lo que falta:**
  - una vista compartida con vista previa;
  - el cupo visible ("quedan N de 100");
  - abrir el último caso visto al volver;
  - un canal de alertas fuera de la web (después de la v1, según el PRD).

## Valor propio: cuánto es wrapper

| Clase | Qué es | Ejemplos |
| --- | --- | --- |
| Passthrough | Lo que da un tercero, con formato | Mercado (DexScreener), cantidad de holders (Jupiter), GoPlus, lanzamientos previos (Helius Parsed Events), metadata y Wayback |
| Derivación simple | Cálculo directo sobre la chain | Autoridades, curva, pool y LP decodificados; holders por dueño; concentración, dev buy, patrón del deployer |
| Inteligencia propia | Lo que nadie más hace igual | Heurísticas de links y grupos endurecidas y calibradas (`engine/rules`, `engine/config.ts`), detección de servicios sin etiqueta (`high_activity`), trace con cobertura, invariantes y política de lenguaje |

- **Costo [V]:** unas 91 llamadas y 605 créditos por caso, unos 0,003 USD. El acceso a los datos no es
  barrera de entrada para nadie.
- **Lo que no existe [V]:**
  - **Memoria entre casos.** El schema guarda id, mint y fecha del caso, la evidencia es por caso, y lo leído
    se tira 120 s después de usarse.
  - **Detección del bloque de lanzamiento.** La curva se lee en orden pero solo para encontrar el create, y
    `transactionIndex` llega en los datos sin usarse.
  - **La ruta de señales C26** no está implementada.
- **El foso hoy [J]: poco.** Lo que no se copia en un fin de semana es la disciplina de evidencia y la
  calibración: diferencia de oficio y de confianza, no de datos, y no mejora con el uso.

**Riesgos de calidad [V]:**
- El recall de los links que unen grupos es 37 %; en 28 de los 32 perdidos, una wallet está fuera de lo
  leído.
- Las 131 etiquetas de verdad siguen `proposed`.
- El overview tarda p95 6,2 s contra un objetivo de 5 s.
- `raw_responses` se borra a los 30 días: es la materia prima para rellenar la memoria sin créditos.

## Qué se decidió (2026-11-17)

1. **Tres etapas, en orden, cada una con su PR.** Confianza, recorrido e interfaz, y foso:
   - memoria entre casos;
   - ventana de lanzamiento;
   - señales C26 que citan esa memoria.
2. **El gate pide el contrato primero.** La wallet se pide solo para un token nuevo.
3. **Medición con eventos propios.** Anónimos, sin terceros ni cookies nuevas.
4. **Urgente:** `RAW_RETENTION_DAYS` subido a 180 en `api/.env`, para no perder los raws de la fase 3.

El plan completo con archivos y tests está en el plan de la sesión; el estado de cada etapa, en
`docs/backend/progress.md`.

**Decidido por la autoridad técnica sobre el mockup de señales (etapa 3):**
- La palabra "dumped" no sale: la política de lenguaje la prohíbe (`text/policy.ts`), y la señal dice "sold
  everything within a day in 2 of its last 3 tokens".
- Los conteos ("7 look off") no se muestran como número grande, para que no se lean como un puntaje.
