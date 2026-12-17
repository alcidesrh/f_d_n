<script lang="ts">
  /** A qué roles se muestra una caja o un enlace: curaduría, no seguridad. Sin ninguno, a todos. */
  import { onMount } from 'svelte'
  import type { Persona } from '#lib/dominio/administracion/tipos.ts'
  import { opcionesDe } from '#lib/entidades/api.ts'
  import ElegirVarios from '#lib/ui/ElegirVarios.svelte'

  let { id, valor, oncambio, sujeto = 'la ven' }: { id: string; valor: Persona[]; oncambio: (v: Persona[]) => void; sujeto?: string } = $props()

  let roles = $state.raw<Array<{ id: number; nombre: string }>>([])
  let cargando = $state(true)

  onMount(async () => {
    try {
      roles = (await opcionesDe('Role')).map((o) => ({ id: Number(o.valor.split('/').pop()), nombre: o.etiqueta })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    } catch {
      roles = []
    } finally {
      cargando = false
    }
  })

  // Lo ya elegido se ve aunque los roles no hayan llegado todavía.
  const opciones = $derived([...roles, ...valor.filter((p) => !roles.some((r) => r.id === p.id)).map((p) => ({ id: p.id, nombre: p.label }))])
  const nombre = (n: number) => opciones.find((o) => o.id === n)?.nombre ?? String(n)
</script>

<div class="flex flex-col gap-2">
  <ElegirVarios {id} {opciones} valor={valor.map((p) => p.id)} oncambio={(ids) => oncambio(ids.map((n) => ({ id: n, label: nombre(n) })))} placeholder={cargando ? 'Cargando roles…' : 'Todos los roles'} vacio="No hay roles" />
  <p class="text-sm text-tinta-3">
    {valor.length ? `Solo ${sujeto} quien tenga alguno de estos roles (y pueda abrir lo que enlaza). El rol de sistema lo ve siempre.` : `Sin roles: ${sujeto} todos los que pueden abrir lo que enlaza.`}
  </p>
</div>
