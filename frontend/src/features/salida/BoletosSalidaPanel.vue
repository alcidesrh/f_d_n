<!--
  Los boletos vigentes de la salida en "Ver": una lista por estación (facturados,
  cortesía, voucher), página web y agencia. Cada grupo se despliega como un
  acordeón; el de un solo grupo arranca abierto. Los reasignados y anulados no
  salen aquí.
-->
<template>
  <Accordion multiple :value="abiertos" @update:value="alCambiar">
    <AccordionPanel v-for="g in grupos" :key="g.clave" :value="g.clave">
      <AccordionHeader>
        <span class="flex flex-1 items-center gap-1.5 text-sm">
          <icon v-if="g.icono" :name="g.icono" size="0.9rem" class="text-muted-color" />
          <span class="flex-1 font-medium">{{ g.titulo }}</span>
          <span class="tabular-nums text-muted-color">{{ g.total }}</span>
        </span>
      </AccordionHeader>
      <AccordionContent>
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
      </AccordionContent>
    </AccordionPanel>
  </Accordion>
  <p v-if="!grupos.length" class="m-0 py-2 text-center text-sm text-muted-color">La salida no tiene asientos ocupados.</p>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref } from 'vue'
import type { BoletoSalida, BoletosSalida } from '@/core/salida/types'

const props = defineProps<{ boletos: BoletosSalida }>()

/** Los del croquis (`busMap.css`): cada canal con el color de su asiento. */
const COLOR = {
  facturados: 'var(--bm-occupied-stroke)',
  cortesia: 'var(--bm-courtesy-stroke)',
  voucher: 'var(--bm-voucher-stroke)',
  web: 'var(--bm-sold-web-stroke)',
  agencia: 'var(--bm-sold-agency-stroke)',
  neutro: 'var(--p-surface-400)',
} as const

interface Subgrupo { clave: string; titulo: string; color: string; filas: BoletoSalida[] }
interface Grupo { clave: string; titulo: string; icono?: string; color?: string; total: number; filas?: BoletoSalida[]; hijos?: Subgrupo[] }

const v = computed(() => props.boletos.vigentes)
const suma = (xs: number[]) => xs.reduce((a, n) => a + n, 0)

const grupos = computed<Grupo[]>(() => {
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

/** Con un solo grupo, abierto; con varios, todos cerrados hasta que se pulsen. */
const abiertos = ref<string[]>(grupos.value.length === 1 ? [grupos.value[0]!.clave] : [])
/** El acordeón avisa con las claves abiertas: una (o ninguna) o una lista, según cómo venga. */
function alCambiar(valor: string | string[] | null | undefined) {
  abiertos.value = Array.isArray(valor) ? valor : valor ? [valor] : []
}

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
</style>
