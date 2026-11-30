<!--
  Rendimiento por ruta de las salidas que ya salieron en el periodo:
  ocupación (con su cambio en puntos), ingresos e ingreso por salida, y los
  boletos al final del nombre. Señales: saturada (≥ 85%: sumar frecuencia o bus
  más grande) y baja (< 35%: sobran salidas o hay que promoverla). Ordenable;
  tabla en pantallas anchas y tarjetas en angostas. La lista mide 250 px de alto
  y se desplaza en vertical (en la tabla, la cabecera se queda arriba).
-->
<template>
  <div class="@container flex flex-col gap-3">
    <p class="text-xs text-muted-color">
      {{ resumen.rutas80 }} de {{ rutas.length }} rutas hacen el 80% de los ingresos<template v-if="resumen.bajas">
        · las de baja ocupación aportan {{ porciento(resumen.ingresoBajas) }}</template
      >
    </p>

    <p v-if="!rutas.length" class="py-4 text-center text-sm text-muted-color">No hay salidas que ya hayan salido en el periodo.</p>

    <div v-else class="tabla" role="table" aria-label="Rendimiento por ruta" tabindex="0">
      <div class="fila cabecera" role="row">
        <div class="cabecera-nombre" role="columnheader">
          <button type="button" class="orden" :aria-sort="ariaSort('nombre')" @click="ordenar('nombre')">
            Ruta<icon v-if="orden.campo === 'nombre'" :name="flecha" sm />
          </button>
          <button type="button" class="orden ml-auto" :aria-sort="ariaSort('boletos')" @click="ordenar('boletos')">
            Boletos<icon v-if="orden.campo === 'boletos'" :name="flecha" sm />
          </button>
        </div>
        <button v-for="c in COLUMNAS" :key="c.id" type="button" role="columnheader" class="celda" :class="c.clase" :aria-sort="ariaSort(c.id)" @click="ordenar(c.id)">
          {{ c.etiqueta }}<icon v-if="orden.campo === c.id" :name="flecha" sm />
        </button>
      </div>
      <div v-for="r in ordenadas" :key="r.id" class="fila" role="row">
        <div class="celda nombre" role="cell">
          <span class="truncate" :title="r.nombre">{{ r.nombre }}</span>
          <Tag v-if="r.senal" :severity="r.senal === 'saturada' ? 'success' : 'warn'" :value="r.senal === 'saturada' ? 'Saturada' : 'Baja'" class="!px-1.5 !py-0 !text-[0.75rem]" />
          <span class="boletos">{{ numero(r.boletos) }} <span class="unidad">boletos</span></span>
        </div>
        <div class="celda num" role="cell" data-etiqueta="Salidas">{{ numero(r.salidas) }}</div>
        <div class="celda ocup" role="cell" data-etiqueta="Ocupación">
          <BarraOcupacion :valor="r.ocupacion" class="flex-1" />
          <span v-if="variacion(r.ocupacion, r.ocupacionAnterior, { puntos: true })" class="delta" :class="variacion(r.ocupacion, r.ocupacionAnterior, { puntos: true })!.valoracion">
            {{ variacion(r.ocupacion, r.ocupacionAnterior, { puntos: true })!.texto }}
          </span>
        </div>
        <div class="celda num" role="cell" data-etiqueta="Ingresos">{{ dinero(r.ingresos, true) }}</div>
        <div class="celda num" role="cell" data-etiqueta="Por salida">{{ dinero(r.ingresoPorSalida, true) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { resumenRutas } from '@/core/tablero/analisis'
import { dinero, numero, porciento, variacion } from '@/core/tablero/formato'
import type { RutaTablero } from '@/core/tablero/types'
import BarraOcupacion from './BarraOcupacion.vue'

const props = defineProps<{ rutas: RutaTablero[] }>()

type Campo = 'nombre' | 'salidas' | 'ocupacion' | 'ingresos' | 'ingresoPorSalida' | 'boletos'
/** Las columnas de la tabla; el nombre y los boletos van juntos en la primera. */
const COLUMNAS: { id: Campo; etiqueta: string; clase: string }[] = [
  { id: 'salidas', etiqueta: 'Salidas', clase: 'num' },
  { id: 'ocupacion', etiqueta: 'Ocupación', clase: 'ocup' },
  { id: 'ingresos', etiqueta: 'Ingresos', clase: 'num' },
  { id: 'ingresoPorSalida', etiqueta: 'Por salida', clase: 'num' },
]

const orden = ref<{ campo: Campo; desc: boolean }>({ campo: 'ingresos', desc: true })

const resumen = computed(() => resumenRutas(props.rutas))
const ordenadas = computed(() => {
  const { campo, desc } = orden.value
  return [...props.rutas].sort((a, b) => {
    const x = a[campo] ?? -1
    const y = b[campo] ?? -1
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'es') : (x as number) - (y as number)
    return desc ? -c : c
  })
})

const flecha = computed(() => (orden.value.desc ? 'arrow-downward' : 'arrow-upward'))
const ariaSort = (campo: Campo) => (orden.value.campo === campo ? (orden.value.desc ? 'descending' : 'ascending') : 'none')

function ordenar(campo: Campo) {
  orden.value = orden.value.campo === campo ? { campo, desc: !orden.value.desc } : { campo, desc: campo !== 'nombre' }
}
</script>

<style scoped>
.tabla {
  display: flex;
  flex-direction: column;
  font-size: 0.875rem;
  height: 250px;
  overflow-y: auto;
}
.fila {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem 0.75rem;
  padding: 0.625rem 0;
  border-top: 1px solid var(--p-content-border-color);
}
.cabecera {
  display: none;
}
.celda {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
.celda.nombre {
  grid-column: 1 / -1;
  font-weight: 500;
}
.boletos {
  margin-left: auto;
  flex-shrink: 0;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.unidad {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--p-text-muted-color);
}
.celda[data-etiqueta]::before {
  content: attr(data-etiqueta);
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
  margin-right: auto;
}
.celda.ocup {
  grid-column: 1 / -1;
}
.num {
  font-variant-numeric: tabular-nums;
}
.delta {
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  min-width: 3.25rem;
  text-align: end;
}
.delta.buena {
  color: var(--c-success-ink);
}
.delta.mala {
  color: var(--c-danger-ink);
}
.delta.neutra {
  color: var(--p-text-muted-color);
}
@container (min-width: 46rem) {
  .fila {
    grid-template-columns: minmax(0, 2.4fr) 4.5rem minmax(9rem, 1.6fr) 6rem 6rem;
    padding: 0.5rem 0;
  }
  .cabecera {
    display: grid;
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--p-content-background);
    border-top: 0;
    padding-top: 0;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--p-text-muted-color);
  }
  .cabecera-nombre {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }
  .cabecera .celda,
  .cabecera .orden {
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    color: inherit;
    font: inherit;
  }
  .celda.nombre,
  .celda.ocup {
    grid-column: auto;
  }
  .celda[data-etiqueta]::before {
    content: none;
  }
  .num {
    justify-content: flex-end;
  }
}
</style>
