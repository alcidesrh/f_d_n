<!--
  Salidas del día que pasan por la estación; clic (o Enter) = abrir su croquis.

  Sobre `shared/data-grid/DataGrid.vue` (ADR-029): tabla cuando el contenedor
  mide 54rem o más y, por debajo (el móvil), tarjetas de dos columnas: en la
  primera, dos líneas (hora, empresa y, por clase, libres y precio; luego la
  ruta en siglas y el viaje del cliente, "Sube en → Baja en"); en la segunda,
  «Más acciones» como en la tabla. El bus solo en la tabla. En la tabla, bajo
  vendidos/libres, los libres por planta si el bus tiene dos. La salida
  elegida queda resaltada.

  El viaje es el del cliente (ADR-030): "Sube en" y "Baja en" con la hora en
  cada parada ("≈" si es estimada, "+1" si llega otro día), con el nombre debajo.
  La ruta del bus, de origen a destino. Una salida sin
  tarifa para ese viaje lo dice en el precio y no se puede elegir; con permiso
  para crear tarifas, ofrece crearla (con el viaje, la empresa y la clase de bus).

  Si la lista junta salidas de más de un día (por la hora de salida), cada
  día se distingue: fondo celeste en el anterior (alternando hacia atrás
  desde el último), una línea al empezar otro día y la fecha con el día de
  la semana en una etiqueta. Con `etiquetaDia`, flechas junto al conteo de
  abajo pasan al día anterior o siguiente (`dia`).

  Con `conAcciones` (quien ve la gestión de salidas), cada salida tiene su
  «Más acciones» (`acciones`: el mismo menú que en `/salidas`). Una salida con
  la venta pausada (ADR-080) solo le llega a quien edita salidas: se marca y
  no se vende.
