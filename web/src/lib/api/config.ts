/**
 * Dónde está el backend. Rutas relativas: la app y la API las sirve el mismo
 * Caddy, así funciona igual en `localhost`, por la IP de la red local o dentro
 * de las apps de Capacitor (que cargan el frontend desplegado).
 */
const absoluta = (url: string) =>
  typeof window === 'undefined' ? url : new URL(url, window.location.origin).href

export const config = {
  graphqlUrl: absoluta(import.meta.env.VITE_GRAPHQL_ENDPOINT ?? '/graphql'),
  restUrl: absoluta(import.meta.env.VITE_REST_ENDPOINT ?? '/api').replace(/\/$/, ''),
  mercureUrl: absoluta(import.meta.env.VITE_MERCURE_URL ?? '/.well-known/mercure'),
} as const
