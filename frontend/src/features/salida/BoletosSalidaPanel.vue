<!--
  Boletos de la salida en "Ver": tres cifras que funcionan como pestañas
  (vigentes, reasignados, anulados) y, debajo, la lista de la elegida.
  Vigentes lleva una barra con el reparto por canal (los colores del croquis)
  y se agrupa por estación (facturados, cortesía, voucher), página web y agencia.
-->
<template>
  <section class="flex flex-col gap-3">
    <span class="text-sm font-medium">Boletos</span>

    <div role="tablist" class="grid grid-cols-3 gap-2">
      <button
        v-for="p in PESTANAS"
        :key="p.clave"
        type="button"
        role="tab"
        :aria-selected="pestana === p.clave"
        class="flex cursor-pointer flex-col items-start gap-0.5 rounded-md border bg-transparent px-3 py-2 text-left transition-colors"
        :class="pestana === p.clave ? 'border-primary bg-highlight' : 'border-surface hover:bg-emphasis'"
        @click="pestana = p.clave"
      >
        <span class="flex items-center gap-1 text-xs text-muted-color"><icon :name="p.icono" size="0.9rem" />{{ p.etiqueta }}</span>
        <span class="text-xl font-semibold tabular-nums">{{ totales[p.clave] }}</span>
        <span v-if="p.clave === 'reasignados'" class="text-xs tabular-nums text-muted-color">{{ boletos.reasignados.recibidos.length }} llegaron · {{ boletos.reasignados.enviados.length }} se fueron</span>
      </button>
    </div>

    <div v-if="pestana === 'vigentes' && totales.vigentes" class="flex flex-col gap-1.5">
      <div class="flex h-2.5 overflow-hidden rounded-full" role="img" :aria-label="reparto.map((r) => `${r.etiqueta}: ${r.n}`).join(', ')">
        <span v-for="r in reparto" :key="r.etiqueta" :style="{ flexGrow: r.n, background: r.color }" :title="`${r.etiqueta}: ${r.n}`" />
      </div>
      <div class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span v-for="r in reparto" :key="r.etiqueta" class="flex items-center gap-1"><i class="inline-block size-2.5 rounded-sm" :style="{ background: r.color }" />{{ r.etiqueta }} <b class="tabular-nums">{{ r.n }}</b></span>
      </div>
    </div>

    <div v-if="!grupos.length" class="py-2 text-center text-sm text-muted-color">{{ VACIO[pestana] }}</div>
    <div v-else class="flex flex-col gap-1.5">
      <details v-for="g in grupos" :key="g.clave" class="group rounded-md border border-surface" :open="grupos.length === 1">
        <summary class="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm">
          <icon name="chevron-right" size="0.9rem" class="transition-transform group-open:rotate-90" />
          <icon v-if="g.icono" :name="g.icono" size="0.9rem" class="text-muted-color" />
          <span class="flex-1 font-medium">{{ g.titulo }}</span>
          <span class="tabular-nums text-muted-color">{{ g.total }}</span>
        </summary>
        <div class="flex flex-col gap-2 border-t border-surface px-3 py-2">
          <template v-if="g.hijos">
            <div v-for="h in g.hijos" :key="h.clave" class="flex flex-col">
              <div class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-color">
                <i class="inline-block size-2.5 rounded-sm" :style="{ background: h.color }" />{{ h.titulo }}<span class="font-normal tabular-nums">{{ h.filas.length }}</span>
              </div>
              <ul class="m-0 list-none p-0">
                <li v-for="b in h.filas" :key="b.id" class="fila"><FilaBoleto :boleto="b" :color="h.color" /></li>
              </ul>
            </div>
          </template>
          <ul v-else class="m-0 list-none p-0">
            <li v-for="b in g.filas" :key="b.id" class="fila"><FilaBoleto :boleto="b" :color="g.color ?? COLOR.neutro" /></li>
          </ul>
        </div>
      </details>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref } from 'vue'
import type { BoletoSalida, BoletosSalida } from '@/core/salida/types'

const props = defineProps<{ boletos: BoletosSalida }>()

type Pestana = 'vigentes' | 'reasignados' | 'anulados'
const PESTANAS: { clave: Pestana; etiqueta: string; icono: string }[] = [
  { clave: 'vigentes', etiqueta: 'Vigentes', icono: 'event-seat' },
  { clave: 'reasignados', etiqueta: 'Reasignados', icono: 'swap-horiz' },
  { clave: 'anulados', etiqueta: 'Anulados', icono: 'block' },
]
const VACIO: Record<Pestana, string> = {
  vigentes: 'La salida no tiene asientos ocupados.',
  reasignados: 'Ningún boleto llegó de otra salida ni se fue a otra.',
  anulados: 'No hay boletos anulados.',
}
/** Los del croquis (`busMap.css`): cada canal con el color de su asiento. */
const COLOR = {
  facturados: 'var(--bm-occupied-stroke)',
  cortesia: 'var(--bm-courtesy-stroke)',
  voucher: 'var(--bm-voucher-stroke)',
  web: 'var(--bm-sold-web-stroke)',
  agencia: 'var(--bm-sold-agency-stroke)',
  neutro: 'var(--p-surface-400)',
} as const

