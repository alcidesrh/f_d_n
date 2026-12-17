import { sveltekit } from '@sveltejs/kit/vite'
import adapter from '@sveltejs/adapter-static'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'

/** Caddy sirve la salida desde el backend (`/app/public/web`, `make web`). */
const salida = fileURLToPath(new URL('../backend/public/web', import.meta.url))

/**
 * La app es una SPA: Caddy la sirve como archivos estáticos y todo lo demás
 * (`/api`, `/graphql`, Mercure) lo atiende el backend en el mismo origen.
 * En desarrollo, Vite reenvía esas rutas al backend (`FDN_BACKEND`, por
 * defecto el Caddy local).
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.FDN_BACKEND ?? 'https://localhost'
  const alBackend = { target: backend, changeOrigin: true, secure: false }

  return {
    plugins: [
      tailwindcss(),
      sveltekit({
        adapter: adapter({ pages: salida, assets: salida, fallback: 'index.html', precompress: false, strict: false }),
        compilerOptions: { runes: true },
        // Lo registra `lib/pwa/app.svelte.ts`, que avisa de las versiones nuevas en vez de recargar.
        serviceWorker: { register: false },
      }),
    ],
    server: {
      port: 9200,
      strictPort: true,
      host: true,
      proxy: {
        '/api': alBackend,
        '/graphql': alBackend,
        '/mapas': alBackend,
        '/.well-known/mercure': { ...alBackend, ws: false },
      },
    },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
    },
  }
})
