<!--
  Salidas del día en tarjetas, como las lista la página web: el viaje del cliente
  sobre la línea del recorrido del bus (la primera y la última parada, tenues, a
  los lados; "≈" si la hora es estimada) y, al lado en una tarjeta ancha o debajo
  en una angosta (container queries), el precio de cada planta, los vendidos y
  libres, la empresa y el bus. Clic (o Enter) = abrir su croquis; sin tarifa no se
  elige y, con permiso, ofrece crearla. Se carga solo al elegir esta presentación.
-->
<template>
  <div class="salidas-tarjetas">
    <div v-if="cargando && !salidas.length" class="flex flex-col gap-3" aria-busy="true">
      <Skeleton v-for="i in 3" :key="i" height="6.5rem" border-radius="1rem" />
    </div>
    <div v-else-if="!salidas.length" class="vacio">
      <icon name="no-transfer-outline" size="2rem" color="text-surface-400" />
      <span>No hay salidas para esa fecha y estación.</span>
    </div>
    <ul v-else class="lista" :class="{ 'opacity-60': cargando }">
      <li v-for="r in salidas" :key="r.id">
        <article
          class="tarjeta"
          :class="{ 'tarjeta--elegida': r.id === salidaId, 'tarjeta--sin-tarifa': !conTarifa(r), 'tarjeta--cancelada': r.estado === 'cancelada', 'tarjeta--no-vendible': !vendible(r) }"
          :tabindex="conTarifa(r) ? 0 : -1"
          :aria-current="r.id === salidaId || undefined"
          :aria-label="`${horaDe(punta(r, 'sube'))} ${viaje(r)}`"
          @click="elegir(r)"
          @keydown.enter.prevent="elegir(r)"
        >
          <div class="viaje">
            <div class="puntas">
              <div class="punta">
                <span class="hora">{{ horaDe(punta(r, "sube")) }}</span>
                <span class="nombre" :title="punta(r, 'sube').nombre ?? ''">{{ punta(r, "sube").nombre ?? "—" }}</span>
              </div>
              <div class="tramo" aria-hidden="true">
                <span v-if="r.viaje?.intermedias" class="tramo__paradas">{{ r.viaje.intermedias }} {{ r.viaje.intermedias === 1 ? "parada" : "paradas" }}</span>
              </div>
              <div class="punta punta--fin">
                <span class="hora">{{ horaDe(punta(r, "baja")) }}</span>
                <span class="nombre" :title="punta(r, 'baja').nombre ?? ''">{{ punta(r, "baja").nombre ?? "—" }}</span>
              </div>
            </div>
            <div class="ruta" :title="ruta(r)">
              <icon name="directions-bus-outline" size="0.95rem" />
              <span class="truncate">{{ ruta(r) }}</span>
              <span v-if="r.empresa" class="truncate">· {{ nombreEmpresa(r) }}</span>
              <span v-if="r.bus" class="truncate">· {{ bus(r) }}</span>
              <span v-else class="text-surface-500">· Sin bus</span>
            </div>
          </div>

          <div class="lado">
            <span v-if="conTarifa(r)" class="precios">
              <span v-for="p in ordenados(r)" :key="p.clase" class="precio">
                <span v-if="(r.precios?.length ?? 0) > 1" class="precio__planta">{{ planta(p.clase) }}</span>
                <span class="precio__importe">{{ p.precio?.texto ?? "—" }}</span>
              </span>
            </span>
            <span v-else class="sin-tarifa">
              Sin tarifa
              <button v-if="tarifable(r)" type="button" class="crear-tarifa" @click.stop="emit('crearTarifa', r)">Crear tarifa</button>
            </span>
            <span v-if="r.capacidad" class="cupo tabular-nums">{{ r.vendidos ?? 0 }} vendidos · {{ libres(r) }} libres</span>
          </div>
        </article>
      </li>
    </ul>
    <p class="salidas-total" role="status">{{ salidas.length }} {{ salidas.length === 1 ? "salida" : "salidas" }}</p>
  </div>
</template>

<script setup lang="ts">
import { horaViaje } from "@/core/venta/modelo";
import type { ParadaViaje, SalidaResumen } from "@/core/venta/types";

const props = defineProps<{
  salidas: SalidaResumen[];
  cargando: boolean;
  salidaId: number | null;
  /** Quien puede crear tarifas: ofrece crear la del viaje en las salidas sin tarifa. */
  puedeCrearTarifa?: boolean;
}>();
const emit = defineEmits<{ elegir: [id: number]; crearTarifa: [salida: SalidaResumen] }>();

const vendible = (r: SalidaResumen) => ["programada", "abordando"].includes(r.estado) && !!r.bus;
const conTarifa = (r: SalidaResumen) => !!r.precios?.length;
const tarifable = (r: SalidaResumen) => !!props.puedeCrearTarifa && r.viaje?.trayecto != null;
function elegir(r: SalidaResumen) {
  if (conTarifa(r)) emit("elegir", r.id);
}

