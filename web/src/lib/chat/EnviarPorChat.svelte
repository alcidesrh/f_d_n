<script lang="ts">
  /**
   * Enviar registros del sistema (boletos, salidas, lo elegido en un
   * catálogo) a personas o grupos del chat, con una nota opcional. Cada quien
   * los recibe como tarjetas que se abren con sus propios permisos.
   */
  import type { Referencia } from '#lib/dominio/chat/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Destinos from './Destinos.svelte'
  import { chat } from './estado.svelte.ts'
  import { tituloDeEnvio } from '#lib/dominio/chat/modelo.ts'

  let { referencias, etiqueta, onenviado, oncerrar }: {
    referencias: Referencia[]
    /** Cómo se llama lo que se envía, si es uno: «Boleto 1204», «Bus 41». */
    etiqueta?: string
    onenviado?: (canales: number[]) => void
    oncerrar: () => void
  } = $props()

  const t = $derived(tituloDeEnvio(referencias, etiqueta))

  async function enviar(d: { usuarios: number[]; canales: number[] }, nota: string) {
    const canales = await chat.compartir(d, referencias, nota)
    const n = d.usuarios.length + d.canales.length
    avisos.exito(n === 1 ? 'Enviado por el chat.' : `Enviado a ${n} destinos del chat.`)
    onenviado?.(canales)
    oncerrar()
  }
</script>

<Destinos titulo={t.titulo} vista={t.vista} accion="Enviar" conNota onenviar={enviar} {oncerrar} />
