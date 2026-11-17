# 0032 · Memoria entre casos

Fecha: 2026-11-17 · Estado: aceptada (autoridad técnica, 2026-11-17).

## Contexto

La auditoría de producto del 2026-11-17 concluyó que el motor de evidencia es propio y bueno, pero que nada se
acumula: cada caso arranca de cero y lo leído se descarta. Leer la cadena cuesta centavos, así que ese acceso
no es ventaja para nadie. La ventaja que crece con el uso es saber qué hizo una dirección en otros
lanzamientos. Competidores como GMGN la explotan con historiales armados sobre muchos lanzamientos.

## Decisión

- **Tabla `address_observations`** (migración 0012). Por caso analizado y por dirección clave, su rol:
  - `creator`;
  - `creator_funder`: la otra punta de un link de fondeo o mixto con el creador. El motor ya dejó afuera
    servicios, polvo y wallets sin etiqueta con ritmo de servicio. Además lo confirma una transferencia de SOL
    al creador antes del create, que es la que se cita. En live los exchanges no tienen etiqueta: tomar
    cualquier SOL recibido relacionaría todos los casos que tocó un exchange;
  - `group_member` y `group_funder`.

  Cada fila lleva el token (mint y símbolo), la transacción que lo muestra, la fuente y la fecha de lectura.
  Son hechos con firma, nunca conclusiones. Una cuenta etiquetada (servicio, pool, programa, la curva) no se
  guarda nunca: si no, un exchange haría que todos los casos parecieran relacionados.
- **Escritura.** Al cerrar el resumen de un caso live, que lee el análisis de todos los módulos
  (`MemoryStore.record`, idempotente).
- **Lectura.** Antes de analizar cada módulo se busca qué vieron los casos anteriores de las direcciones del
  caso: el creador, quienes lo fondearon y los 25 mayores holders (`priorFor`, sin el propio caso). Entran a
  los hechos como `prior_observations`, antes de la primera corrida del motor, así su evidencia recibe alias
  como el resto.
- **Regla `finding.seen_before` (fact)**: "X, el creador de este token, aparece en N casos anteriores de
  Threadline: el creador de $MOSS…".
  - Cita la transacción del caso anterior, con una evidencia de tipo `prior_case` que dice de dónde viene.
  - Su "por qué" aclara el sesgo de selección: cuenta solo los tokens que Threadline analizó.
  - Dice qué hizo la dirección, nunca quién está detrás (regla 2).
  - En el caso en corto es una línea off: "Wallets of this case appear in earlier cases".
- **Relleno sin créditos.** `pnpm cases:replay --all` rearma los casos guardados desde sus respuestas crudas
  por el mismo camino, y por lo tanto los registra. Por eso `RAW_RETENTION_DAYS` subió a 180.

## Consecuencias

- La memoria vale más cuantos más casos se analizan. Analizar de antemano los tokens que se gradúan o están
  en tendencia (el plan, etapa 3) la haría crecer más rápido que la demanda.
- Lo que viene sobre esta base, cada cosa con su propio ADR:
  - etiquetas derivadas (sniper recurrente, fondeador de muchos creadores) con `label_source` propio, que
    solo cambian el nivel de un link después de medir con `labels:eval` que la precisión no baja;
  - la primera entrada de SOL de cada wallet como caché permanente, que ahorra créditos.
- Sin cambio de contrato: el hallazgo viaja en el resumen y en las señales que ya existen.
