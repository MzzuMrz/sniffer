# 0029 · Señales del caso (el caso en corto)

Fecha: 2026-11-17 · Estado: aceptada (autoridad técnica, 2026-11-17).

## Contexto

La vista elegida para el caso (`web/mockups/case-simple.html`, variante 3) pone primero, en palabras
simples, qué llama la atención, qué da tranquilidad y qué no se pudo chequear. `docs/signals/prompt.md` pidió
`GET /cases/{id}/signals` con textos que cambian según el token, sin LLM y con plantillas testeables. La web
ya derivaba esas líneas de los módulos (etapa 2), pero solo de lo que tiene significado conocido en los
payloads; sin el análisis del motor no puede leer una regla.

## Decisión

- **Cada línea es una regla sobre el análisis del motor**, nunca texto escrito para un token
  (`api/src/signals/derive.ts`).
  - El título es una plantilla fija, registrada y chequeada por la política de lenguaje.
  - El "por qué" es la frase del motor o del presenter, que ya pasó la política.
  - El nivel es el del hallazgo; la evidencia, sus alias.
- **Catálogo inicial:**
  - Off: fondeador común del creador y compradores tempranos; compradores fondeados por una misma fuente
    que compraron en minutos; grupos vinculados con al menos el 10 % del supply (hasta 3; el nivel es el de
    su vínculo más débil); valor que volvió del creador a su fondeador; patrón del creador en lanzamientos
    previos; post de la cuenta al lado de la cadena; promociones de lanzamientos previos con otro nombre;
    tercero que contradice a la cadena; y de la ventana de lanzamiento (ADR 0033), compras co-firmadas, fees
    pagados por el creador y compradores en el bloque de la creación.
  - Ok / off según el estado: autoridades de mint y freeze, metadata y liquidez (LP quemado o no).
  - Off si se detectan: fee de transferencia y concentración.
  - Na: lo que no se pudo leer, asignaciones off-chain, la historia social incompleta, un token todavía en
    la curva, y cada módulo que falló.
- **Lo que nunca es una línea:**
  - un puntaje o chequeo de terceros (reglas 6 y 7);
  - una hipótesis o un vínculo débil, que quedan en el resumen;
  - un puntaje propio. Los `counts` son cuántas líneas hay de cada tipo, y la web los muestra como rótulos
    chicos, no como número grande.
- **Se calculan con el resumen**, que lee el análisis de todos los módulos, y se guardan en
  `module_results.signals` (migración 0011). La ruta arma la respuesta en el pedido:
  - orden estable: off, ok, na; después prioridad y después id;
  - hasta 15 líneas, el resto en `more`;
  - `complete: false` mientras haya un módulo `queued` o `building`;
  - el gist une las frases cortas de hasta tres líneas off; sin ninguna dice "Nothing stood out…", nunca
    "safe".
- **Diferencias con el mockup.** Los títulos son los de las reglas, no los 13 del mockup palabra por
  palabra. "Dumped" no sale: la política de lenguaje lo prohíbe.

## Consecuencias

- Una regla nueva del motor que deba verse en corto suma una entrada al catálogo y su test.
- La web usa las líneas de la API cuando el caso está completo, y deriva mientras tanto (o sobre el mock).
- Las líneas no pasan por la regla de oro de la base (no son links, findings ni alerts). Igual citan la
  evidencia del hallazgo que las sostiene, o son `na`.
