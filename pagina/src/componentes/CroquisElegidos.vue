<!--
  Croquis en miniatura con los asientos del cliente señalados como en el manual de un
  aparato: el asiento elegido va azul y sin número, y una línea sale de él hasta un
  círculo con su número, fuera del bus, del costado más cercano. Las etiquetas de un
  costado se reparten para no encimarse (`repartirEtiquetas`). Sirve para cualquier
  croquis (una o dos plantas, cualquier cantidad de asientos): las posiciones se miden
  en pantalla y se vuelven a medir si cambia el tamaño. De un bus de dos plantas se
  dibujan solo las que tienen asientos del cliente, con su nombre.
-->
<template>
  <div ref="caja" class="croquis-elegidos relative w-fit px-9 py-1">
    <BusMap
      :elementos="elementos"
      :plantas="conElegidos"
      :estado="estado"
      :etiquetas="dosPlantas"
      tamano="xs"
      class="justify-center"
    >
      <template #planta-cabecera="{ planta }">
        <span class="text-xs font-semibold text-muted-color">{{
          t(planta === 1 ? "croquis.plantaBaja" : "croquis.plantaAlta")
        }}</span>
      </template>
      <template #celda="{ elemento }">
        <span
          v-if="elemento?.tipo === 'asiento'"
          class="block size-full"
          :data-elegido="esElegido(elemento.id) ? elemento.numero : undefined"
        >
          <SeatGlyph :clase="elemento.clase" :estado="estado(elemento)" :con-numero="false" />
        </span>
        <SignalGlyph v-else-if="elemento" :tipo="elemento.tipo" />
      </template>
    </BusMap>

    <svg v-if="guias.length" class="guias" aria-hidden="true">
      <g v-for="g in guias" :key="g.numero">
        <polyline :points="g.puntos" class="guia__halo" />
        <polyline :points="g.puntos" class="guia__linea" />
        <circle :cx="g.asiento.x" :cy="g.asiento.y" r="1.75" class="guia__punto" />
        <circle :cx="g.etiqueta.x" :cy="g.etiqueta.y" :r="RADIO" class="guia__circulo" />
        <text :x="g.etiqueta.x" :y="g.etiqueta.y" class="guia__numero">{{ g.numero }}</text>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AsientoCroquis, ElementoCroquis, EstadoAsiento } from '@/core/croquis/types'
import { repartirEtiquetas } from '@/modelo'
import BusMap from '@/shared/bus-map/BusMap.vue'
import SeatGlyph from '@/shared/bus-map/SeatGlyph.vue'
import SignalGlyph from '@/shared/bus-map/SignalGlyph.vue'

/** `elegidos`: ids de los asientos del cliente. */
const props = defineProps<{ elementos: readonly ElementoCroquis[]; elegidos: readonly number[] }>()

/** Radio del círculo con el número, separación mínima entre etiquetas y del bus a la etiqueta (px). */
const RADIO = 10
const PASO = 2 * RADIO + 3
const MARGEN = 9

const { t } = useI18n()

const esElegido = (id: number | null | undefined) => id != null && props.elegidos.includes(id)
/** Lo elegido se marca; el resto del bus va gris. */
const estado = (a: AsientoCroquis): EstadoAsiento => (esElegido(a.id) ? 'seleccionado' : 'bloqueado')

/** En un bus de dos plantas, solo las que tienen asientos del cliente, con su nombre. */
const dosPlantas = computed(() => new Set(props.elementos.map((e) => e.planta)).size > 1)
const conElegidos = computed(() => {
  const plantas = [...new Set(props.elementos.filter((e) => e.tipo === 'asiento' && esElegido(e.id)).map((e) => e.planta))]
  return plantas.length ? plantas.sort((a, b) => a - b) : undefined
})

interface Punto {
  x: number
  y: number
}
interface Guia {
  numero: number
  asiento: Punto
  etiqueta: Punto
  /** Del asiento al borde del bus a la altura de la etiqueta y de ahí, recta, a la etiqueta. */
  puntos: string
}

const caja = ref<HTMLElement | null>(null)
const guias = ref<Guia[]>([])

