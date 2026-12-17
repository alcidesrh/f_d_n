<script lang="ts">
  /**
   * Alta de una tarifa dentro del diálogo del trayecto: el origen y el destino
   * son los del trayecto y no se cambian; el usuario lo pone el backend con la
   * sesión. Validación y cuerpo en `#lib/dominio/tarifa/edicion.ts`.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { altaDeTarifa, CLASES_ASIENTO, erroresNuevaTarifa, fechaHoraLocal, nuevaTarifa, type ErroresTarifa } from '#lib/dominio/tarifa/edicion.ts'
  import type { EmpresaMapa } from '#lib/dominio/tarifa/mapa.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { untrack } from 'svelte'
  import { crearTarifa, type OpcionCatalogo } from './api.ts'

  let { trayecto, empresas, sinEmpresa, busClases, buses, oncancelar, oncreada }: {
    trayecto: { id: number; origen: string; destino: string }
    empresas: EmpresaMapa[]
    /** Puede crear tarifas para todas las empresas (sin empresa). */
    sinEmpresa: boolean
    busClases: OpcionCatalogo[]
    buses: OpcionCatalogo[]
    oncancelar: () => void
    oncreada: () => void
  } = $props()

  let form = $state(untrack(() => nuevaTarifa(trayecto, new Date(), !sinEmpresa && empresas.length === 1 ? empresas[0]!.id : null)))
  let intentado = $state(false)
  let guardando = $state(false)
  let error = $state('')
  const errores = $derived<ErroresTarifa>(intentado ? erroresNuevaTarifa(form, sinEmpresa) : {})

  const numeroO = (v: string) => (v === '' ? null : Number(v))

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    intentado = true
    error = ''
    if (Object.keys(erroresNuevaTarifa(form, sinEmpresa)).length) return
    guardando = true
    try {
      await crearTarifa(altaDeTarifa(form, trayecto.id))
      avisos.exito('Tarifa creada')
      oncreada()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<form class="@container/alta flex flex-col gap-4 rounded-lg border border-linea bg-anden p-4" aria-label="Nueva tarifa" novalidate onsubmit={guardar}>
  <p class="font-semibold">Nueva tarifa de {trayecto.origen} a {trayecto.destino}</p>
  <div class="grid grid-cols-1 gap-3 @md/alta:grid-cols-2 @2xl/alta:grid-cols-3">
    <Campo etiqueta="Nombre" para="nt-nombre" error={errores.nombre} class="@2xl/alta:col-span-2">
      <input id="nt-nombre" class={control} maxlength="255" bind:value={form.nombre} aria-invalid={!!errores.nombre} />
    </Campo>
    <Campo etiqueta="Empresa" para="nt-empresa" error={errores.empresaId}>
      <select id="nt-empresa" class={seleccion} value={form.empresaId === null ? '' : String(form.empresaId)} onchange={(e) => (form.empresaId = numeroO(e.currentTarget.value))} aria-invalid={!!errores.empresaId}>
        <option value="">{sinEmpresa ? 'Todas las empresas' : 'Elige la empresa'}</option>
        {#each empresas as e (e.id)}<option value={String(e.id)}>{e.nombre}</option>{/each}
      </select>
    </Campo>
    <Campo etiqueta="Clase de asiento" para="nt-clase" error={errores.clase}>
      <select id="nt-clase" class={seleccion} bind:value={form.clase}>
        {#each CLASES_ASIENTO as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
      </select>
    </Campo>
    <Campo etiqueta="Clase de bus" para="nt-busclase">
      <select id="nt-busclase" class={seleccion} value={form.busClaseId === null ? '' : String(form.busClaseId)} onchange={(e) => (form.busClaseId = numeroO(e.currentTarget.value))}>
        <option value="">Cualquiera</option>
        {#each busClases as c (c.id)}<option value={String(c.id)}>{c.etiqueta}</option>{/each}
      </select>
    </Campo>
    <Campo etiqueta="Bus" para="nt-bus">
      <select id="nt-bus" class={seleccion} value={form.busId === null ? '' : String(form.busId)} onchange={(e) => (form.busId = numeroO(e.currentTarget.value))}>
        <option value="">Cualquiera</option>
        {#each buses as b (b.id)}<option value={String(b.id)}>{b.etiqueta}</option>{/each}
      </select>
    </Campo>
    <Campo etiqueta="Horario" para="nt-desde" error={errores.horaDesde ?? errores.horaHasta} ayuda="Vacío: a cualquier hora.">
      <div class="flex items-center gap-2">
        <input id="nt-desde" type="time" class="{control} tabular-nums" aria-label="Desde" value={form.horaDesde ?? ''} oninput={(e) => (form.horaDesde = e.currentTarget.value || null)} />
        <span class="text-tinta-3" aria-hidden="true">a</span>
        <input type="time" class="{control} tabular-nums" aria-label="Hasta" value={form.horaHasta ?? ''} oninput={(e) => (form.horaHasta = e.currentTarget.value || null)} />
      </div>
    </Campo>
    <Campo etiqueta="Precio (Q)" para="nt-precio" error={errores.precio}>
      <input id="nt-precio" type="number" inputmode="decimal" min="0" max="100000" step="0.01" class="{control} text-right tabular-nums" value={form.precio ?? ''} oninput={(e) => (form.precio = e.currentTarget.value === '' ? null : e.currentTarget.valueAsNumber)} aria-invalid={!!errores.precio} />
    </Campo>
    <Campo etiqueta="Vigente desde" para="nt-vigente" error={errores.vigenteDesde}>
      <input id="nt-vigente" type="datetime-local" class="{control} tabular-nums" value={form.vigenteDesde ? fechaHoraLocal(form.vigenteDesde) : ''} oninput={(e) => (form.vigenteDesde = e.currentTarget.value ? new Date(e.currentTarget.value) : null)} aria-invalid={!!errores.vigenteDesde} />
    </Campo>
  </div>
  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  <div class="flex flex-wrap justify-end gap-2">
    <Boton variante="quieto" type="button" disabled={guardando} onclick={oncancelar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" icono="check" ocupado={guardando}>Guardar tarifa</Boton>
  </div>
</form>
