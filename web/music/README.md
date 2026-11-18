# Música del reproductor

Las canciones que pongas en esta carpeta aparecen en el reproductor de la página (el botón **music**, abajo
a la derecha). El build las toma solo: no hace falta registrarlas en ningún lado.

- Formatos: `.mp3`, `.ogg`, `.opus`, `.m4a`, `.wav`, `.flac`.
- El nombre del archivo es el título que se muestra: `01 - artista - tema.mp3` se ve como `artista - tema`
  (un número al principio solo ordena la lista).
- El orden es alfabético por nombre de archivo.
- Después de agregar o quitar canciones: `pnpm build` en `web/` (así se actualiza `web/dist`, que es lo que
  sirve producción). Con `pnpm dev` aparecen al recargar.
- **Las canciones no van a git** (`.gitignore`): pesan mucho. Quedan en esta carpeta, y `pnpm build` las copia a
  `web/dist`, que el túnel sirve desde este checkout. Otro checkout o un deploy desde CI no las tiene hasta
  que se copien ahí y se haga el build.
- Solo música con permiso para publicarla: lo que esté acá se sirve a cualquiera que abra la página.
