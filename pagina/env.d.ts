/// <reference types="vite/client" />

/** Un cargador por grupo de íconos (`grupoIcono`), del plugin `iconosEnGrupos` de `vite.config.ts`. */
declare module 'virtual:iconos' {
  import type { GrupoIconos } from '@/iconos'
  const grupos: ReadonlyArray<() => Promise<{ default: GrupoIconos }>>
  export default grupos
}
