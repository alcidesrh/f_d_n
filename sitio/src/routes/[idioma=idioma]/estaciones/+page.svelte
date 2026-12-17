<script lang="ts">
  /** Estaciones agrupadas por departamento, con filtro y enlace al mapa. */
  import { onMount } from 'svelte'
  import * as api from '#lib/dominio/api.ts'
  import type { EstacionDirectorio } from '#lib/dominio/api.ts'
  import { porDepartamento } from '#lib/dominio/modelo.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import CabeceraPagina from '#lib/marco/CabeceraPagina.svelte'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let { data } = $props()
  const lengua = usarIdioma()
  let alDia = $state<EstacionDirectorio[] | null>(null)
  let filtro = $state('')
  const estaciones = $derived(alDia ?? data.directorio)

  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const grupos = $derived.by(() => {
    const q = normalizar(filtro.trim())
    const lista = (estaciones ?? []).filter((e) => !q || normalizar(`${e.nombre} ${e.departamento ?? ''} ${e.direccion ?? ''}`).includes(q))
    return porDepartamento(lista, lengua.t('buscador.otros'), lengua.idioma)
  })

  const mapa = (e: EstacionDirectorio) =>
    e.latitud != null && e.longitud != null
      ? `https://www.google.com/maps/search/?api=1&query=${e.latitud},${e.longitud}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.direccion ?? ''} ${e.nombre}, ${e.departamento ?? ''}, Guatemala`)}`

  onMount(async () => {
    alDia = (await api.directorio().catch(() => null)) ?? data.directorio ?? []
  })
</script>

<Cabeza pagina="estaciones" ruta="estaciones" indexable />
<CabeceraPagina titulo={lengua.t('estaciones.titulo')} entradilla={lengua.t('estaciones.intro')} />

<div class="contenedor mt-8 flex flex-col gap-8">
  <label class="relative block md:max-w-md">
    <span class="sr-only">{lengua.t('estaciones.buscar')}</span>
    <Icono nombre="buscar" tam={18} class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-grava" />
    <input type="search" class="caja pl-10" placeholder={lengua.t('estaciones.buscar')} bind:value={filtro} />
  </label>

  {#if !estaciones}
    <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {#each { length: 6 } as _, i (i)}<div class="h-36 animate-pulse rounded-boleto bg-linea"></div>{/each}
    </div>
  {:else if !grupos.length}
    <p class="text-grava">{lengua.t('estaciones.ninguna')}</p>
  {:else}
    <div class="columns-1 gap-x-10 md:columns-2 lg:columns-3">
      {#each grupos as g (g.departamento)}
        <section class="mb-8 break-inside-avoid">
          <h2 class="mb-1 text-lg font-bold text-flota">{g.departamento}</h2>
          <ul class="divide-y divide-linea border-t-2 border-flota">
            {#each g.estaciones as e (e.id)}
              <li class="flex items-start justify-between gap-3 py-3">
                <div class="min-w-0">
                  <div class="font-medium">{e.nombre}</div>
                  {#if e.direccion}<div class="text-sm text-grava">{e.direccion}</div>{/if}
                </div>
                <a href={mapa(e)} target="_blank" rel="noopener" class="btn-texto shrink-0 text-sm" aria-label="{lengua.t('estaciones.mapa')}: {e.nombre}">
                  <Icono nombre="lugar" tam={18} />{lengua.t('estaciones.mapa')}
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {/if}
</div>
