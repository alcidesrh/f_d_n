<script lang="ts">
  /**
   * La app de pilotos, del lado de la oficina: por empresa, los pilotos y su
   * cuenta para la app (crearla con `piloto.editar`) y los avisos a mano, a
   * todos o a los elegidos (con `piloto.logistica` o `piloto.administracion`).
   * Los avisos llegan al canal del sistema del piloto y a su teléfono; no se
   * responden.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { coincide } from '#lib/dominio/chat/modelo.ts'
  import type { EmpresaPilotos, PilotoGestion } from '#lib/dominio/piloto/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { avisarPilotos, crearCuentaPiloto, fetchGestionPilotos } from '#lib/piloto/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let empresas = $state.raw<EmpresaPilotos[] | null>(null)
  let error = $state('')
  let empresaId = $state<number | null>(null)
  let pestana = $state<'cuentas' | 'aviso'>('cuentas')
  let buscar = $state('')
  const empresa = $derived(empresas?.find((e) => e.id === empresaId) ?? null)
  const visibles = $derived((empresa?.pilotos ?? []).filter((p) => coincide(`${p.codigo} ${p.nombre} ${p.cuenta?.username ?? ''}`, buscar)))
  const conCuenta = $derived((empresa?.pilotos ?? []).filter((p) => p.cuenta?.activo))
  const sinCuenta = $derived((empresa?.pilotos ?? []).filter((p) => !p.cuenta).length)

  async function cargar() {
    try {
      empresas = (await fetchGestionPilotos()).empresas
      if (!empresas.some((e) => e.id === empresaId)) empresaId = empresas[0]?.id ?? null
      error = ''
    } catch (e) {
      error = textoDeError(e) || 'No se pudieron cargar los pilotos.'
    }
  }
  void cargar()

  function elegirEmpresa(id: number) {
    empresaId = id
    elegidos = []
    if (!empresas?.find((e) => e.id === id)?.avisar) pestana = 'cuentas'
  }

  // El aviso a mano.
  let aTodos = $state(true)
  let elegidos = $state<number[]>([])
  let texto = $state('')
  let enviando = $state(false)
  const puedeEnviar = $derived(texto.trim() !== '' && (aTodos || elegidos.length > 0))

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (!empresa || !puedeEnviar || enviando) return
    enviando = true
    try {
      const { enviados } = await avisarPilotos(empresa.id, aTodos ? null : elegidos, texto)
      avisos.exito(enviados === 1 ? 'Aviso enviado a 1 piloto' : `Aviso enviado a ${enviados} pilotos`)
      texto = ''
      elegidos = []
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo enviar el aviso.')
    } finally {
      enviando = false
    }
  }

  // La cuenta de un piloto.
  let cuentaDe = $state<PilotoGestion | null>(null)
  let usuario = $state('')
  let clave = $state('')
  let verClave = $state(false)
  let creando = $state(false)
  let errorCuenta = $state('')

  function abrirCuenta(p: PilotoGestion) {
    cuentaDe = p
    usuario = p.codigo
    clave = ''
    verClave = false
    errorCuenta = ''
  }

  async function crearCuenta(e: SubmitEvent) {
    e.preventDefault()
    if (!cuentaDe || !usuario.trim() || clave.length < 8) return
    creando = true
    errorCuenta = ''
    try {
      await crearCuentaPiloto(cuentaDe.id, usuario.trim(), clave)
      avisos.exito(`Cuenta creada para ${cuentaDe.nombre}`)
      cuentaDe = null
      clave = ''
      await cargar()
    } catch (err) {
      errorCuenta = textoDeError(err) || 'No se pudo crear la cuenta.'
    } finally {
      creando = false
    }
  }
</script>

<div class="@container mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !empresas}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !empresas.length}
    <p class="rounded-lg border border-dashed border-linea-2 px-4 py-8 text-center text-sm text-tinta-3">No ve ni atiende pilotos de ninguna empresa.</p>
  {:else}
    <div class="flex flex-wrap items-end gap-3">
      {#if empresas.length > 1}
        <Campo etiqueta="Empresa" para="empresa-pilotos" class="w-full max-w-xs">
          <select id="empresa-pilotos" class={seleccion} value={empresaId} onchange={(e) => elegirEmpresa(Number(e.currentTarget.value))}>
            {#each empresas as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
          </select>
        </Campo>
      {:else}
        <h2 class="text-lg font-semibold">{empresas[0].nombre}</h2>
      {/if}
      {#if empresa?.avisar}
        <Segmentado class="ml-auto" etiqueta="Sección" opciones={[{ id: 'cuentas', nombre: 'Cuentas' }, { id: 'aviso', nombre: 'Enviar aviso' }] as const} valor={pestana} onelegir={(v) => (pestana = v)} />
      {/if}
    </div>

    {#if empresa && pestana === 'cuentas'}
      <section class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <p class="flex-1 text-sm text-tinta-2">
            <span class="font-semibold text-tinta tabular-nums">{empresa.pilotos.length}</span> {empresa.pilotos.length === 1 ? 'piloto' : 'pilotos'}{sinCuenta ? `, ${sinCuenta} sin cuenta para la app` : ''}. Solo la app de pilotos acepta estas cuentas.
          </p>
          <label class="relative w-full @lg:w-64">
            <span class="sr-only">Buscar piloto</span>
            <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
            <input type="search" class="{control} pl-9" placeholder="Buscar por código o nombre" bind:value={buscar} />
          </label>
        </div>

        {#if !empresa.pilotos.length}
          <p class="rounded-lg border border-dashed border-linea-2 px-4 py-8 text-center text-sm text-tinta-3">Esta empresa no tiene pilotos.</p>
        {:else}
          <ul class="divide-y divide-linea rounded-lg border border-linea bg-papel">
            {#each visibles as p (p.id)}
              <li class="flex items-center gap-3 px-4 py-3">
                <span class="w-16 flex-none text-sm font-semibold tabular-nums">{p.codigo}</span>
                <span class="min-w-0 flex-1 truncate">{p.nombre}</span>
                {#if p.cuenta}
                  <span class="flex items-center gap-2 text-sm text-tinta-2">
                    <Icono nombre="phone-android-outline" tam={18} class={p.cuenta.activo ? 'text-jade' : 'text-tinta-3'} />{p.cuenta.username}
                    {#if !p.cuenta.activo}<span class="rounded bg-ambar-suave px-1.5 text-xs font-medium text-ambar">Inactiva</span>{/if}
                  </span>
                {:else if empresa.editar}
                  <Boton tam="sm" variante="quieto" icono="person-add-outline" onclick={() => abrirCuenta(p)}>Crear cuenta</Boton>
                {:else}
                  <span class="text-sm text-tinta-3">Sin cuenta</span>
                {/if}
              </li>
            {:else}
              <li class="px-4 py-6 text-center text-sm text-tinta-3">Ningún piloto coincide con «{buscar}».</li>
            {/each}
          </ul>
        {/if}
      </section>
    {:else if empresa}
      <form class="flex max-w-2xl flex-col gap-4" onsubmit={enviar}>
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium">Para</legend>
          <Segmentado etiqueta="Para" opciones={[{ id: 'todos', nombre: `Todos con cuenta (${conCuenta.length})` }, { id: 'algunos', nombre: 'Algunos' }] as const} valor={aTodos ? 'todos' : 'algunos'} onelegir={(v) => (aTodos = v === 'todos')} />
          {#if !aTodos}
            <div class="flex max-h-64 flex-col overflow-y-auto rounded-lg border border-linea bg-papel">
              {#each conCuenta as p (p.id)}
                {@const id = p.cuenta!.id}
                <label class="flex items-center gap-3 px-3 py-2 text-sm hover:bg-realce">
                  <input type="checkbox" class="size-4 accent-[var(--color-jade)]" checked={elegidos.includes(id)} onchange={(e) => (elegidos = e.currentTarget.checked ? [...elegidos, id] : elegidos.filter((x) => x !== id))} />
                  <span class="w-14 tabular-nums text-tinta-2">{p.codigo}</span>{p.nombre}
                </label>
              {:else}
                <p class="px-3 py-4 text-sm text-tinta-3">Ningún piloto de esta empresa tiene cuenta activa.</p>
              {/each}
            </div>
            <p class="text-xs text-tinta-3">{elegidos.length === 1 ? '1 piloto elegido' : `${elegidos.length} pilotos elegidos`}</p>
          {/if}
        </fieldset>
        <Campo etiqueta="Aviso" para="aviso-pilotos" ayuda="Les llega al chat y al teléfono, con su nombre. No pueden responderlo.">
          <textarea id="aviso-pilotos" class="{control} h-auto min-h-32 py-2 leading-relaxed" rows="5" maxlength="2000" bind:value={texto}></textarea>
        </Campo>
        <div><Boton type="submit" variante="principal" icono="send-outline" ocupado={enviando} disabled={!puedeEnviar}>Enviar aviso</Boton></div>
      </form>
    {/if}
  {/if}
</div>

{#if cuentaDe}
  <Dialogo titulo="Cuenta de {cuentaDe.nombre}" descripcion="Con esta cuenta entra a la app de pilotos." ancho="sm" bind:abierto={() => true, (x) => !x && !creando && (cuentaDe = null)}>
    <form id="cuenta-piloto" class="flex flex-col gap-4" onsubmit={crearCuenta}>
      <Campo etiqueta="Usuario" para="cuenta-usuario">
        <input id="cuenta-usuario" class={control} autocomplete="off" bind:value={usuario} />
      </Campo>
      <Campo etiqueta="Contraseña" para="cuenta-clave" ayuda="Al menos 8 caracteres. Désela al piloto en persona.">
        <div class="relative">
          <input id="cuenta-clave" class="{control} pr-11" type={verClave ? 'text' : 'password'} autocomplete="new-password" bind:value={clave} />
          <button type="button" class="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-tinta-3 hover:bg-realce" aria-label={verClave ? 'Ocultar la contraseña' : 'Mostrar la contraseña'} onclick={() => (verClave = !verClave)}>
            <Icono nombre={verClave ? 'visibility-off-outline' : 'visibility-outline'} tam={18} />
          </button>
        </div>
      </Campo>
      {#if errorCuenta}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorCuenta}</p>{/if}
    </form>
    {#snippet pie()}
      <Boton variante="quieto" disabled={creando} onclick={() => (cuentaDe = null)}>Cancelar</Boton>
      <Boton type="submit" form="cuenta-piloto" variante="principal" ocupado={creando} disabled={!usuario.trim() || clave.length < 8}>Crear cuenta</Boton>
    {/snippet}
  </Dialogo>
{/if}
