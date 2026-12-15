<script lang="ts">
  /**
   * Sistema: la aplicación como tal. Resumen (entorno, base de datos,
   * migraciones y colas), los comandos de consola del tema y los del servidor,
   * que solo se copian. Ver pide `config.editar`; correr, `sistema.comandos`.
   */
  import { onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import ComandosPanel from '#lib/consola/ComandosPanel.svelte'
  import ComandosServidor from '#lib/consola/ComandosServidor.svelte'
  import { fetchCatalogo } from '#lib/consola/api.ts'
  import type { ComandoServidor } from '#lib/dominio/consola/comandos.ts'
  import { bytes, fechaCorta, fechaDeVersion, type EstadoSistema } from '#lib/dominio/sistema/formato.ts'
  import { enlace } from '#lib/pantallas.ts'
  import { fetchSistema } from '#lib/sistema/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  type Pestana = 'resumen' | 'comandos' | 'servidor'
  const PESTANAS: Array<{ id: Pestana; nombre: string }> = [
    { id: 'resumen', nombre: 'Resumen' },
    { id: 'comandos', nombre: 'Comandos' },
    { id: 'servidor', nombre: 'Docker y despliegue' },
  ]

  let estado = $state.raw<EstadoSistema | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let pestana = $state<Pestana>('resumen')
  let host = $state.raw<ComandoServidor[]>([])

  const totalConexiones = $derived(estado?.base.conexiones.reduce((s, c) => s + c.cantidad, 0) ?? 0)
  const numero = (n: number) => new Intl.NumberFormat('es-GT').format(n)
  const programador = enlace('administracion-programador')

  async function cargar(silent = true) {
    cargando = true
    try {
      estado = await fetchSistema(silent)
      error = ''
    } catch (e) {
      error = e instanceof HttpError && e.status === 403 ? 'La pantalla Sistema pide el permiso config.editar.' : textoDeError(e)
    } finally {
      cargando = false
    }
  }
  onMount(() => void cargar(false))

  async function elegir(p: Pestana) {
    pestana = p
    if (p === 'servidor' && !host.length) {
      try {
        host = (await fetchCatalogo('sistema', true)).host
      } catch (e) {
        error = textoDeError(e)
      }
    }
  }
</script>

{#snippet dato(etiqueta: string, valor: string)}
  <div class="flex flex-col"><dt class="text-xs text-tinta-3">{etiqueta}</dt><dd class="text-sm">{valor}</dd></div>
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-2">
    <Segmentado etiqueta="Vista" opciones={PESTANAS} valor={pestana} onelegir={elegir} />
    <span class="flex-1"></span>
    {#if estado}
      <Pastilla etiqueta="Entorno {estado.aplicacion.entorno}" severidad={estado.aplicacion.entorno === 'prod' ? 'info' : 'warn'} />
      {#if estado.migraciones.pendientes.length}
        <Pastilla etiqueta="{estado.migraciones.pendientes.length} {estado.migraciones.pendientes.length === 1 ? 'migración pendiente' : 'migraciones pendientes'}" severidad="danger" />
      {:else}
        <Pastilla etiqueta="Base al día" severidad="success" />
      {/if}
    {/if}
    <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" onclick={() => cargar(false)} />
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if pestana === 'resumen'}
    {#if !estado && cargando}
      <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if estado}
      <div class="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-2">
        <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-5 {estado.migraciones.pendientes.length ? 'border-l-4 border-l-rojo' : ''}" aria-labelledby="sis-migraciones">
          <h2 id="sis-migraciones" class="font-semibold">Migraciones</h2>
          <p class="text-sm">
            <span class="font-semibold tabular-nums">{estado.migraciones.aplicadas}</span> aplicadas de <span class="tabular-nums">{estado.migraciones.enCodigo}</span> en el código.
            {#if estado.migraciones.sinTabla}La base no tiene <code>doctrine_migration_versions</code>: se hizo con SchemaTool.{/if}
          </p>
          {#if estado.migraciones.pendientes.length}
            <h3 class="text-sm font-semibold text-rojo">Pendientes</h3>
            <ul class="flex flex-col gap-1.5 text-sm">
              {#each estado.migraciones.pendientes as m (m.version)}
                <li><code>{m.version}</code> <span class="text-tinta-3">{fechaDeVersion(m.version)}</span>{#if m.descripcion}<span class="block text-xs text-tinta-2">{m.descripcion}</span>{/if}</li>
              {/each}
            </ul>
            <p class="text-xs text-tinta-3">Se aplican en Comandos, con «Aplicar migraciones pendientes», o con <code>make deploy</code> en el servidor.</p>
          {/if}
          {#if estado.migraciones.desconocidas.length}
            <p class="text-xs text-ambar">Aplicadas que no están en el código: {estado.migraciones.desconocidas.join(', ')}. ¿La base vino de otra rama?</p>
          {/if}
          <h3 class="text-sm font-medium text-tinta-2">Últimas aplicadas</h3>
          <ul class="flex flex-col gap-1.5 text-sm">
            {#each estado.migraciones.ultimas as m (m.version)}
              <li><code>{m.version}</code> <span class="text-tinta-3">{fechaCorta(m.aplicada)}</span>{#if m.descripcion}<span class="block text-xs text-tinta-2">{m.descripcion}</span>{/if}</li>
            {/each}
          </ul>
        </section>

        <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-5" aria-labelledby="sis-base">
          <h2 id="sis-base" class="font-semibold">Base de datos</h2>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2">
            {@render dato('PostgreSQL', estado.base.version)}
            {@render dato('Base', estado.base.nombre)}
            {@render dato('Tamaño', bytes(estado.base.tamano))}
            {@render dato('Conexiones', `${totalConexiones} de ${estado.base.maxConexiones}`)}
          </dl>
          <p class="text-xs text-tinta-3">{estado.base.conexiones.map((c) => `${c.estado} ${c.cantidad}`).join(', ')}</p>
          <h3 class="text-sm font-medium text-tinta-2">Tablas más grandes</h3>
          <table class="w-full text-sm">
            <thead class="text-left text-xs text-tinta-3"><tr><th class="py-1 font-normal">Tabla</th><th class="py-1 text-right font-normal">Filas (aprox.)</th><th class="py-1 text-right font-normal">Tamaño</th></tr></thead>
            <tbody class="divide-y divide-linea">
              {#each estado.base.tablas as t (t.tabla)}
                <tr><td class="py-1.5 font-mono text-xs">{t.tabla}</td><td class="py-1.5 text-right tabular-nums">{numero(t.filas)}</td><td class="py-1.5 text-right tabular-nums">{bytes(t.tamano)}</td></tr>
              {/each}
            </tbody>
          </table>
        </section>

        <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-5" aria-labelledby="sis-app">
          <h2 id="sis-app" class="font-semibold">Aplicación</h2>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-2">
            {@render dato('Entorno', `${estado.aplicacion.entorno}${estado.aplicacion.debug ? ' (debug)' : ''}`)}
            {@render dato('PHP', `${estado.aplicacion.php} (${estado.aplicacion.servidor})`)}
            {@render dato('Symfony', estado.aplicacion.symfony)}
            {@render dato('Zona horaria', estado.aplicacion.zonaHoraria)}
            {@render dato('Hora del servidor', fechaCorta(estado.aplicacion.horaServidor))}
            {@render dato('Memoria por proceso', estado.aplicacion.memoriaLimite)}
          </dl>
          <ul class="flex flex-wrap gap-1" aria-label="Extensiones de PHP">
            {#each estado.aplicacion.extensiones as e (e.nombre)}
              <li class="rounded px-1.5 py-0.5 font-mono text-xs {e.cargada ? 'bg-jade-suave text-jade' : 'bg-realce text-tinta-3 line-through'}">{e.nombre}<span class="sr-only">{e.cargada ? ', cargada' : ', no cargada'}</span></li>
            {/each}
          </ul>
        </section>

        <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-5" aria-labelledby="sis-colas">
          <div class="flex items-center gap-2">
            <h2 id="sis-colas" class="font-semibold">Colas</h2>
            {#if programador}<a class="ml-auto text-sm text-jade underline-offset-2 hover:underline" href={programador}>Programador de tareas</a>{/if}
          </div>
          <dl class="flex flex-col divide-y divide-linea">
            {#each estado.colas as c (c.cola)}
              <div class="flex items-baseline justify-between gap-3 py-1.5">
                <dt class="font-mono text-xs">{c.cola}</dt>
                <dd class="text-sm tabular-nums {c.esperando ? '' : 'text-tinta-3'}">{c.esperando} esperando{c.enProceso ? `, ${c.enProceso} en proceso` : ''}</dd>
              </div>
            {/each}
          </dl>
        </section>
      </div>
    {/if}
  {:else if pestana === 'comandos'}
    <ComandosPanel tema="sistema" oncatalogo={(c) => (host = c.host)} onterminada={() => cargar(true)} />
  {:else}
    <div class="flex flex-col gap-5">
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">
        Docker, el despliegue y las pruebas se manejan en la VPS: el código va montado desde el checkout, así que un cambio de PHP es <code>make reiniciar</code>, del frontend <code>make front</code>, y <code>make deploy</code> hace solo lo que cambió (migraciones incluidas).
      </p>
      {#if host.length}<ComandosServidor comandos={host} />{:else}<div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>{/if}
    </div>
  {/if}
</div>
