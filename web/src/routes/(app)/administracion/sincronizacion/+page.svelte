<script lang="ts">
  /**
   * Migración y sincronización con el legado (TerminalOmnibus): el interruptor
   * y el ciclo, la conexión y las instancias de FDN que lo leen, la
   * configuración del servidor sin secretos, los cambios que esperan ir allá y
   * los comandos de conciliar e importar. Ver pide `config.editar`; actuar,
   * `sistema.comandos`.
   */
  import { onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import ComandosPanel from '#lib/consola/ComandosPanel.svelte'
  import ComandosServidor from '#lib/consola/ComandosServidor.svelte'
  import type { ComandoServidor } from '#lib/dominio/consola/comandos.ts'
  import { describirResumen } from '#lib/dominio/programador/tareas.ts'
  import { avisosConfiguracion, esPrincipal, type EstadoAdministracion, type EstadoLegado } from '#lib/dominio/sincronizacion/administracion.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Pendientes from '#lib/sincronizacion/Pendientes.svelte'
  import { cambiar, cambiarSiFalla, correrAhora, fetchAdministracion, fetchLegado } from '#lib/sincronizacion/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  type Pestana = 'estado' | 'pendientes' | 'comandos'
  type SiFalla = 'permitir' | 'bloquear'
  const SI_FALLA: Array<{ id: SiFalla; nombre: string }> = [
    { id: 'permitir', nombre: 'Vende igual' },
    { id: 'bloquear', nombre: 'No vende' },
  ]

  let estado = $state.raw<EstadoAdministracion | null>(null)
  let legado = $state.raw<EstadoLegado | null>(null)
  let cargando = $state(false)
  let cargandoLegado = $state(false)
  let cambiando = $state(false)
  let cambiandoSiFalla = $state(false)
  let corriendo = $state<'ciclo' | 'barrido' | null>(null)
  let error = $state('')
  let actualizado = $state<Date | null>(null)
  let pestana = $state<Pestana>('estado')
  let host = $state.raw<ComandoServidor[]>([])
  let pidiendoInterruptor = $state<boolean | null>(null)
  let pidiendoSiFalla = $state<SiFalla | null>(null)

  const advertencias = $derived(estado ? avisosConfiguracion(estado, legado) : [])
  const sinTraer = $derived(estado?.salidasSinTraer?.conBoletos ?? [])
  const pendientesAqui = $derived(estado?.pendientesAqui?.total ?? 0)
  const pestanas = $derived<Array<{ id: Pestana; nombre: string }>>([
    { id: 'estado', nombre: 'Estado' },
    { id: 'pendientes', nombre: pendientesAqui ? `Pendientes (${pendientesAqui})` : 'Pendientes' },
    { id: 'comandos', nombre: 'Comandos y migración' },
  ])
  const programador = enlace('administracion-programador')
  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 ? 'Esta acción pide el permiso sistema.comandos (para ver basta config.editar).' : textoDeError(e))

  async function cargar(silent = true) {
    cargando = true
    try {
      estado = await fetchAdministracion(silent)
      actualizado = new Date()
      error = ''
    } catch (e) {
      error = mensaje(e)
    } finally {
      cargando = false
    }
  }

  async function cargarLegado() {
    cargandoLegado = true
    try {
      legado = await fetchLegado()
    } catch (e) {
      avisos.error(mensaje(e))
    } finally {
      cargandoLegado = false
    }
  }

  onMount(() => {
    void cargar(false)
    const timer = setInterval(() => document.visibilityState === 'visible' && pestana === 'estado' && void cargar(), 30_000)
    return () => clearInterval(timer)
  })

  async function interruptor() {
    const encender = pidiendoInterruptor
    if (encender === null) return
    cambiando = true
    try {
      const r = await cambiar(encender)
      if (r.aviso) avisos.aviso(r.aviso)
      else avisos.exito(encender ? 'Sincronización encendida.' : 'Sincronización apagada.')
      pidiendoInterruptor = null
      await Promise.all([cargar(), legado ? cargarLegado() : Promise.resolve()])
    } catch (e) {
      avisos.error(mensaje(e))
    } finally {
      cambiando = false
    }
  }

  async function correr(accion: 'ciclo' | 'barrido') {
    corriendo = accion
    try {
      await correrAhora(accion)
      avisos.exito(accion === 'ciclo' ? 'Ciclo en cola: el worker lo corre en unos segundos.' : 'Barrido en cola.')
      setTimeout(() => void cargar(), 6_000)
    } catch (e) {
      avisos.error(mensaje(e))
    } finally {
      corriendo = null
    }
  }

  async function siFalla() {
    const modo = pidiendoSiFalla
    if (!modo) return
    cambiandoSiFalla = true
    try {
      legado = await cambiarSiFalla(modo)
      avisos.exito('Guardado en el legado.')
      pidiendoSiFalla = null
    } catch (e) {
      avisos.error(mensaje(e))
    } finally {
      cambiandoSiFalla = false
    }
  }

  function clave(l: EstadoLegado) {
    if (!l.claveConfigurada) return 'Sin clave'
    return l.claveCoincide === false ? 'No coincide con la de aquí' : 'Coincide'
  }
