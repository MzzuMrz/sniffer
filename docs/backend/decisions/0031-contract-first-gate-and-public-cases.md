# 0031 · Gate con el contrato primero y casos públicos

Fecha: 2026-11-17 · Estado: aceptada (autoridad técnica, 2026-11-17).

Actualización 2026-12-15. El evaluador de mints pide una wallet antes de abrir o crear un caso.
El archivo público busca mints exactos y enlaza al último armado terminado. El contrato anterior
sigue disponible para clientes existentes. Ver C39 en el [contrato](../contract-changes.md).

## Contexto

La auditoría de producto del 2026-11-17 encontró dos fricciones del recorrido:

- El gate pedía la wallet antes de mostrar valor, aunque abrir un caso ya armado nunca la necesitó.
- Quien gastaba su análisis gratis, o no tenía una wallet con historial, se quedaba sin nada para hacer:
  no había forma de encontrar los casos que ya existen.

Los casos live ya eran públicos de hecho:
- el armado de la cola no tiene sesión (`analysis-queue.ts`);
- `cachedBuild` lo sirve a cualquiera;
- el link de compartir (C27) no lleva token.

## Decisión

- **El gate pide el contrato primero.** La wallet se pide solo para analizar un token nuevo (`POST /cases`
  responde `unauthenticated` y la web ofrece firmar). Abrir un caso ya analizado sigue sin wallet.
- **Los casos live terminados son públicos.** Cualquiera los abre por su id, y `GET /recent-cases`
  (contract-changes.md C31) los lista, del más nuevo al más viejo:
  - toma el último armado terminado sin sesión;
  - un armado que todavía corre deja en la lista el anterior.
- **Qué revela la lista.** Qué tokens se analizaron, cuándo se leyeron y si algún módulo quedó parcial.
  También el nombre y el símbolo del token, que son texto del creador: sin caracteres de control ni
  invisibles, en una línea, de 40 caracteres como máximo, y `null` si no se pudieron leer.
- **Qué no revela.** Nunca quién lo pidió: ni wallet, ni sesión, ni notas, ni usuario.
- **El link de compartir no lleva token.** El token revocable de la historia 9-06 queda abierto: hoy cualquiera
  con el id ve lo mismo que ve el link.

## Consecuencias

- Quien no tiene cupo o wallet todavía puede ver casos reales, y el sitio tiene contenido indexable.
- Analizar un token lo vuelve visible en la lista. Hoy no hay casos privados: si hacen falta (por ejemplo,
  pagos), van en un ADR nuevo, con una marca por caso.
- La lista es una consulta sin llamadas a proveedores. El payload del overview se lee entero y se procesa en
  JS: Postgres no puede extraer como texto un nombre con el carácter NUL, y un solo token así rompería la
  lista.
- Tests: `api/src/http/recent-cases.test.ts` y `api/test/adversarial/recent-names.test.ts`.
