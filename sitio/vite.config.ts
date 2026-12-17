/**
 * Página web pública de venta (ADR-021, ADR-023), rehecha en SvelteKit.
 *
 * Se sirve bajo `/pagina/` desde el backend (`PaginaController`): la salida
 * va a `SITIO_SALIDA` (por defecto `build/`; para publicarla, la carpeta
 * `backend/public/pagina`). Las páginas informativas se prerenderizan en cada
 * idioma (SEO); el resto es la SPA de respaldo (`index.html`), que el backend
 * entrega para cualquier ruta sin HTML propio.
 *
 * La API es del mismo origen (`/api/publico`, Mercure y el mapa base en
 * `/mapas`); en desarrollo Vite los reenvía al backend (`PAGINA_BACKEND`).
 */
import { readFileSync } from 'node:fs'
import type { ClientRequest, IncomingMessage } from 'node:http'
import { Agent } from 'node:https'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { sveltekit } from '@sveltejs/kit/vite'
import adapter from '@sveltejs/adapter-static'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { BASE } from './src/lib/base.ts'
import { GRUPOS_ICONOS, grupoIcono, nombreIcono, type GrupoIconos } from './src/lib/dominio/iconos.ts'

const salida = process.env.SITIO_SALIDA ?? fileURLToPath(new URL('./build', import.meta.url))
const backend = process.env.PAGINA_BACKEND ?? 'https://localhost'
/** Dominio público: URL canónicas, versiones por idioma y sitemap. */
const origen = (process.env.PAGINA_ORIGEN ?? 'https://transportesfuentedelnorte.com').replace(/\/$/, '')

/**
 * Desde otro equipo de la red (un teléfono) el `Host` que llega no es un sitio
 * de Caddy: se le pide al backend por su nombre (el original va en
 * `X-Forwarded-Host`) y el certificado también. Sin `changeOrigin`: el backend
 * arma la vuelta del banco (3-D Secure) en este mismo origen, como en producción.
 */
const agenteBackend = backend.startsWith('https:') ? new Agent({ servername: new URL(backend).hostname, rejectUnauthorized: false }) : undefined
const hostBackend = new URL(backend).host
const alBackend = {
  target: backend,
  changeOrigin: false,
  secure: false,
  agent: agenteBackend,
  configure: (proxy: { on(evento: 'proxyReq', f: (salida: ClientRequest, entrada: IncomingMessage) => void): void }) =>
    proxy.on('proxyReq', (salidaReq, entrada) => {
      const host = entrada.headers.host ?? ''
      if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return
      salidaReq.setHeader('x-forwarded-host', host)
      salidaReq.setHeader('host', hostBackend)
    }),
}

type SetIconos = { icons: Record<string, { body: string }>; aliases?: Record<string, { parent: string }> }
let set: SetIconos | undefined
const leerSet = (): SetIconos =>
  (set ??= JSON.parse(readFileSync(createRequire(import.meta.url).resolve('@iconify-json/material-symbols/icons.json'), 'utf8')))
const cuerpo = (nombre: string): string | undefined => {
  const s = leerSet()
  return s.icons[nombre]?.body ?? s.icons[s.aliases?.[nombre]?.parent ?? '']?.body
}

/**
 * Íconos de Material Symbols como SVG, sin fuente ni llamadas a Iconify:
 * - `virtual:icono/<nombre>`: el dibujo de uno que la página usa (se compila con ella).
 * - `virtual:iconos`: los que se eligen en la administración (el de cada enclave),
 *   repartidos en `GRUPOS_ICONOS` chunks que se piden solo cuando se usan.
 */
function iconos(): Plugin {
  const UNO = 'virtual:icono/'
  const GRUPOS = 'virtual:iconos'
  let grupos: GrupoIconos[] | undefined
  const repartir = () => {
    const s = leerSet()
    const r = Array.from({ length: GRUPOS_ICONOS }, (): GrupoIconos => ({}))
    const agregar = (nombre: string, c: string | undefined) => {
      if (c !== undefined && nombreIcono(nombre) === nombre) r[grupoIcono(nombre)]![nombre] = c
    }
    for (const [nombre, icono] of Object.entries(s.icons)) agregar(nombre, icono.body)
    for (const [nombre, { parent }] of Object.entries(s.aliases ?? {})) if (nombre !== `${parent}-outline`) agregar(nombre, s.icons[parent]?.body)
    return r
  }
  return {
    name: 'fdn-iconos',
    resolveId: (id) => (id.startsWith(UNO) || id === GRUPOS || id.startsWith(`${GRUPOS}/`) ? `\0${id}` : undefined),
    load(id) {
      if (id.startsWith(`\0${UNO}`)) {
        const nombre = id.slice(UNO.length + 1)
        const c = cuerpo(nombre)
        if (c === undefined) this.error(`No existe el ícono material-symbols:${nombre}`)
        return `export default ${JSON.stringify(c)}`
      }
      if (id === `\0${GRUPOS}`)
        return `export default [${Array.from({ length: GRUPOS_ICONOS }, (_, k) => `() => import('${GRUPOS}/${k}')`).join(', ')}]`
      if (id.startsWith(`\0${GRUPOS}/`)) return `export default ${JSON.stringify((grupos ??= repartir())[Number(id.slice(GRUPOS.length + 2))] ?? {})}`
    },
  }
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    iconos(),
    sveltekit({
      adapter: adapter({ pages: salida, assets: salida, fallback: 'index.html', precompress: false, strict: true }),
      compilerOptions: { runes: true },
      paths: { base: BASE, relative: false },
      prerender: { entries: ['*'], handleHttpError: 'fail', handleMissingId: 'warn' },
    }),
  ],
  define: { __ORIGEN__: JSON.stringify(origen) },
  server: {
    port: 9100,
    strictPort: true,
    host: '0.0.0.0',
    proxy: {
      '/api': alBackend,
      '/.well-known/mercure': alBackend,
      '/mapas': alBackend,
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