</script>

{#snippet dato(etiqueta: string, valor: string)}
  <div class="flex min-w-0 flex-col"><dt class="text-xs text-tinta-3">{etiqueta}</dt><dd class="text-sm break-words">{valor}</dd></div>
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-2">
    {#if estado}<Segmentado etiqueta="Vista" opciones={pestanas} valor={pestana} onelegir={(p) => (pestana = p)} />{/if}
    <span class="flex-1"></span>
    {#if estado}
      <Pastilla etiqueta={estado.activo ? (estado.configuracion.soloTraer ? 'Encendida, solo trae' : 'Encendida') : 'Apagada'} severidad={estado.activo ? 'success' : 'secondary'} />
      {#if estado.ultimoError}<Pastilla etiqueta="Último ciclo con error" severidad="danger" />{/if}
    {/if}
    {#if actualizado}<span class="text-xs text-tinta-3">Actualizado {fechaCorta(actualizado.toISOString())}</span>{/if}
    <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" onclick={() => cargar(false)} />
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  {#each advertencias as a (a)}<p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">{a}</p>{/each}

  {#if cargando && !estado}
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if estado && pestana === 'estado'}
    <div class="grid items-start gap-4 @5xl:grid-cols-2">
      <section class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-5" aria-labelledby="sinc-ciclo">
        <h2 id="sinc-ciclo" class="font-semibold">Interruptor y ciclo</h2>
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="font-medium">{estado.activo ? 'Encendida: las ventas se comprueban en los dos sistemas' : 'Apagada'}</p>
            {#if estado.cambiadoEn}<p class="text-xs text-tinta-3">Desde {fechaCorta(estado.cambiadoEn)}, por {estado.cambiadoPor ?? 'el sistema'}</p>{/if}
          </div>
          <Interruptor activo={estado.activo} deshabilitado={cambiando || !estado.instalada} oncambio={(v) => (pidiendoInterruptor = v)}><span class="sr-only">Sincronización encendida</span></Interruptor>
        </div>
        <dl class="grid grid-cols-2 gap-x-6 gap-y-3">
          {@render dato('Último ciclo', fechaCorta(estado.ultimoCicloEn))}
          {@render dato('Último barrido de salidas', fechaCorta(estado.barridoEn))}
          {@render dato('Esperan ir al legado', `${pendientesAqui}${estado.pendientesAqui?.agotados ? `, ${estado.pendientesAqui.agotados} agotados` : ''}`)}
          {@render dato('Precompras anuladas aquí', `${estado.precompras.boletos} boletos en ${estado.precompras.ventas} ventas`)}
        </dl>
        {#if estado.ultimoError}<p class="text-sm break-words text-rojo">{estado.ultimoError}</p>
        {:else if estado.ultimoCiclo}<p class="text-xs break-words text-tinta-3">Último ciclo: {describirResumen(estado.ultimoCiclo)}</p>{/if}
        <div class="flex flex-wrap items-center gap-2">
          <Boton variante="principal" tam="sm" icono="sync" ocupado={corriendo === 'ciclo'} disabled={corriendo !== null || !estado.activo} onclick={() => correr('ciclo')}>Correr un ciclo ahora</Boton>
          <Boton tam="sm" ocupado={corriendo === 'barrido'} disabled={corriendo !== null} onclick={() => correr('barrido')}>Barrer salidas ahora</Boton>
          {#if programador}<a href={programador} class="text-sm text-jade underline-offset-2 hover:underline">Frecuencia y pausa en el programador</a>{/if}
        </div>
        {#if sinTraer.length}
          <div class="flex flex-col gap-1">
            <h3 class="text-sm font-semibold">Salidas con boletos del legado sin traer ({sinTraer.length})</h3>
            <ul class="max-h-56 divide-y divide-linea overflow-auto border-y border-linea text-sm">
              {#each sinTraer as s (s.id)}
                <li class="py-1.5">Salida {s.id}, {s.fecha}, {s.boletos} boletos{#if s.motivo}<span class="text-tinta-3">: {s.motivo}</span>{/if}</li>
              {/each}
            </ul>
          </div>
        {/if}
      </section>

      <section class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-5" aria-labelledby="sinc-legado">
        <div class="flex items-center gap-2">
          <h2 id="sinc-legado" class="flex-1 font-semibold">Legado (TerminalOmnibus)</h2>
          <Boton variante="quieto" tam="sm" ocupado={cargandoLegado} onclick={cargarLegado}>Comprobar</Boton>
        </div>
        {#if cargandoLegado && !legado}
          <div class="h-24 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
        {:else if legado}
          {#if !legado.accesible}
            <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">No responde: {legado.error}</p>
          {:else}
            <dl class="grid grid-cols-2 gap-x-6 gap-y-3">
              {@render dato('Conexión', `Responde en ${legado.ms} ms`)}
              {@render dato('Tablas y triggers', legado.instalado ? `Instalados, ${legado.triggers} triggers` : 'Sin instalar')}
              {#if legado.instalado}
                {@render dato('Interruptor allá', legado.activo ? 'Encendido' : 'Apagado')}
                {@render dato('Esperan venir aquí', `${legado.pendientes}${legado.pendientesConError ? `, ${legado.pendientesConError} con error` : ''}`)}
                {@render dato('URL de FDN guardada', legado.urlFdn ?? 'Ninguna')}
                {@render dato('Clave', clave(legado))}
                {#if legado.version !== undefined}
                  {@render dato('Versión del esquema', `${legado.version}${legado.version !== legado.versionCodigo ? ` (este código espera la ${legado.versionCodigo})` : ''}`)}
                  {@render dato('Principal', legado.principal ?? 'Ninguna')}
                {/if}
              {/if}
            </dl>
            {#if legado.instancias?.length}
              <div class="flex flex-col gap-1">
                <h3 class="text-sm font-semibold">Instancias de FDN que leen el legado</h3>
                <ul class="divide-y divide-linea border-y border-linea text-sm">
                  {#each legado.instancias as i (i.nombre)}
                    <li class="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                      <span class="font-medium">{i.nombre}</span>
                      <Pastilla etiqueta={i.principal ? 'principal' : 'solo trae'} severidad={i.principal ? 'info' : 'secondary'} />
                      {#if i.nombre === estado.configuracion.instancia}<Pastilla etiqueta="esta" severidad="contrast" />{/if}
                      {#if !i.activa}<Pastilla etiqueta="de baja" severidad="warn" />{/if}
                      <span class="basis-full text-xs text-tinta-3">Latido {fechaCorta(i.vistoEn)}, {i.pendientes} {i.pendientes === 1 ? 'pendiente' : 'pendientes'}{i.conError ? `, ${i.conError} con error` : ''}{i.motivoBaja ? `. ${i.motivoBaja}` : ''}</span>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
            {#if legado.instalado && esPrincipal(estado, legado)}
              <div class="flex flex-col gap-1.5">
                <span class="text-sm font-medium">Si FDN no responde al apartar un asiento, el legado…</span>
                <Segmentado etiqueta="Si FDN no responde" opciones={SI_FALLA} valor={legado.siFalla ?? 'permitir'} onelegir={(m) => m !== legado?.siFalla && !cambiandoSiFalla && (pidiendoSiFalla = m)} />
              </div>
            {/if}
          {/if}
        {:else}
          <p class="text-sm text-tinta-2">Pulsa Comprobar para conectarte al legado.</p>
        {/if}
      </section>

      <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-5 @5xl:col-span-2" aria-labelledby="sinc-config">
        <div>
          <h2 id="sinc-config" class="font-semibold">Configuración del servidor</h2>
          <p class="text-xs text-tinta-3">Variables de entorno: se cambian en <code>.env.prod.local</code> (producción, con <code>make prod</code>) o en <code>backend/.env.local</code>. Los secretos no se muestran.</p>
        </div>
        <dl class="grid grid-cols-2 gap-x-6 gap-y-3 @3xl:grid-cols-4">
          {@render dato('Modo', estado.configuracion.soloTraer ? 'Solo traer (SINCRONIZACION_SOLO_TRAER)' : 'Completo: trae y lleva')}
          {@render dato('SINCRONIZACION_INSTANCIA', estado.configuracion.instancia || 'Vacía')}
          {@render dato('SINCRONIZACION_URL_FDN', estado.configuracion.urlFdn || 'Vacía')}
          {@render dato('SINCRONIZACION_CLAVE', estado.configuracion.claveConfigurada ? 'Configurada' : 'Vacía')}
          {@render dato('SINCRONIZACION_USUARIO_LEGADO', estado.configuracion.usuarioLegado ?? 'Vacía')}
          {@render dato('Servidor del legado', `${estado.configuracion.servidorLegado || 'sin servidor'} / ${estado.configuracion.baseLegado || 'sin base'}`)}
          {@render dato('GEOGRAFIA_ORIGEN_URL', estado.configuracion.geografiaOrigenConfigurado ? 'Configurada' : 'Vacía')}
          {@render dato('Intentos por cambio', String(estado.maxIntentos))}
        </dl>
      </section>
    </div>
  {:else if estado && pestana === 'pendientes'}
    <Pendientes maxIntentos={estado.maxIntentos} oncambio={() => cargar()} />
  {:else if estado}
    <div class="flex flex-col gap-6">
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">La migración masiva del legado ya se hizo y su código se quitó: <code>app:migrar:todo</code> ya no existe. Lo que cambia allá lo trae la sincronización; lo de abajo trae piezas sueltas o repara.</p>
      <ComandosPanel tema="sincronizacion" oncatalogo={(c) => (host = c.host)} onterminada={() => cargar()} />
      {#if host.length}<ComandosServidor comandos={host} />{/if}
    </div>
  {/if}
</div>

{#if pidiendoInterruptor !== null}
  <Confirmar
    titulo={pidiendoInterruptor ? '¿Encender la sincronización?' : '¿Apagar la sincronización?'}
    accion={pidiendoInterruptor ? 'Encender' : 'Apagar'}
    variante={pidiendoInterruptor ? 'principal' : 'peligro'}
    ocupado={cambiando}
    onaceptar={interruptor}
    oncerrar={() => (pidiendoInterruptor = null)}
  >
    {pidiendoInterruptor ? 'Las ventas de aquí se escribirán también en el sistema anterior y las de allá llegarán aquí.' : 'Las ventas dejarán de comprobarse en el otro sistema: el mismo asiento podría venderse dos veces.'}
  </Confirmar>
{/if}
{#if pidiendoSiFalla}
  <Confirmar titulo="¿Cambiar qué hace el legado si FDN no responde?" accion="Cambiar" ocupado={cambiandoSiFalla} onaceptar={siFalla} oncerrar={() => (pidiendoSiFalla = null)}>
    {pidiendoSiFalla === 'bloquear' ? 'El legado no venderá asientos de salidas compartidas mientras FDN no responda.' : 'El legado venderá aunque FDN no responda, y FDN lo traerá al volver (conviene conciliar luego).'}
  </Confirmar>
{/if}