const pestana = ref<Pestana>('vigentes')

interface Subgrupo { clave: string; titulo: string; color: string; filas: BoletoSalida[] }
interface Grupo { clave: string; titulo: string; icono?: string; color?: string; total: number; filas?: BoletoSalida[]; hijos?: Subgrupo[] }

const v = computed(() => props.boletos.vigentes)
const suma = (xs: number[]) => xs.reduce((a, n) => a + n, 0)
const enEstaciones = (k: 'facturados' | 'cortesia' | 'voucher') => suma(v.value.estaciones.map((e) => e[k].length))

const totales = computed<Record<Pestana, number>>(() => ({
  vigentes: enEstaciones('facturados') + enEstaciones('cortesia') + enEstaciones('voucher') + v.value.web.length + v.value.agencias.length,
  reasignados: props.boletos.reasignados.recibidos.length + props.boletos.reasignados.enviados.length,
  anulados: props.boletos.anulados.length,
}))

const reparto = computed(() =>
  [
    { etiqueta: 'Estación', n: enEstaciones('facturados'), color: COLOR.facturados },
    { etiqueta: 'Cortesía', n: enEstaciones('cortesia'), color: COLOR.cortesia },
    { etiqueta: 'Voucher', n: enEstaciones('voucher'), color: COLOR.voucher },
    { etiqueta: 'Página web', n: v.value.web.length, color: COLOR.web },
    { etiqueta: 'Agencia', n: v.value.agencias.length, color: COLOR.agencia },
  ].filter((r) => r.n > 0),
)

const grupos = computed<Grupo[]>(() => {
  if (pestana.value === 'anulados') {
    const filas = props.boletos.anulados
    return filas.length ? [{ clave: 'anulados', titulo: 'Anulados', icono: 'block', color: COLOR.neutro, total: filas.length, filas }] : []
  }
  if (pestana.value === 'reasignados') {
    const { recibidos, enviados } = props.boletos.reasignados
    return [
      { clave: 'recibidos', titulo: 'Llegaron de otra salida', icono: 'call-received', color: COLOR.neutro, total: recibidos.length, filas: recibidos },
      { clave: 'enviados', titulo: 'Se fueron a otra salida', icono: 'call-made', color: COLOR.neutro, total: enviados.length, filas: enviados },
    ].filter((g) => g.total > 0)
  }
  const estaciones: Grupo[] = v.value.estaciones.map((e) => {
    const hijos = [
      { clave: 'facturados', titulo: 'Facturados', color: COLOR.facturados, filas: e.facturados },
      { clave: 'cortesia', titulo: 'Cortesía', color: COLOR.cortesia, filas: e.cortesia },
      { clave: 'voucher', titulo: 'Voucher', color: COLOR.voucher, filas: e.voucher },
    ].filter((s) => s.filas.length)
    return { clave: `estacion:${e.estacion}`, titulo: e.estacion, icono: 'location-on-outline', total: suma(hijos.map((s) => s.filas.length)), hijos }
  })
  return [
    ...estaciones,
    { clave: 'web', titulo: 'Página web', icono: 'language', color: COLOR.web, total: v.value.web.length, filas: v.value.web },
    { clave: 'agencias', titulo: 'Agencias', icono: 'storefront', color: COLOR.agencia, total: v.value.agencias.length, filas: v.value.agencias },
  ].filter((g) => g.total > 0)
})

const fecha = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** Una fila: asiento, cliente y, debajo, boleto · quien vendió · agencia · la otra salida. */
const FilaBoleto = defineComponent({
  props: { boleto: { type: Object as () => BoletoSalida, required: true }, color: { type: String, required: true } },
  setup(p) {
    return () => {
      const b = p.boleto
      const detalle = [`#${b.id}`, b.usuario, b.agencia, b.salida && `Salida #${b.salida.id} · ${fecha(b.salida.fecha)}`].filter(Boolean).join(' · ')
      return [
        h('span', { class: 'asiento tabular-nums', style: { borderColor: p.color }, title: 'Asiento' }, b.asiento),
        h('div', { class: 'min-w-0' }, [h('div', { class: 'truncate' }, b.cliente ?? 'Sin nombre'), h('div', { class: 'truncate text-xs text-muted-color' }, detalle)]),
        b.creado ? h('time', { class: 'text-xs tabular-nums text-muted-color whitespace-nowrap', datetime: b.creado, title: 'Creado' }, fecha(b.creado)) : h('span'),
      ]
    }
  },
})
</script>

<style scoped>
.fila {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  padding-block: 0.375rem;
  font-size: 0.875rem;
}
.fila + .fila {
  border-top: 1px solid var(--p-content-border-color);
}
.fila :deep(.asiento) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 1.75rem;
  border: 2px solid;
  border-radius: 0.375rem;
  font-weight: 600;
  font-size: 0.8125rem;
}
summary::-webkit-details-marker {
  display: none;
}
</style>