-->
<template>
  <div class="salidas-lista">
    <DataGrid :columns="columns" :rows="salidas" :row-key="rowKey" :loading="cargando" :selected-keys="seleccion" :row-class="rowClass" :cards-below="54" :density="ancho ? 'comfortable' : 'normal'" :actions="conAcciones ? '2.75rem' : null" max-height="38rem" row-clickable class="salidas" @row-click="elegir($event as SalidaResumen)">
      <template #header="{ column }">
        <span v-if="column.key === 'asientos'" class="asientos" aria-label="Vendidos y libres">
          <icon name="airline_seat_recline_extra" size="1.1rem" class="asientos__vendidos" title="Vendidos" />
          <icon name="tatami_seat" size="1.1rem" :weight="300" class="asientos__libres" title="Libres" />
        </span>
        <template v-else>{{ column.label }}</template>
      </template>

      <template #cell="{ row, column }">
        <div v-if="column.key === 'sube' || column.key === 'baja'" class="celda min-w-0 leading-tight">
          <div class="truncate tabular-nums" :title="punta(s(row), column.key).nombre ?? ''">
            {{ punta(s(row), column.key).nombre ?? "—" }}
          </div>
          <div class="truncate text-xs tracking-wide">{{ horaPunta(s(row), column.key) }}</div>
        </div>
        <div v-else-if="column.key === 'hora'" class="celda font-medium">
          <div class="tracking-wide tabular-nums whitespace-nowrap">
            {{ hora(s(row).salida) }}
          </div>
          <div v-if="variosDias" class="dia" :class="{ 'dia--alterno': alterno(s(row)) }">{{ diaSemana(s(row).salida) }}</div>
          <div v-if="s(row).ventaPausada" class="pausada">Venta pausada</div>
        </div>
        <div v-else-if="column.key === 'ruta'" class="celda ruta min-w-0">
          <div class="truncate" :title="ruta(s(row))">{{ ruta(s(row)) }}</div>
        </div>
        <GridText v-else-if="column.key === 'empresa'" class="celda text-[0.9rem]!" :text="nombreEmpresa(s(row))" />
        <template v-else-if="column.key === 'bus'">
          <span v-if="s(row).bus" class="celda truncate" :title="bus(s(row))">{{ s(row).bus!.codigo }}</span>
          <icon v-else name="no_transfer" class="text-surface-500" size="1.2rem" title="Sin bus" />
        </template>
        <template v-else-if="column.key === 'precios'">
          <span v-if="conTarifa(s(row))" class="precios precios--columna">
            <span v-for="(p, i) in s(row).precios" :key="p.clase" :class="{ 'text-orange-600 mt-1': i }"
              ><b>{{ p.clase }}</b> {{ precioCorto(p.precio) }}</span
            >
          </span>
          <span v-else class="sin-tarifa">
            Sin tarifa
            <button v-if="tarifable(s(row))" type="button" class="crear-tarifa" @click.stop="emit('crearTarifa', s(row))">Crear tarifa</button>
          </span>
        </template>
        <span v-else-if="column.key === 'asientos' && s(row).capacidad" class="celda asientos-celda">
          <span class="asientos asientos--valores">
            <span class="asientos__vendidos">{{ s(row).vendidos ?? 0 }}</span>
            <span class="asientos__libres">{{ libres(s(row)) }}</span>
          </span>
          <span v-if="libresPorPlanta(s(row).plazas).length" class="plantas" aria-label="Libres por planta">
            <span v-for="p in libresPorPlanta(s(row).plazas)" :key="p.planta" :title="`${nombrePlanta(p.planta)}: ${p.libres} libres`"
              ><b>{{ siglaPlanta(p.planta) }}</b> {{ p.libres }}</span
            >
          </span>
        </span>
      </template>

      <template #card="{ row }">
        <div class="tarjeta" :class="{ 'tarjeta--acciones': conAcciones }">
          <div class="tarjeta__datos">
            <div class="tarjeta__linea">
              <span v-if="variosDias" class="dia flex-none" :class="{ 'dia--alterno': alterno(s(row)) }">{{ diaSemana(s(row).salida) }}</span>
              <span class="tarjeta__hora flex-none font-semibold tabular-nums">{{ horaPunta(s(row), "sube") }}</span>
              <span v-if="s(row).ventaPausada" class="pausada flex-none">Venta pausada</span>
              <span class="tarjeta__empresa min-w-0 truncate" :title="nombreEmpresa(s(row))">{{ nombreEmpresa(s(row)) || "—" }}</span>
              <span v-if="conTarifa(s(row))" class="clases">
                <span v-for="p in s(row).precios" :key="p.clase" class="clase" :aria-label="claseTexto(s(row), p.clase, p.precio)">
                  <b>{{ p.clase }}</b>
                  <span v-if="libresClase(s(row), p.clase) != null" class="clase__libres"><icon name="tatami_seat" size="0.95rem" :weight="300" />{{ libresClase(s(row), p.clase) }}</span>
                  <span class="clase__precio">{{ precioCorto(p.precio) }}</span>
                </span>
              </span>
              <span v-else class="sin-tarifa">
                Sin tarifa
                <button v-if="tarifable(s(row))" type="button" class="crear-tarifa" @click.stop="emit('crearTarifa', s(row))">Crear tarifa</button>
              </span>
            </div>
            <div class="tarjeta__linea text-sm text-muted-color">
              <span class="tarjeta__siglas flex-none font-semibold" :title="ruta(s(row))">{{ siglasRuta(s(row).ruta) }}</span>
              <span class="min-w-0 truncate" :title="viaje(s(row))">{{ viaje(s(row)) }}</span>
            </div>
          </div>
          <div v-if="conAcciones" class="tarjeta__acciones">
            <Button severity="secondary" text rounded size="small" class="tap-target" aria-label="Más acciones" aria-haspopup="menu" @click.stop="emit('acciones', $event, s(row))">
              <template #icon><icon name="more-vert" /></template>
            </Button>
          </div>
        </div>
      </template>

      <template #actions="{ row }">
        <Button severity="secondary" text rounded size="small" class="tap-target" aria-label="Más acciones" aria-haspopup="menu" @click.stop="emit('acciones', $event, s(row))">
          <template #icon><icon name="more-vert" /></template>
        </Button>
      </template>

      <template #empty>
        <icon name="no-transfer-outline" size="2rem" color="text-surface-400" />
        <span>No hay salidas para esa fecha y estación.</span>
      </template>
    </DataGrid>
    <div class="salidas-total">
      <Button v-if="etiquetaDia" text rounded size="small" severity="secondary" :aria-label="`Ver ${etiquetaDia(-1)}`" v-tooltip.bottom="etiquetaDia(-1)" :disabled="cargando" @click="emit('dia', -1)"><template #icon><icon name="chevron-left" /></template></Button>
      <span role="status">{{ total }}</span>
      <Button v-if="etiquetaDia" text rounded size="small" severity="secondary" :aria-label="`Ver ${etiquetaDia(1)}`" v-tooltip.bottom="etiquetaDia(1)" :disabled="cargando" @click="emit('dia', 1)"><template #icon><icon name="chevron-right" /></template></Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import DataGrid from "@/shared/data-grid/DataGrid.vue";
