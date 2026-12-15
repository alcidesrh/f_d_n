<script lang="ts" module>
  import { fetchCatalogosCliente, type CatalogosCliente } from './api.ts'

  // Tipos de documento y nacionalidades: se leen una vez por pestaña.
  let catalogos = $state.raw<CatalogosCliente | null>(null)
  let pedido: Promise<void> | null = null
  function cargarCatalogos() {
    pedido ??= fetchCatalogosCliente()
      .then((c) => {
        catalogos = c
      })
      .catch(() => {
        pedido = null
      })
  }
</script>

<script lang="ts">
  /**
   * Registrar o corregir un cliente sin salir de la venta. Con un NIT válido
   * se consulta la SAT; en el alta, mientras se escribe, aparecen los ya
   * registrados que se parecen, para usar ese y no duplicarlo (ADR-068).
   */
  import { cuiValido } from '#lib/dominio/venta/cui.ts'
  import { nitValido, normalizarNit } from '#lib/dominio/venta/nit.ts'
  import type { Cliente, ClienteDatos, ClienteParecido } from '#lib/dominio/venta/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { clientesParecidos, consultarNit, crearCliente, editarCliente, errorVenta } from './api.ts'

  let {
    abierto = $bindable(false),
    cliente,
    sugerido = '',
    onguardado,
  }: { abierto?: boolean; cliente: Cliente | null; sugerido?: string; onguardado: (c: Cliente) => void } = $props()

  type Datos = { nit: string; nombre: string; apellido: string; telefono: string; email: string; nacionalidad: number | null; tipoDocumento: number | null; numeroDocumento: string }
  const vacio = (): Datos => ({ nit: 'CF', nombre: '', apellido: '', telefono: '', email: '', nacionalidad: null, tipoDocumento: null, numeroDocumento: '' })

  let d = $state<Datos>(vacio())
  let tocado = $state(false)
  let guardando = $state(false)
  let error = $state('')
  let parecidos = $state.raw<ClienteParecido[]>([])
  let esOtro = $state(false)
  let ayudaNit = $state('Sin guion. CF si es consumidor final.')
  let nombreSat = $state('')

  // Al abrir: los datos del cliente o lo que se había buscado.
  let antes = false
  $effect(() => {
    if (abierto && !antes) {
      cargarCatalogos()
      error = ''
      parecidos = []
      esOtro = false
      tocado = false
      const s = sugerido.trim()
      const pareceNit = /^[\dkK-]+$/.test(s)
      d = cliente
        ? {
            nit: cliente.nit,
            nombre: cliente.nombre,
            apellido: cliente.apellido ?? '',
            telefono: cliente.telefono ?? '',
            email: cliente.email ?? '',
            nacionalidad: cliente.nacionalidad,
            tipoDocumento: cliente.tipoDocumento,
            numeroDocumento: cliente.numeroDocumento ?? '',
          }
        : { ...vacio(), nit: pareceNit ? s : 'CF', nombre: pareceNit ? '' : s }
    }
    antes = abierto
  })

  const esDpi = $derived(catalogos?.tiposDocumento.find((t) => t.id === d.tipoDocumento)?.sigla === 'DPI')
  const errores = $derived({
    nit: !d.nit.trim() ? 'Escribe el NIT, o CF.' : normalizarNit(d.nit) !== 'CF' && !nitValido(normalizarNit(d.nit)) ? 'Ese NIT no es válido: revisa el dígito verificador.' : null,
    nombre: !d.nombre.trim() ? 'Escribe el nombre.' : null,
    email: d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) ? 'Ese correo no parece válido.' : null,
    telefono: d.telefono.length > 20 ? 'Máximo 20 caracteres.' : null,
    numeroDocumento: esDpi && d.numeroDocumento.trim() && !cuiValido(d.numeroDocumento) ? 'DPI inválido: revisa los 13 dígitos del CUI.' : null,
  })
  const valido = $derived(Object.values(errores).every((e) => !e))
  const hayFuertes = $derived(parecidos.some((p) => p.fuerte))

  const clave = (t: string) =>
    t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^0-9a-zA-Z]+/g, ' ').trim().toLowerCase()
  const nombreSatDistinto = $derived(!!nombreSat && clave(`${d.nombre} ${d.apellido}`) !== '' && clave(`${d.nombre} ${d.apellido}`) !== clave(nombreSat))

  // NIT válido: la SAT confirma que existe y da la razón social.
  let consultaNit: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    const limpio = normalizarNit(d.nit)
    clearTimeout(consultaNit)
    ayudaNit = 'Sin guion. CF si es consumidor final.'
    nombreSat = ''
    if (!abierto || limpio === 'CF' || !nitValido(limpio)) return
    consultaNit = setTimeout(async () => {
      ayudaNit = 'Consultando en la SAT…'
      try {
        const r = await consultarNit(limpio)
        if (normalizarNit(d.nit) !== limpio) return
        ayudaNit = `SAT: ${r.nombre}`
        nombreSat = r.nombre
        if (!d.nombre.trim()) d.nombre = r.nombre
      } catch (e) {
        ayudaNit = errorVenta(e)?.codigo === 'nit_inexistente' ? 'La SAT no reconoce este NIT: la factura sería rechazada.' : 'No se pudo consultar la SAT; se valida al facturar.'
      }
    }, 500)
  })

  // En el alta: los ya registrados que se parecen.
  let consultaParecidos: ReturnType<typeof setTimeout> | undefined
  let pedidoParecidos = 0
  $effect(() => {
    const huella = [d.nit, d.numeroDocumento, d.telefono, d.nombre, d.apellido].map((x) => x.trim()).join('|')
    clearTimeout(consultaParecidos)
    if (!abierto || cliente || huella === '||||' ) return
    const n = ++pedidoParecidos
    const datos = $state.snapshot(d)
    consultaParecidos = setTimeout(async () => {
      try {
        const r = await clientesParecidos(cuerpo(datos))
        if (n === pedidoParecidos) parecidos = r
      } catch {
        // El backend revisa igual al guardar.
      }
    }, 600)
  })

  function cuerpo(x: Datos): ClienteDatos {
    return {
      nit: normalizarNit(x.nit),
      nombre: x.nombre.trim(),
      apellido: x.apellido.trim() || null,
      telefono: x.telefono.trim() || null,
      email: x.email.trim() || null,
      nacionalidad: x.nacionalidad,
      tipoDocumento: x.tipoDocumento,
      numeroDocumento: x.numeroDocumento.trim() || null,
    }
  }

  function usar(c: Cliente) {
    onguardado(c)
    abierto = false
  }

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    tocado = true
    if (!valido) return
    guardando = true
    error = ''
    try {
      const body = cuerpo(d)
      const guardado = cliente ? await editarCliente(cliente.id, body) : await crearCliente({ ...body, registrarAunqueExista: esOtro })
      usar(guardado)
    } catch (err) {
      const ev = errorVenta(err)
      if (ev?.codigo === 'cliente_duplicado' && ev.parecidos) {
        pedidoParecidos++
        parecidos = ev.parecidos
      }
      error = ev?.error ?? 'No se pudo guardar el cliente.'
    } finally {
      guardando = false
    }
  }

  const ver = (k: keyof typeof errores) => (tocado ? errores[k] : null)