/** Dónde sube o baja el cliente; sin `viaje`, las puntas de la ruta (hora solo en el origen). */
const punta = (r: SalidaResumen, cual: "sube" | "baja"): ParadaViaje => r.viaje?.[cual] ?? (cual === "sube" ? { ...r.ruta.origen, hora: r.salida, aprox: false } : { ...r.ruta.destino, hora: null, aprox: false });
const horaDe = (p: ParadaViaje) => (p.hora ? horaViaje(p) : "—");
const viaje = (r: SalidaResumen) => `${punta(r, "sube").nombre ?? ""} → ${punta(r, "baja").nombre ?? ""}`;
const ruta = (r: SalidaResumen) => `${r.ruta.origen.nombre ?? ""} → ${r.ruta.destino.nombre ?? ""}`;
/** "TRANSPORTES FUENTES" → "Transportes Fuentes". */
const nombreEmpresa = (r: SalidaResumen) => (r.empresa?.nombre ?? "").toLocaleLowerCase("es").replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toLocaleUpperCase("es"));
const bus = (r: SalidaResumen) => [r.bus?.codigo, r.bus?.gama].filter(Boolean).join(" · ");
const libres = (r: SalidaResumen) => (r.capacidad ?? 0) - (r.vendidos ?? 0);
/** La Clase B va en la planta baja; la A, en la alta (primero la alta, como en la página). */
const planta = (clase: string) => (clase === "B" ? "Planta baja" : "Planta alta");
const ordenados = (r: SalidaResumen) => [...(r.precios ?? [])].sort((a, b) => String(a.clase).localeCompare(String(b.clase)));
</script>

<style scoped>
.lista {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 38rem;
  overflow-y: auto;
}
.vacio {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 2rem 0;
  color: var(--p-text-muted-color);
}
.lista > li {
  container: salida / inline-size;
}
.tarjeta {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 0.625rem;
  padding: 0.75rem 0.875rem;
  border: 1px solid var(--p-surface-200);
  border-radius: 1rem;
  background: var(--p-surface-0);
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.tarjeta:hover {
  border-color: var(--p-primary-color);
}
.tarjeta:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
.tarjeta--elegida {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--p-primary-color) 35%, transparent);
  background: color-mix(in srgb, var(--p-primary-color) 5%, var(--p-surface-0));
}
.tarjeta--sin-tarifa {
  cursor: default;
}
.tarjeta--sin-tarifa:hover {
  border-color: var(--p-surface-200);
}
.tarjeta--no-vendible .viaje {
  opacity: 0.65;
}
.tarjeta--cancelada .puntas {
  text-decoration: line-through;
}

/* El viaje: sube, la línea del tramo y baja. */
.viaje {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 0;
}
.puntas {
  display: grid;
  grid-template-columns: auto minmax(2.5rem, 1fr) auto;
  align-items: center;
  column-gap: 0.75rem;
}
.punta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}
.punta--fin {
  text-align: right;
}
.hora {
  font-size: 1.125rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.nombre {
  overflow: hidden;
  max-width: 12rem;
  font-size: 0.875rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--p-text-muted-color);
}
.tramo {
  position: relative;
  display: flex;
  justify-content: center;
  height: 1.25rem;
}
/* La línea del tramo con un punto en cada punta. */
.tramo::before {
  content: "";
  position: absolute;
  inset-inline: 0;
  top: 50%;
  height: 3px;
  margin-top: -1.5px;
  border-radius: 2px;
  background: var(--p-primary-color);
}
.tramo::after {
  content: "";
  position: absolute;
  inset-inline: -0.25rem;
  top: 50%;
  height: 0.5rem;
  margin-top: -0.25rem;
  background:
    radial-gradient(circle, var(--p-primary-color) 60%, transparent 62%) left / 0.5rem 0.5rem no-repeat,
    radial-gradient(circle, var(--p-primary-color) 60%, transparent 62%) right / 0.5rem 0.5rem no-repeat;
}
.tramo__paradas {
  position: relative;
  z-index: 1;
  align-self: center;
  padding: 0 0.375rem;
  border-radius: 999px;
  background: var(--p-surface-0);
  font-size: 0.6875rem;
  white-space: nowrap;
  color: var(--p-text-muted-color);
}
/* Angosta: solo la línea (el número de paradas no cabe sin aplastarla). */
@container salida (width < 28rem) {
  .tramo__paradas {
    display: none;
  }
}
.ruta {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  min-width: 0;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}

/* Angosta: debajo del viaje, el precio a la izquierda y el cupo a la derecha. */
.lado {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
  padding-top: 0.5rem;
  border-top: 1px dashed var(--p-surface-300);
}
.precios {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.875rem;
}
.precio {
  display: inline-flex;
  align-items: baseline;
  gap: 0.375rem;
  white-space: nowrap;
}
.precio__importe {
  font-size: 1.125rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.precio__planta {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.cupo {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
}
.sin-tarifa {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--p-orange-600);
}
.crear-tarifa {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: var(--p-primary-color);
  text-decoration: underline;
  cursor: pointer;
}

/* Ancha: el viaje a la izquierda y, a la derecha, el precio y el cupo en columna. */
@container salida (width >= 36rem) {
  .tarjeta {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 1.25rem;
    padding: 1rem 1.25rem;
  }
  .lado {
    flex-direction: column;
    align-items: flex-end;
    min-width: 9rem;
    padding: 0 0 0 1.25rem;
    border-top: 0;
    border-left: 1px solid var(--p-surface-200);
    text-align: right;
  }
  .precios {
    flex-direction: column;
    align-items: flex-end;
  }
}

.salidas-total {
  margin: 0.8rem 0 0;
  text-align: center;
  font-size: 0.9125rem;
  color: var(--p-text-muted-color);
  font-variant-numeric: tabular-nums;
}
</style>
