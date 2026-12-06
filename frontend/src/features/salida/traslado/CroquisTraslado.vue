<!--
  Un lado del traslado (ADR-079): el croquis del bus con dónde está cada
  boleto según el plan de la pantalla. Un asiento con boletos se toca para
  seleccionarlo y se arrastra a otro asiento (de este croquis o del otro).
  Marcas: el número que tenía el boleto si llegó de otro lugar, `×2` si el
  asiento lleva varios boletos en tramos distintos y `!` si «Mover» no pudo
  pasarlo (conflicto).
-->
<template>
  <section class="flex min-w-0 flex-col gap-2" :data-lado="lado">
    <header class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <div class="min-w-0">
        <div class="text-xs font-medium uppercase tracking-wide text-muted-color">{{ titulo }}</div>
        <div class="font-semibold">
          Bus {{ datos.bus.codigo
          }}<span v-if="datos.salida" class="font-normal text-muted-color">
            · salida #{{ datos.salida.id }}</span
          >
        </div>
        <div v-if="datos.salida" class="text-xs text-muted-color first-letter:uppercase">
          {{ fecha(datos.salida.fecha) }} · {{ datos.salida.ruta }}
        </div>
      </div>
      <span class="text-sm tabular-nums text-muted-color"
        >{{ ocupados }} / {{ asientos.length }} asientos</span
      >
    </header>
    <div class="overflow-x-auto rounded-lg p-1" :class="{ 'tr-zona--sobre': sobre?.lado === lado }">
      <BusMap
        :elementos="datos.croquis"
        :estado="estado"
        interactivo
        inspeccionable
        tamano="md"
        class="justify-center"
        @asiento="(a) => tocar(a)"
        @ocupado="(a) => tocar(a)"
      >
        <template #celda="{ elemento }">
          <span
            v-if="elemento && elemento.tipo === 'asiento'"
            class="tr-asiento"
            :class="clases(elemento)"
            :title="descripcion(elemento)"
            @pointerdown="(e) => iniciar(e, elemento)"
          >
            <SeatGlyph
              :clase="elemento.clase"
              :numero="elemento.numero"
              :estado="estado(elemento)"
            />
            <span v-if="antes(elemento)" class="tr-marca tr-marca--antes" aria-hidden="true">{{
              antes(elemento)
            }}</span>
            <span
              v-if="enAsiento(elemento).length > 1"
              class="tr-marca tr-marca--varios"
              aria-hidden="true"
              >×{{ enAsiento(elemento).length }}</span
            >
            <span
              v-if="enConflicto(elemento)"
              class="tr-marca tr-marca--conflicto"
              aria-hidden="true"
              >!</span
            >
          </span>
          <SignalGlyph
            v-else-if="elemento"
            :tipo="elemento.tipo"
            :espejo="elemento.columna <= columnas / 2"
          />
        </template>
      </BusMap>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BusMap from '@/shared/bus-map/BusMap.vue'
import SeatGlyph from '@/shared/bus-map/SeatGlyph.vue'
import SignalGlyph from '@/shared/bus-map/SignalGlyph.vue'
import type { AsientoCroquis, ElementoCroquis, EstadoAsiento } from '@/core/croquis/types'
import {
  asientosDe,
  boletosEn,
  inicial,
  reservadoEn,
  type Lugar,
  type Plan,
} from '@/core/traslado/plan'
import type { BoletoTraslado, Lado, VistaTraslado } from '@/core/traslado/types'

const props = defineProps<{
  vista: VistaTraslado
  plan: Plan
  lado: Lado
  titulo: string
  /** Asientos seleccionados: `lado:asiento`. */
  seleccion: ReadonlySet<string>
  /** Boletos que «Mover» no pudo pasar. */
  conflictos: ReadonlySet<number>
  /** Asiento que se arrastra y el que está bajo el puntero. */
  arrastrando: Lugar | null
  sobre: Lugar | null
  editable: boolean
}>()

const emit = defineEmits<{
  tocar: [lugar: Lugar]
  arrastrar: [evento: PointerEvent, lugar: Lugar]
}>()

const datos = computed(() => props.vista[props.lado])
const asientos = computed(() => asientosDe(props.vista, props.lado))
const columnas = computed(() =>
  Math.max(1, ...datos.value.croquis.map((e: ElementoCroquis) => e.columna)),
)
const lugar = (a: AsientoCroquis): Lugar => ({ lado: props.lado, asiento: a.id! })
const clave = (a: AsientoCroquis) => `${props.lado}:${a.id}`

