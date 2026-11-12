# 0004 · Postgres con Drizzle

Fecha: 2026-11-12 · Estado: aceptada en el motor (2026-11-12, API demo); hosting sin decidir · Responde la pregunta 6 del PRD ("¿Qué base de datos y dónde se
hostea?") en su primera mitad.

## Contexto

El dominio (`domain-model.md`) es relacional: casos, wallets, links, evidencia citada por muchos casos,
grupos que referencian links. Tiene invariantes que la persistencia tiene que rechazar (regla de oro,
reglas 1, 3, 5 y 7). Los montos son enteros que no entran en un `number` de JS (supply de un token
pump.fun: `1000000000000000` crudo; lamports de una wallet grande).

## Decisión

Postgres 16 con Drizzle ORM y migraciones de `drizzle-kit` versionadas en el repo.

- Fechas en `timestamptz`; montos crudos en `numeric(39, 0)` mapeados a `bigint` de JS; direcciones y
  firmas en `text` con `CHECK` de longitud y alfabeto base58.
- Las invariantes que se pueden expresar en la base van en la base: `CHECK` de "evidencia o gap" con
  tablas de unión y un trigger diferido, `CHECK (level = 'weak')` para links de tipo `shared_service`
  y `timing`, `NOT NULL` en `label_source` y `read_at`, sin `UPDATE` sobre `snapshot` (permiso
  revocado). El repositorio las valida antes, con mensajes claros; la base es la red de seguridad.
- Drizzle porque el schema se escribe en TypeScript, los tipos salen de él y no hay cliente generado
  aparte. Prisma no maneja bien `numeric` grande ni triggers propios.
- Tests de persistencia contra un Postgres real en contenedor, no contra un mock.

**Hosting: no decidido.** No hay datos todavía de tamaño ni de costo. Se decide en un ADR propio al
llegar a la etapa 9 (despliegue), con estas condiciones: Postgres administrado, backups con PITR y la
misma región que Redis.

## Consecuencias

- La pregunta 6 del PRD queda respondida a medias: motor sí, hosting no.
- Las invariantes viven en dos lugares (repositorio y base). Los tests de cada regla cubren los dos.

## Al implementarla

- Los payloads de módulo y los valores de snapshot se guardan como `json`, no `jsonb`: `jsonb` reordena
  las claves y el front dibuja `holders.nodes` y lista `live` en el orden de las claves (lo encontró el
  test en navegador, `src/e2e/main-flow.e2e.ts`).
- El trigger que impide `UPDATE` en `snapshots` está en la migración 0001.
