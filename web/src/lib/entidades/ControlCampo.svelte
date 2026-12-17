<script lang="ts">
  /** El control de un campo del formulario genérico, según su tipo. */
  import type { CampoFormulario } from '#lib/dominio/entidades/formulario.ts'
  import { etiquetaDeOpcion } from '#lib/dominio/entidades/formulario.ts'
  import { colorEmpresa } from '#lib/dominio/seguimiento/colores.ts'
  import { apariencia } from '#lib/estado/apariencia.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import SelectorRelacion from './SelectorRelacion.svelte'
  import type { Opcion } from './api.ts'

  let {
    campo,
    valor,
    oncambio,
    id,
    invalido = false,
    fijas = null,
  }: {
    campo: CampoFormulario
    valor: unknown
    oncambio: (v: unknown) => void
    id: string
    invalido?: boolean
    /** Opciones que da el backend para un campo que no es relación. */
    fijas?: Opcion[] | null
  } = $props()

  const RAMPAS: Array<[string, string]> = [
    ['blue', 'Azul'], ['sky', 'Celeste'], ['cyan', 'Cian'], ['teal', 'Verde azulado'], ['emerald', 'Esmeralda'], ['green', 'Verde'], ['lime', 'Lima'],
    ['yellow', 'Amarillo'], ['amber', 'Ámbar'], ['orange', 'Naranja'], ['red', 'Rojo'], ['rose', 'Rosa'], ['pink', 'Rosado'], ['fuchsia', 'Fucsia'],
    ['purple', 'Morado'], ['violet', 'Violeta'], ['indigo', 'Índigo'], ['slate', 'Gris azulado'], ['stone', 'Gris piedra'],
  ]

  const texto = $derived(typeof valor === 'string' ? valor : valor == null ? '' : String(valor))
  const invalid = $derived(invalido || undefined)
</script>

{#if fijas || campo.control === 'opciones'}
  {@const ops = fijas ?? campo.valores.map((v) => ({ valor: v, etiqueta: etiquetaDeOpcion(v) }))}
  {#if campo.multiple || ops.length > 12}
    <SelectorRelacion {id} opciones={ops} valor={valor as string | string[] | null} multiple={campo.multiple} onelegir={oncambio} invalido={invalido} limpiable={!campo.requerido} />
  {:else}
    <select {id} class={seleccion} aria-invalid={invalid} value={texto} onchange={(e) => oncambio(e.currentTarget.value)}>
      <option value="">{campo.requerido ? 'Elige…' : 'Sin elegir'}</option>
      {#each ops as o (o.valor)}<option value={o.valor}>{o.etiqueta}</option>{/each}
    </select>
  {/if}
{:else if campo.control === 'relacion'}
  <SelectorRelacion {id} destino={campo.destino} valor={valor as string | string[] | null} multiple={campo.multiple} onelegir={oncambio} invalido={invalido} limpiable={!campo.requerido} />
{:else if campo.control === 'booleano'}
  <div class="flex h-10 items-center">
    <Interruptor activo={valor === true} oncambio={oncambio}>{valor === true ? 'Sí' : 'No'}</Interruptor>
  </div>
{:else if campo.control === 'area'}
  <textarea {id} rows="3" class="{control} h-auto min-h-24 py-2 leading-relaxed" aria-invalid={invalid} value={texto} oninput={(e) => oncambio(e.currentTarget.value)}></textarea>
{:else if campo.control === 'lista'}
  <textarea
    {id}
    rows="3"
    class="{control} h-auto min-h-24 py-2 leading-relaxed"
    aria-invalid={invalid}
    aria-describedby="{id}-ayuda"
    value={Array.isArray(valor) ? valor.join('\n') : ''}
    oninput={(e) => oncambio(e.currentTarget.value.split('\n'))}></textarea>
  <span id="{id}-ayuda" class="sr-only">Un valor por línea.</span>
{:else if campo.control === 'color'}
  <div role="radiogroup" aria-label={campo.etiqueta} class="flex flex-wrap gap-1.5" {id}>
    {#each RAMPAS as [v, nombre] (v)}
      <button
        type="button"
        role="radio"
        aria-checked={texto === v}
        title={nombre}
        aria-label={nombre}
        class="grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-papel transition-shadow {texto === v ? 'ring-2 ring-tinta' : 'hover:ring-2 hover:ring-linea-2'}"
        style:background={colorEmpresa(v, apariencia.oscuro)}
        onclick={() => oncambio(texto === v && !campo.requerido ? '' : v)}>
        {#if texto === v}<Icono nombre="check" tam={18} class="text-white" />{/if}
      </button>
    {/each}
  </div>
{:else if campo.control === 'icono'}
  <div class="relative">
    <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-2">
      <Icono nombre={texto || 'help-outline'} tam={20} />
    </span>
    <input {id} class="{control} pl-10 font-mono text-sm" aria-invalid={invalid} value={texto} placeholder="Nombre del ícono, por ejemplo directions-bus" oninput={(e) => oncambio(e.currentTarget.value)} />
  </div>
{:else}
  <input
    {id}
    class={control}
    aria-invalid={invalid}
    type={campo.control === 'clave' ? 'password' : campo.control === 'correo' ? 'email' : campo.control === 'url' ? 'url' : campo.control === 'fecha' ? 'date' : campo.control === 'hora' ? 'time' : 'text'}
    inputmode={campo.control === 'entero' ? 'numeric' : campo.control === 'decimal' ? 'decimal' : undefined}
    autocomplete={campo.control === 'clave' ? 'new-password' : 'off'}
    value={texto}
    oninput={(e) => oncambio(e.currentTarget.value)} />
{/if}
