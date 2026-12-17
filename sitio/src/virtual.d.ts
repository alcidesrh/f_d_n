/** Módulos que arma el plugin `fdn-iconos` de vite.config.ts. */
declare module 'virtual:icono/*' {
  const cuerpo: string
  export default cuerpo
}
declare module 'virtual:iconos' {
  const grupos: ReadonlyArray<() => Promise<{ default: Record<string, string> }>>
  export default grupos
}
