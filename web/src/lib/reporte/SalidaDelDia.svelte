<script lang="ts">
  /**
   * Elegir una salida: primero el día, luego la salida de ese día, que se
   * busca escribiendo la hora, la ruta, el bus o el número. Un día puede tener
   * más de cien salidas: se leen todas las páginas (con tope).
   */
  import { untrack } from 'svelte'
  import { aDia, aQuery, filtroInicial, horaDe } from '#lib/dominio/salida/filtro.ts'
  import type { SalidaFila } from '#lib/dominio/salida/types.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import type { Opcion } from '#lib/entidades/api.ts'
  import { fetchSalidas } from '#lib/salida/api.ts'
  import Campo from '#lib/ui/Campo.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let { salida, onelegir, id = 'reporte-salida' }: { salida: number | null; onelegir: (id: number | null, fila: SalidaFila | null) => void; id?: string } = $props()

  const MAX_PAGINAS = 10
  let dia = $state(aDia(new Date()))
  let salidas = $state.raw<SalidaFila[]>([])
  let cargando = $state(false)
  let error = $state<string | null>(null)
  let pedido = 0

  async function cargar(d: string) {
    const n = ++pedido
    cargando = true
    error = null
    try {
      const base = { ...filtroInicial(), estados: ['iniciada', 'abordando', 'programada', 'finalizada', 'cancelada'] as SalidaFila['estado'][], desde: d, hasta: d, orden: 'fecha' as const, direccion: 'asc' as const, porPagina: 100 }
      const todas: SalidaFila[] = []
      for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
        const r = await fetchSalidas(aQuery({ ...base, pagina }), true)
        if (n !== pedido) return
        todas.push(...r.items)
        if (todas.length >= r.total || !r.items.length) break
      }
      salidas = todas
    } catch {
      if (n === pedido) {
        salidas = []
        error = 'No se pudieron cargar las salidas de ese día.'
      }
    } finally {
      if (n === pedido) cargando = false
    }
  }

  $effect(() => {
    const d = dia
    untrack(() => cargar(d))
  })

  const opciones = $derived<Opcion[]>(
    salidas.map((s) => ({
      valor: String(s.id),
      etiqueta: [horaDe(s.fecha), s.ruta.nombre, s.bus ? `bus ${s.bus.codigo}` : null, `#${s.id}`].filter(Boolean).join(', '),
    })),
  )

  function cambiarDia(d: string) {
    if (!d || d === dia) return
    dia = d
    onelegir(null, null)
  }
</script>

<div class="grid grid-cols-1 gap-4 @lg:grid-cols-[11rem_minmax(0,1fr)]">
  <Campo etiqueta="Día de la salida" para="{id}-dia">
    <input id="{id}-dia" type="date" class={control} value={dia} onchange={(e) => cambiarDia(e.currentTarget.value)} />
  </Campo>
  <Campo etiqueta="Salida" para={id} error={error} ayuda={!cargando && !error && !salidas.length ? 'No hay salidas ese día.' : undefined}>
    <SelectorRelacion
      {id}
      opciones={opciones}
      valor={salida === null ? null : String(salida)}
      placeholder={cargando ? 'Cargando las salidas…' : 'Busca por hora, ruta, bus o número'}
      deshabilitado={cargando && !salidas.length}
      onelegir={(v) => {
        const n = typeof v === 'string' && v ? Number(v) : null
        onelegir(n, salidas.find((s) => s.id === n) ?? null)
      }} />
  </Campo>
</div>
