import type { Idioma } from '../idiomas.ts'
import type { Contenido } from './tipos.ts'
import es from './es.ts'
import en from './en.ts'
import fr from './fr.ts'
import de from './de.ts'
import it from './it.ts'

const CONTENIDO: Record<Idioma, Contenido> = { es, en, fr, de, it }

export const contenido = (idioma: Idioma): Contenido => CONTENIDO[idioma] ?? es
export { CONTACTO } from './tipos.ts'
export type { Contenido, Seccion, Servicio } from './tipos.ts'