import GridText from "@/shared/data-grid/GridText.vue";
import type { GridColumn } from "@/shared/data-grid/types";
import type { ClaseAsiento } from "@/core/croquis/types";
import { diasEntre, fecha, hora, horaViaje, libresPorClase, libresPorPlanta, siglasRuta } from "@/core/venta/modelo";
import type { Importe, ParadaViaje, SalidaResumen } from "@/core/venta/types";

const props = defineProps<{
  salidas: SalidaResumen[];
  cargando: boolean;
  salidaId: number | null;
  /** Quien puede crear tarifas: ofrece crear la del viaje en las salidas sin tarifa. */
  puedeCrearTarifa?: boolean;
  /** «Más acciones» de cada salida (quien ve la gestión de salidas). */
  conAcciones?: boolean;
  /** Con ella, flechas al día anterior y siguiente junto al conteo (`dia`); da el nombre de ese día. */
  etiquetaDia?: (delta: number) => string;
}>();
const emit = defineEmits<{ dia: [delta: number]; elegir: [id: number]; crearTarifa: [salida: SalidaResumen]; acciones: [evento: MouseEvent, salida: SalidaResumen] }>();

const columns: GridColumn[] = [
  { key: "hora", label: "Salida", width: "120px" },
  { key: "ruta", label: "Ruta", minWidth: "9rem", width: "1.5fr" },
  { key: "sube", label: "Sube en", minWidth: "7rem" },
  { key: "baja", label: "Baja en", minWidth: "7rem" },
  { key: "empresa", label: "Empresa", width: "7rem" },
  { key: "bus", label: "Bus", width: "4rem" },
  { key: "precios", label: "Precio", width: "5rem" },
  { key: "asientos", label: "Asientos", width: "5rem", align: "center" },
];

/** Desde `lg` (64rem) las filas de la tabla respiran más. */
const consulta = window.matchMedia("(min-width: 64rem)");
const ancho = ref(consulta.matches);
const alCambiar = (e: MediaQueryListEvent) => (ancho.value = e.matches);
consulta.addEventListener("change", alCambiar);
onBeforeUnmount(() => consulta.removeEventListener("change", alCambiar));

/** "3 salidas" bajo la lista: cuántas quedan listadas con el filtro de hoy. */
const total = computed(() => `${props.salidas.length} ${props.salidas.length === 1 ? "salida" : "salidas"}`);

const s = (row: unknown) => row as SalidaResumen;
const rowKey = (row: unknown) => String(s(row).id);
const seleccion = computed(() => new Set(props.salidaId == null ? [] : [String(props.salidaId)]));

