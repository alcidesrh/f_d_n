/**
 * El backend (`PaginaController`) sirve `pagina/<ruta>/index.html` si existe y,
 * si no, la SPA (`index.html`). SvelteKit, sin barra final, escribe
 * `<ruta>.html`: se mueve cada uno a su carpeta para que el backend lo
 * encuentre. `index.html` (la raíz) no se toca: es la SPA de respaldo.
 */
import { readdirSync, renameSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = process.env.SITIO_SALIDA ?? fileURLToPath(new URL('../build', import.meta.url))

/** @param {string} dir */
function recorrer(dir) {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) {
      if (nombre !== '_app') recorrer(ruta)
      continue
    }
    if (!nombre.endsWith('.html') || (dir === raiz && nombre === 'index.html')) continue
    if (nombre === 'index.html') continue
    const carpeta = join(dir, basename(nombre, '.html'))
    if (!existsSync(carpeta)) mkdirSync(carpeta)
    renameSync(ruta, join(carpeta, 'index.html'))
  }
}

recorrer(raiz)
console.log(`Páginas movidas a sus carpetas en ${raiz}`)
