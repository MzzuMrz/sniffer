# 0020 · Chequeos de terceros: GoPlus como contraste, citado y nunca combinado

Fecha: 2026-11-13 · Estado: propuesta · Precisa el ADR 0009 (citar a terceros) para el módulo security.

## Contexto

Security muestra lo que se lee en la cadena (authorities, metadata, extensiones, concentración, LP).
Un tercero puede mostrar otra cosa: leyó otro estado, cacheó su respuesta o leyó otra cuenta. Regla 7
del PRD: lo de un tercero se muestra como suyo, con su fuente y su fecha, nunca como un puntaje propio.
Condición de la tarea: no se integra un proveedor sin revisar sus términos, y uno cuyos términos no
permiten mostrarlo no se integra.

Términos revisados (`research/sources.md`, columna "Términos", y relectura el 2026-11-13):

| Proveedor | Qué dicen sus términos sobre mostrar sus datos | Decisión |
| --- | --- | --- |
| GoPlus Security | No publica términos (no hay página; tampoco se encontró en docs ni en el sitio). Su página de producto se presenta como "an open, license-free Web3.0 security data API service". API sin key | **Integrado**, citado. Se revisa si publican términos |
| RugCheck | No tiene página de términos (solo `/privacy`). Para integrarlo pide contacto ("Looking to integrate RugCheck into your product? Reach out") | No integrado: el permiso es por acuerdo y no lo hay |
| Birdeye | Términos 10.2.1 y 10.2.3: prohibido "distribute, transfer, share, or otherwise provide access to … any data … to any third party" sin consentimiento escrito | No integrado: los términos no lo permiten |
| InsightX | Permite apps comerciales; prohíbe "expose API Data in raw or substantially similar form" y "create a competing product". Pide key | No integrado: no hay key, y Threadline puede leerse como producto competidor. Hace falta una lectura legal |
| Bubblemaps | La página de términos (Notion) no cargó; iframe y API por acuerdo comercial | No integrado: términos no leídos |
| Solsniffer | Sin referencia de API pública; los términos (copia de archivo) no dicen si se puede mostrar | No integrado: términos y API no verificados |
| Solana Tracker | 6.4: se pueden mostrar datos derivados, no redistribuir crudos. Pide key | No integrado en esta fase: no hay key; no da un chequeo de authorities sino un puntaje de riesgo |
| Jupiter (`audit`, `organicScore`) | 8.4: exige "Powered by Jupiter" y prohíbe combinar su contenido con contenido obtenido por otros medios | No integrado como chequeo: una tabla de security junto a lecturas propias puede ser "combinar". Hace falta una lectura legal |
| GMGN | Términos no encontrados | No integrado |
| CoinGecko (API Pro, onchain) | Términos del 5 Sept 2025, leídos el 2026-12-02. 4.1.6: se puede cobrar por un producto que la incorpora; no se puede revender ni redistribuir el acceso. 4.3: "Powered by CoinGecko" visible, en tamaño 10 o más; la guía pide "Data provided by CoinGecko" con link, cerca del dato. 6.1: si se guarda, refrescar al menos cada 24 h. 6.1.4 y 10.4.3: borrar lo guardado al terminar el acceso. Pide key | **Integrado** para la trayectoria de los lanzamientos (ADR 0037), con key y apagado por defecto (`COINGECKO_ENABLED`). Respuestas crudas a 24 h, atribución bajo el módulo |

## Decisión

**GoPlus, como contraste.** `api/v1/solana/token_security` sin key, una vez por armado, compartido
por security y summary. Se guarda qué dice de mint, freeze, metadata, transfer fee y supply, con la URL
de su página del token y la hora de lectura.

**Se muestra con proveedor, qué mide y fecha, como en data.js.** Una fila "GoPlus check" en security
con `provider` estructurado (C12: id, nombre, URL, qué mide, `fetched_at`) y la fuente
"GoPlus · fetched … · shown with its source". El resultado dice "per the provider: …". No hay valor
propio ni promedio: el motor no combina chequeos, y ningún texto suma o pondera a un tercero con otro
ni con la lectura propia.

**Si contradice al RPC, el RPC es el hecho.** El motor compara lo que dice GoPlus con la lectura de la
cuenta del mint (authorities, transfer fee, supply con tolerancia de 0,01 %, metadata mutable). Cada
diferencia es un finding `fact` (`finding.third_party_discrepancy`) que cita la cuenta leída y dice
"This case uses the chain read". La fila de GoPlus dice "differs from the chain read on N point(s)".
En vivo apareció una: el supply de BURNIE según GoPlus (937.805.059,97) contra la cadena
(935.926.575,83).

**Un tercero que no responde o no tiene el token.** No responde: gap `source_unavailable`, la fila
`unverified` con "did not answer" y el módulo `partial`. GoPlus contesta sus propios errores con HTTP
200 (`{"code":4029,"message":"too many requests"}`, visto en 3 de 20 tokens de la primera corrida): un
límite (4029) o un error del servidor (5000) es una lectura fallida, se reintenta y nunca se guarda ni
se cachea. No tiene el mint: gap `unverifiable`, sin `partial` (no es una falla de lectura), y la fila
dice "No check of this token", nunca "did not answer".

## Consecuencias

- Integrar otro proveedor exige primero revisar sus términos y anotarlo en esta tabla. Ninguno de los
  listados autoriza por escrito mostrar su puntaje, y el producto no muestra puntajes: solo lo que el
  tercero dice sobre hechos que el caso también lee.
- Si GoPlus publica términos que no permitan mostrarlo, se apaga quitando el cliente del runtime: el
  motor y el presenter no dependen de él.

## Enmienda de hardening (2026-11-13)

GoPlus y la cuenta de holders de Jupiter quedan **apagados por defecto en live** (`GOPLUS_ENABLED`,
`JUPITER_HOLDERS_ENABLED`) hasta tener permiso escrito para este uso: que un proveedor no publique
términos no es un permiso. Apagados, no se les manda nada y el módulo lo dice como gap abierto ("GoPlus
was not asked: it is off in this deployment until its terms allow this use."; "The holder count was not
read: …"). La decisión de encenderlos es de los socios (`docs/backend/open-decisions.md`).
