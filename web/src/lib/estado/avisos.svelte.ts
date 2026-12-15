/** Avisos breves del shell (abajo, sin tapar la acción). Un error se queda hasta cerrarlo. */
export type Tono = 'exito' | 'aviso' | 'error' | 'info'

export interface Aviso {
  id: number
  tono: Tono
  texto: string
  /** Un botón en el aviso (p. ej. «Recargar»). */
  accion?: { texto: string; hacer: () => void }
}

class Avisos {
  lista = $state<Aviso[]>([])
  #siguiente = 1

  mostrar(tono: Tono, texto: string, ms = tono === 'error' ? 0 : 4500, accion?: Aviso['accion']) {
    const id = this.#siguiente++
    this.lista = [...this.lista.slice(-3), { id, tono, texto, accion }]
    if (ms) setTimeout(() => this.cerrar(id), ms)
    return id
  }

  exito = (t: string) => this.mostrar('exito', t)
  aviso = (t: string) => this.mostrar('aviso', t)
  error = (t: string) => this.mostrar('error', t)
  info = (t: string) => this.mostrar('info', t)
  /** Aviso que se queda hasta cerrarlo, con un botón. */
  conAccion = (tono: Tono, t: string, accion: NonNullable<Aviso['accion']>) => this.mostrar(tono, t, 0, accion)

  cerrar(id: number) {
    this.lista = this.lista.filter((a) => a.id !== id)
  }
}

export const avisos = new Avisos()