function medir() {
  const raiz = caja.value
  const base = raiz?.getBoundingClientRect()
  if (!raiz || !base?.width) return
  // Coordenadas de la caja aunque esté escalada (la entrada del pago la anima con `scale`).
  const k = raiz.offsetWidth / base.width
  const local = (x: number, y: number): Punto => ({ x: (x - base.left) * k, y: (y - base.top) * k })

  // Por bus (planta) y costado: cada costado reparte sus etiquetas.
  const costados = new Map<string, { borde: number; lado: -1 | 1; arriba: number; abajo: number; asientos: Array<{ numero: number; centro: Punto }> }>()
  for (const nodo of raiz.querySelectorAll<HTMLElement>('[data-elegido]')) {
    const bus = nodo.closest('.bm-bus')?.getBoundingClientRect()
    if (!bus) continue
    const r = nodo.getBoundingClientRect()
    const centro = local(r.left + r.width / 2, r.top + r.height / 2)
    const desde = local(bus.left, bus.top)
    const hasta = local(bus.right, bus.bottom)
    const lado = centro.x < (desde.x + hasta.x) / 2 ? -1 : 1
    const clave = `${Math.round(desde.x)},${Math.round(desde.y)},${lado}`
    let costado = costados.get(clave)
    if (!costado) {
      costado = { borde: lado < 0 ? desde.x : hasta.x, lado, arriba: desde.y + RADIO, abajo: hasta.y - RADIO, asientos: [] }
      costados.set(clave, costado)
    }
    costado.asientos.push({ numero: Number(nodo.dataset.elegido), centro })
  }

  const lista: Guia[] = []
  for (const { borde, lado, arriba, abajo, asientos } of costados.values()) {
    const alturas = repartirEtiquetas(
      asientos.map((a) => a.centro.y),
      PASO,
      arriba,
      abajo,
      asientos.map((a) => Math.abs(a.centro.x - borde)),
    )
    const x = borde + lado * (MARGEN + RADIO)
    asientos.forEach((a, i) => {
      const y = alturas[i]!
      lista.push({
        numero: a.numero,
        asiento: a.centro,
        etiqueta: { x, y },
        puntos: `${a.centro.x},${a.centro.y} ${borde + lado * 2},${y} ${x - lado * RADIO},${y}`,
      })
    })
  }
  guias.value = lista
}

let observador: ResizeObserver | null = null
onMounted(() => {
  void nextTick(medir)
  observador = new ResizeObserver(() => medir())
  if (caja.value) observador.observe(caja.value)
})
onBeforeUnmount(() => observador?.disconnect())
// Por contenido: el padre pasa una lista nueva en cada render (su reloj late cada segundo).
watch([() => props.elementos, () => props.elegidos.join()], () => void nextTick(medir))
</script>

<style scoped>
/*
 * Algo más grande que `xs`, para que el azul del asiento elegido se distinga. Con dos plantas
 * lado a lado (siempre, aunque el resumen sea angosto), entre ellas caben las etiquetas de ambas.
 */
.croquis-elegidos :deep(.bm) {
  flex-wrap: nowrap;
  --bm-cell: 1rem;
  --bm-gap: 0.14rem;
  column-gap: 4.75rem;
  row-gap: 0.75rem;
}
/* Azul y sin más marcas: el número va en la etiqueta. */
.croquis-elegidos :deep(.seat__check) {
  display: none;
}
.guias {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.guia__halo,
.guia__linea {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* Un borde claro debajo de la línea: se lee también sobre los asientos. */
.guia__halo {
  stroke: var(--p-content-background);
  stroke-width: 3.25;
}
.guia__linea {
  stroke: var(--color-marca-900);
  stroke-width: 1.25;
}
.guia__punto {
  fill: var(--p-content-background);
  stroke: var(--color-marca-900);
  stroke-width: 1;
}
.guia__circulo {
  fill: var(--color-marca-700);
  stroke: var(--p-content-background);
  stroke-width: 1.5;
}
.guia__numero {
  fill: #fff;
  font-size: 10px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
  font-variant-numeric: tabular-nums;
}
</style>