/** Día de cada salida (por su hora de salida) en el orden de la lista: el número de grupo y si lo abre. */
const dias = computed(() => {
  const porId = new Map<number, { indice: number; primero: boolean }>();
  let anterior: string | null = null;
  let indice = -1;
  for (const r of props.salidas) {
    const clave = fecha(r.salida);
    const primero = clave !== anterior;
    if (primero) indice++;
    anterior = clave;
    porId.set(r.id, { indice, primero });
  }
  return { porId, cuantos: indice + 1 };
});
const variosDias = computed(() => dias.value.cuantos > 1);
const dia = (r: SalidaResumen) => dias.value.porId.get(r.id) ?? { indice: 0, primero: false };
/** Con fondo los días anteriores al último, alternando hacia atrás: el día actual va sin fondo. */
const alterno = (r: SalidaResumen) => variosDias.value && (dias.value.cuantos - 1 - dia(r).indice) % 2 === 1;
/** "lun 26/10". */
const diaSemana = (iso: string) => {
  const partes = new Intl.DateTimeFormat("es-GT", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "America/Guatemala" }).formatToParts(new Date(iso));
  const de = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${de("weekday").replace(".", "")} ${de("day")}/${de("month")}`;
};

const vendible = (r: SalidaResumen) => ["programada", "abordando"].includes(r.estado) && !!r.bus && !r.ventaPausada;
/** Hay tarifa para el viaje del cliente: sin ella no se vende, así que no se elige. */
const conTarifa = (r: SalidaResumen) => !!r.precios?.length;
/** Sin tarifa para el viaje, con su trayecto conocido: se puede crear desde aquí. */
const tarifable = (r: SalidaResumen) => !!props.puedeCrearTarifa && r.viaje?.trayecto != null;
const rowClass = (row: unknown) => {
  const r = s(row);
  return {
    "is-cancelada": r.estado === "cancelada",
    "is-no-vendible": !vendible(r),
    "is-sin-tarifa": !conTarifa(r),
    "is-dia-alterno": alterno(r),
    "is-nuevo-dia": variosDias.value && dia(r).primero && dia(r).indice > 0,
  };
};
function elegir(r: SalidaResumen) {
  if (conTarifa(r)) emit("elegir", r.id);
}

/** Dónde sube o baja el cliente; sin `viaje`, las puntas de la ruta (hora solo en el origen). */
const punta = (r: SalidaResumen, cual: "sube" | "baja"): ParadaViaje => r.viaje?.[cual] ?? (cual === "sube" ? { ...r.ruta.origen, hora: r.salida, aprox: false } : { ...r.ruta.destino, hora: null, aprox: false });
/** "≈ 05:20 a. m. (+1)": la hora en la parada y, con `desde`, los días que pasan desde entonces. */
function horaDe(p: ParadaViaje | undefined, desde?: string | null) {
  if (!p?.hora) return "—";
  const dias = desde ? diasEntre(desde, p.hora) : 0;
  return `${horaViaje(p)}${dias > 0 ? ` (+${dias})` : ""}`;
}
/** La subida, a secas; la bajada, con "+1" si se llega otro día que el que se sube. */
const horaPunta = (r: SalidaResumen, cual: "sube" | "baja") => horaDe(punta(r, cual), cual === "baja" ? (punta(r, "sube").hora ?? r.salida) : null);
const viaje = (r: SalidaResumen) => `${punta(r, "sube").nombre ?? ""} → ${punta(r, "baja").nombre ?? ""}`;
/** Origen y destino de la ruta del bus, sin horas. */
const rutaInicio = (r: SalidaResumen) => r.ruta.origen.nombre ?? "";
const rutaFin = (r: SalidaResumen) => r.ruta.destino.nombre ?? "";
/** "Guatemala → Flores": la ruta entera, para la tarjeta. */
const ruta = (r: SalidaResumen) => `${rutaInicio(r)} → ${rutaFin(r)}`;
/** "TRANSPORTES FUENTES" → "Transportes Fuentes". */
const nombreEmpresa = (r: SalidaResumen) => (r.empresa?.nombre ?? "").toLocaleLowerCase("es").replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toLocaleUpperCase("es"));
const bus = (r: SalidaResumen) => [r.bus?.codigo, r.bus?.gama].filter(Boolean).join(" · ");
const libres = (r: SalidaResumen) => (r.capacidad ?? 0) - (r.vendidos ?? 0);
/** "Q 100.00" → "Q 100": en la lista los centavos solo se ven si los hay. */
const precioCorto = (p: Importe | null) => (p ? p.texto.replace(/[.,]00$/, "") : "—");
/** Libres de una clase en el tramo; null si la lista no trae `plazas`. */
const libresClase = (r: SalidaResumen, clase: ClaseAsiento) => libresPorClase(r.plazas)[clase] ?? null;
/** "Clase A: 12 libres, Q 100": lo que se lee de la clase en la tarjeta. */
function claseTexto(r: SalidaResumen, clase: ClaseAsiento, precio: Importe | null) {
  const n = libresClase(r, clase);
  return `Clase ${clase}: ${n != null ? `${n} ${n === 1 ? "libre" : "libres"}, ` : ""}${precioCorto(precio)}`;
}
/** Planta 1 = baja, 2 = alta (como en el croquis). */
const nombrePlanta = (planta: number) => (planta === 1 ? "Planta baja" : "Planta alta");
const siglaPlanta = (planta: number) => (planta === 1 ? "PB" : "PA");
</script>

<style scoped>
/* Los títulos de las columnas, más marcados (el ordenado o filtrado conserva su color). */
.salidas :deep(.dg-head .dg-cell:not(.is-sorted, .is-filtered)) {
  color: var(--p-surface-700);
  font-weight: 600;
}
/* Venta pausada (ADR-080): rojo y en mayúsculas pequeñas, como una etiqueta. */
.pausada {
  margin-top: 0.15rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-red-600);
}
/* Conteo bajo la lista, centrado. */
.salidas-total {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  margin: 0.5rem 0 0;
  font-size: 0.9125rem;
  color: var(--p-text-muted-color);
  font-variant-numeric: tabular-nums;
}

/* Cancelada: tachada (fila y tarjeta). */
.salidas :deep(.dg-brow.is-cancelada),
.salidas :deep(.dg-card.is-cancelada) {
  position: relative;
}
.salidas :deep(.dg-brow.is-cancelada)::after,
.salidas :deep(.dg-card.is-cancelada)::after {
  content: "";
  position: absolute;
  inset-inline: 0;
  top: 50%;
  border-top: 1px solid var(--p-red-400);
  pointer-events: none;
}
/* Varios días: bandas alternas y una línea donde empieza otro día. */
.salidas :deep(.dg-brow.is-dia-alterno:not(:hover, .is-selected)),
.salidas :deep(.dg-card.is-dia-alterno:not(.is-selected)) {
  --dg-row-bg: color-mix(in srgb, var(--p-primary-400) 7%, var(--dg-bg));
}
.salidas :deep(.dg-brow.is-nuevo-dia) {
  box-shadow: inset 0 2px 0 var(--p-primary-400);
}
.salidas :deep(.dg-card.is-nuevo-dia) {
  margin-top: 0.5rem;
}
.dia {
  display: inline-block;
  padding: 0 0.4rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-transform: capitalize;
  background: var(--p-surface-200);
  color: var(--p-surface-700);
}
.dia--alterno {
  background: var(--p-primary-100);
  color: var(--p-primary-800);
}
.celda .dia {
  font-size: 0.75rem;
}

/* Tarjetas de dos líneas: lo justo de aire para leerlas y tocarlas. */
.salidas :deep(.dg-cards) {
  gap: 0.375rem;
}
.salidas :deep(.dg-card--custom) {
  padding: 0.375rem 0.625rem;
  border-radius: 0.5rem;
}

/* Sin tarifa: no se puede elegir. */
.salidas :deep(.dg-brow.is-sin-tarifa),
.salidas :deep(.dg-card.is-sin-tarifa) {
  cursor: not-allowed;
  opacity: 0.55;
}
.sin-tarifa {
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  font-style: italic;
  white-space: nowrap;
}

/* Enlace para crear la tarifa del viaje; no selecciona la salida. */
.crear-tarifa {
  margin-left: 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--p-primary-color);
  font: inherit;
  font-style: normal;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

/* Fuera de móvil la tabla pasa a 1rem (los precios y la ruta conservan su tamaño). */
@media (min-width: 48rem) {
  .celda {
    font-size: 1rem;
  }
  /*.celda .text-sm,
  .celda.ruta {
    font-size: 0.9525rem;
  }*/
  .celda .asientos--valores,
  .asientos--valores.celda {
    font-size: 1rem;
  }
  .celda .plantas {
    font-size: 0.8125rem;
  }
}

/* Precio por clase de asiento: la letra en gris, el monto en negrita. */
.precios {
  display: inline-flex;
  flex: none;
  gap: 0.5rem;
  font-size: 0.8125rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.precios b {
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  font-weight: 500;
}
.precios--columna {
  flex-direction: column;
  gap: 0;
  line-height: 1.2;
}

/* Vendidos · libres, en columnas de ancho fijo para que se alineen. */
.asientos {
  display: inline-grid;
  flex: none;
  grid-template-columns: repeat(2, 1.6rem);
  justify-items: center;
  gap: 0.125rem;
}
.asientos--valores {
  font-variant-numeric: tabular-nums;
  font-weight: 560;
}
.asientos__vendidos {
  color: var(--p-emerald-600);
}
.asientos__libres {
  color: var(--p-text-muted-color);
}

/* Tarjeta (móvil): una fila de dos columnas; la primera, dos líneas; la segunda, del ancho del botón de acciones. */
.tarjeta {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  column-gap: 0.25rem;
  line-height: 1.35;
}
.tarjeta--acciones {
  grid-template-columns: minmax(0, 1fr) 2.75rem;
}
.tarjeta__datos {
  display: grid;
  grid-template-rows: auto auto;
  min-width: 0;
}
.tarjeta__acciones {
  display: flex;
  justify-content: center;
}
.tarjeta__linea {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 0.5rem;
}
.tarjeta__empresa {
  flex: 1 1 auto;
  font-weight: 500;
}
.tarjeta__siglas {
  color: var(--p-text-color);
  letter-spacing: 0.02em;
}

/* Por clase: la letra en gris, los libres con el icono de asiento y el precio en negrita. */
.clases {
  display: inline-flex;
  flex: none;
  gap: 0.625rem;
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.clase {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
}
.clase b {
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  font-weight: 500;
}
.clase__libres {
  display: inline-flex;
  align-items: center;
  gap: 0.0625rem;
  color: var(--p-text-muted-color);
  font-weight: 560;
}
.clase__precio {
  font-weight: 600;
}

/* Tabla: vendidos/libres y, debajo, los libres por planta. */
.asientos-celda {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.2;
}
.plantas {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 0.125rem;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--p-text-muted-color);
}
.plantas b {
  font-weight: 500;
  font-size: 0.6875rem;
}
</style>