/** Boletos por asiento de este lado, según el plan. */
const porAsiento = computed(() => {
  const m = new Map<number, BoletoTraslado[]>()
  for (const a of asientos.value) {
    const b = boletosEn(props.vista, props.plan, lugar(a))
    if (b.length) m.set(a.id!, b)
  }
  return m
})
const enAsiento = (a: AsientoCroquis) => porAsiento.value.get(a.id!) ?? []
const ocupados = computed(() => porAsiento.value.size)
const origenes = computed(() => inicial(props.vista))

/** El número que tenía el boleto si llegó a este asiento desde otro lugar. */
function antes(a: AsientoCroquis): string | null {
  const llegados = enAsiento(a).filter((b) => {
    const o = origenes.value.get(b.id)!
    return o.lado !== props.lado || o.asiento !== a.id
  })
  return llegados.length ? [...new Set(llegados.map((b) => b.numero))].join(',') : null
}

const enConflicto = (a: AsientoCroquis) => enAsiento(a).some((b) => props.conflictos.has(b.id))

function estado(a: AsientoCroquis): EstadoAsiento {
  if (props.seleccion.has(clave(a))) return 'seleccionado'
  const b = enAsiento(a)
  if (b.length)
    return b[0]!.canal === 'web'
      ? 'ocupado-web'
      : b[0]!.canal === 'agencia'
        ? 'ocupado-agencia'
        : 'ocupado'
  if (reservadoEn(props.vista, lugar(a))) return 'reservado'
  return 'disponible'
}

function clases(a: AsientoCroquis) {
  const aqui = (l: Lugar | null) => !!l && l.lado === props.lado && l.asiento === a.id
  return {
    'tr-asiento--movil': props.editable && enAsiento(a).length > 0,
    'tr-asiento--arrastrado': aqui(props.arrastrando),
    'tr-asiento--sobre': aqui(props.sobre) && !aqui(props.arrastrando),
    'tr-asiento--llego': !!antes(a),
    'tr-asiento--conflicto': enConflicto(a),
  }
}

function descripcion(a: AsientoCroquis): string {
  const b = enAsiento(a)
  if (!b.length)
    return reservadoEn(props.vista, lugar(a))
      ? `Asiento ${a.numero}: reservado en la página web`
      : `Asiento ${a.numero}: libre`
  return [
    `Asiento ${a.numero}`,
    ...b.map(
      (x) =>
        `${x.pasajero} · ${x.trayecto} · boleto ${x.id}${x.numero !== a.numero || origenes.value.get(x.id)!.lado !== props.lado ? ` (antes ${x.numero})` : ''}`,
    ),
  ].join('\n')
}

function tocar(a: AsientoCroquis) {
  if (a.id != null) emit('tocar', lugar(a))
}

function iniciar(e: PointerEvent, a: AsientoCroquis) {
  if (props.editable && a.id != null && enAsiento(a).length) emit('arrastrar', e, lugar(a))
}

const fecha = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
</script>

<style scoped>
.tr-zona--sobre {
  background: color-mix(in srgb, var(--p-primary-color) 6%, transparent);
}
.tr-asiento {
  position: relative;
  display: grid;
  width: 100%;
  height: 100%;
}
.tr-asiento--movil {
  cursor: grab;
  touch-action: none;
}
.tr-asiento--arrastrado {
  opacity: 0.35;
}
.tr-asiento--sobre {
  outline: 2px dashed var(--p-primary-color);
  outline-offset: 1px;
  border-radius: 0.4rem;
}
.tr-asiento--llego {
  outline: 2px solid color-mix(in srgb, var(--p-primary-color) 70%, transparent);
  outline-offset: 1px;
  border-radius: 0.4rem;
}
.tr-asiento--conflicto {
  outline: 2px solid var(--p-red-500);
  outline-offset: 1px;
  border-radius: 0.4rem;
}
.tr-marca {
  position: absolute;
  display: grid;
  place-items: center;
  min-width: 1rem;
  height: 1rem;
  padding: 0 0.2rem;
  border-radius: 999px;
  font-size: 0.6rem;
  font-weight: 700;
  line-height: 1;
  pointer-events: none;
}
.tr-marca--antes {
  top: -0.35rem;
  left: -0.35rem;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
.tr-marca--varios {
  bottom: -0.35rem;
  right: -0.35rem;
  background: var(--p-surface-700);
  color: var(--p-surface-0);
}
.tr-marca--conflicto {
  top: -0.35rem;
  right: -0.35rem;
  background: var(--p-red-500);
  color: white;
}
</style>
