<script lang="ts">
  /** Servicios: las clases de bus, la renta y las encomiendas (anclas `#id`). */
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { CONTACTO, contenido, type Servicio } from '#lib/i18n/contenido/index.ts'
  import CabeceraPagina from '#lib/marco/CabeceraPagina.svelte'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import type { NombreIcono } from '#lib/ui/iconos.ts'

  const lengua = usarIdioma()
  const c = $derived(contenido(lengua.idioma).servicios)
  const ICONOS: Record<Servicio['id'], NombreIcono> = {
    'oro-gran-lujo': 'corona',
    oro: 'estrella',
    platino: 'asiento',
    economico: 'bus',
    renta: 'grupo',
    encomiendas: 'paquete',
  }
</script>

<Cabeza pagina="servicios" ruta="servicios" indexable />
<CabeceraPagina titulo={c.titulo} entradilla={c.entradilla} />

<div class="contenedor mt-8 grid gap-x-10 gap-y-12 md:grid-cols-2">
  {#each c.lista as s (s.id)}
    <section id={s.id} class="flex flex-col gap-3">
      <div class="flex items-center gap-3">
        <span class="grid size-11 shrink-0 place-items-center rounded-full {s.id.startsWith('oro') ? 'bg-naranja/15 text-naranja-2' : 'bg-flota-suave text-flota'}">
          <Icono nombre={ICONOS[s.id]} tam={22} />
        </span>
        <h2 class="text-xl font-bold text-flota">{s.nombre}</h2>
      </div>
      <p class="max-w-prose leading-relaxed text-tinta/85">{s.texto}</p>
      <ul class="flex flex-wrap gap-1.5">
        {#each s.destacados as d (d)}
          <li class="rounded-full border border-linea-2 bg-papel px-3 py-1 text-sm">{d}</li>
        {/each}
      </ul>
      {#if s.id === 'renta'}
        <a href={CONTACTO.rentaEnlace} class="btn btn-linea mt-1 self-start"><Icono nombre="telefono" tam={18} /><span class="cifras">{CONTACTO.renta}</span></a>
      {:else if s.id !== 'encomiendas'}
        <a href={lengua.ruta()} class="btn btn-linea mt-1 self-start">{lengua.t('nav.comprar')}<Icono nombre="flecha-der" tam={18} /></a>
      {/if}
    </section>
  {/each}
</div>