</script>

<Dialogo bind:abierto titulo={cliente ? 'Editar cliente' : 'Registrar cliente'} ancho="lg">
  <form id="form-cliente" class="grid grid-cols-1 gap-4 sm:grid-cols-2" onsubmit={guardar} novalidate>
    <Campo etiqueta="NIT" para="c-nit" ayuda={ayudaNit} error={ver('nit')}>
      <input id="c-nit" class={control} bind:value={d.nit} autocomplete="off" inputmode="text" aria-invalid={!!ver('nit')} />
    </Campo>
    <Campo etiqueta="Teléfono" para="c-tel" ayuda="Para reconocerlo cuando vuelva." error={ver('telefono')}>
      <input id="c-tel" class={control} bind:value={d.telefono} inputmode="tel" autocomplete="off" />
    </Campo>
    <Campo etiqueta="Nombre" para="c-nombre" error={ver('nombre')}>
      <input id="c-nombre" class={control} bind:value={d.nombre} autocomplete="off" aria-invalid={!!ver('nombre')} />
    </Campo>
    <Campo etiqueta="Apellido" para="c-apellido">
      <input id="c-apellido" class={control} bind:value={d.apellido} autocomplete="off" />
    </Campo>
    <Campo etiqueta="Correo" para="c-email" ayuda="Para enviarle la factura." error={ver('email')} class="sm:col-span-2">
      <input id="c-email" type="email" class={control} bind:value={d.email} autocomplete="off" />
    </Campo>
    <Campo etiqueta="Nacionalidad" para="c-nac">
      <select id="c-nac" class={seleccion} bind:value={d.nacionalidad}>
        <option value={null}>Sin indicar</option>
        {#each catalogos?.naciones ?? [] as n (n.id)}<option value={n.id}>{n.nombre}</option>{/each}
      </select>
    </Campo>
    <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
      <Campo etiqueta="Documento" para="c-tdoc">
        <select id="c-tdoc" class={seleccion} bind:value={d.tipoDocumento}>
          <option value={null}>—</option>
          {#each catalogos?.tiposDocumento ?? [] as t (t.id)}<option value={t.id}>{t.sigla ?? t.nombre}</option>{/each}
        </select>
      </Campo>
      <Campo etiqueta="Número" para="c-ndoc" error={ver('numeroDocumento')}>
        <input id="c-ndoc" class={control} bind:value={d.numeroDocumento} autocomplete="off" />
      </Campo>
    </div>
  </form>

  {#if nombreSatDistinto}
    <p class="mt-4 text-sm">
      La SAT lo registra como «{nombreSat}».
      <button type="button" class="font-medium text-jade underline" onclick={() => ((d.nombre = nombreSat), (d.apellido = ''))}>Usar ese nombre</button>
    </p>
  {/if}

  {#if parecidos.length}
    <div class="mt-4 rounded-md border {hayFuertes ? 'border-ambar bg-ambar-suave/50' : 'border-linea'} p-3">
      <p class="mb-2 text-sm font-semibold">{hayFuertes ? 'Este cliente parece estar ya registrado' : 'Clientes registrados que se parecen'}</p>
      <ul class="flex flex-col divide-y divide-linea">
        {#each parecidos as p (p.cliente.id)}
          <li class="flex items-center gap-3 py-2">
            <div class="min-w-0 flex-1">
              <div class="font-medium">{p.cliente.nombreCompleto}</div>
              <div class="text-xs text-tinta-2">NIT {p.cliente.nit}{#if p.cliente.numeroDocumento}, documento {p.cliente.numeroDocumento}{/if}{#if p.cliente.telefono}, tel. {p.cliente.telefono}{/if} · {p.motivo}</div>
            </div>
            <Boton tam="sm" onclick={() => usar(p.cliente)}>Usar este</Boton>
          </li>
        {/each}
      </ul>
      {#if hayFuertes && !cliente}
        <label class="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" class="size-4 accent-jade" bind:checked={esOtro} />
          Es otra persona: registrarla de todos modos
        </label>
      {/if}
    </div>
  {/if}

  {#if error}<p class="mt-4 rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

  {#snippet pie()}
    <Boton variante="quieto" onclick={() => (abierto = false)}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="form-cliente" ocupado={guardando} disabled={!cliente && hayFuertes && !esOtro}>{cliente ? 'Guardar cambios' : 'Registrar'}</Boton>
  {/snippet}
</Dialogo>
