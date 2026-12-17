import type { Clave } from '#lib/i18n/traducir.ts'
import type { NombreIcono } from '#lib/ui/iconos.ts'

/** Las páginas del menú: su ruta (sin idioma), su texto y su ícono. */
export const ENLACES: ReadonlyArray<{ ruta: string; texto: Clave; icono: NombreIcono }> = [
  { ruta: '', texto: 'nav.comprar', icono: 'boleto' },
  { ruta: 'mis-compras', texto: 'nav.misCompras', icono: 'recibo' },
  { ruta: 'servicios', texto: 'nav.servicios', icono: 'corona' },
  { ruta: 'estaciones', texto: 'nav.estaciones', icono: 'lugar' },
  { ruta: 'nosotros', texto: 'nav.nosotros', icono: 'bus' },
  { ruta: 'politicas', texto: 'nav.politicas', icono: 'info' },
  { ruta: 'contacto', texto: 'nav.contacto', icono: 'chat' },
]
