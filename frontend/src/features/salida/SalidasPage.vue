<!--
  Salidas (ADR-024): arriba, los controles del calendario (en la lista, la
  fecha con su hora en un solo selector, como en los boletos —sin fecha, las
  próximas de cualquier día—; las empresas en casillas y la ruta fijada en la
  leyenda) filtran las salidas. `/salidas` es la
  lista; `/salidas/calendario` (el «Tablero» del menú Salida) es el calendario
  (un día por columna con la fecha elegida en medio, una fila por hora de
  salida), la misma pantalla con otra ruta. En
  la lista, de la más temprana a la más tardía, sin anuladas; por fila,
  «Más acciones», y en el calendario, pulsar una salida: el mismo menú que en
  la venta (`AccionesSalida` con «Ver croquis y resumen»): ver el croquis con
  la ocupación y el resumen de venta, editar, anular (queda como cancelada) y
  eliminar con la opción de propagarlo a las futuras idénticas, pausar la
  venta, traslado de boletos, bitácora y manifiestos. En el calendario,
  «Seleccionar» marca varias para eliminarlas juntas.
  Contenido angosto: tarjetas; desde 56rem de ancho del contenido: tabla.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <!-- La lista, con la fecha y la hora en un selector que se aplica con «Aceptar» (y se puede vaciar); el calendario, con sus flechas y «Reestablecer». -->
    <CalendarioSalidas v-model:sin-fecha="sinFecha" :grilla="vista === 'calendario'" :dias="vista === 'calendario'" :fecha-y-hora="vista === 'lista'" :vaciable="vista === 'lista'" :reestablecer="vista === 'calendario'" seleccion @abrir="(e, s) => acciones?.abrir(e, s.id)" @eliminar="confirmarEliminar">
      <!-- Al final de la fila de controles. -->
      <RouterLink v-if="opciones?.puede.crear" :to="{ name: 'salidas-programar' }" class="no-underline">
        <Button label="Programar salidas" size="small"
          ><template #icon><icon name="calendar-add-on-outline" class="mr-1" /></template
        ></Button>
      </RouterLink>
    </CalendarioSalidas>

    <template v-if="vista === 'lista'">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <!-- Angosto: tarjetas -->
    <div class="flex flex-col gap-3 @4xl:hidden">
      <Skeleton v-if="cargando && !datos" height="8rem" />
      <p v-else-if="datos && !datos.items.length" class="m-0 text-center text-sm text-muted-color">No hay salidas con estos filtros.</p>
      <article v-for="s in datos?.items ?? []" :key="s.id" class="!p-3 flex flex-col gap-2">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="font-semibold">{{ fechaHora(s.fecha) }}</div>
            <div class="text-sm">{{ s.ruta.nombre }}</div>
            <div class="text-xs text-muted-color">
              <template v-if="s.bus">Bus {{ s.bus.codigo }}</template
              ><template v-else>Sin bus</template> <template v-if="s.empresa"> · {{ s.empresa.nombre }}</template> · #{{ s.id }}
            </div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <Tag :value="etiquetaEstado(s.estado).etiqueta" :severity="etiquetaEstado(s.estado).severidad" />
            <Tag v-if="s.atrasada" value="Atrasada" severity="warn" class="!text-xs" />
            <Tag v-if="s.ventaPausada" value="Venta pausada" severity="danger" class="!text-xs" />
            <span class="text-xs tabular-nums text-muted-color">{{ ocupacion(s) }}</span>
          </div>
        </div>
        <div class="flex items-center justify-end gap-1">
          <Button severity="secondary" text rounded size="small" class="tap-target" aria-label="Más acciones" aria-haspopup="menu" @click="acciones?.abrir($event, s)">
            <template #icon><icon name="more-vert" /></template>
          </Button>
        </div>
      </article>
    </div>

    <!-- Ancho: tabla -->
    <div class="hidden @4xl:block">
      <DataTable :value="datos?.items ?? []" data-key="id" lazy size="small" striped-rows>
        <template #empty><p class="m-0 py-6 text-center text-sm text-muted-color">No hay salidas con estos filtros.</p></template>
        <Column header="Salida">
          <template #body="{ data }">
            <div class="whitespace-nowrap font-medium">{{ fechaHora(data.fecha) }}</div>
            <div class="text-xs text-muted-color">#{{ data.id }}</div>
          </template>
        </Column>
        <Column header="Ruta">
          <template #body="{ data }">{{ data.ruta.nombre }}</template>
        </Column>
        <Column header="Bus">
          <template #body="{ data }">
            <template v-if="data.bus"
              ><div>{{ data.bus.codigo }}</div>
              <div class="text-xs text-muted-color">{{ data.bus.matricula }}</div></template
            >
            <span v-else class="text-muted-color">—</span>
          </template>
        </Column>
        <Column header="Empresa">
          <template #body="{ data }"
            ><span class="text-sm">{{ data.empresa?.nombre ?? "—" }}</span></template
          >
        </Column>
        <Column header="Vendidos" class="text-right">
          <template #body="{ data }"
            ><span class="whitespace-nowrap tabular-nums">{{ ocupacion(data) }}</span></template
          >
        </Column>
        <Column header="Estado">
          <template #body="{ data }">
            <div class="flex flex-wrap gap-1">
              <Tag :value="etiquetaEstado(data.estado).etiqueta" :severity="etiquetaEstado(data.estado).severidad" />
              <Tag v-if="data.atrasada" value="Atrasada" severity="warn" />
              <Tag v-if="data.ventaPausada" value="Venta pausada" severity="danger" />
            </div>
          </template>
        </Column>
        <Column header="" class="w-0">
          <template #body="{ data }">
            <div class="flex justify-end gap-0.5">
              <Button severity="secondary" text rounded size="small" aria-label="Más acciones" aria-haspopup="menu" @click="acciones?.abrir($event, data)">
                <template #icon><icon name="more-vert" /></template>
              </Button>
            </div>
          </template>
        </Column>
      </DataTable>
      <div v-if="datos?.total" class="flex justify-center pt-2">
        <PaginadorLista :rows="porPagina" :first="(pagina - 1) * porPagina" :total-records="datos.total" :rows-per-page-options="[25, 50, 100]" @page="alPaginar" />
      </div>
    </div>

    <Paginator v-if="datos && datos.total > porPagina" class="@4xl:hidden" :rows="porPagina" :first="(pagina - 1) * porPagina" :total-records="datos.total" template="PrevPageLink CurrentPageReport NextPageLink" current-page-report-template="{currentPage} / {totalPages}" @page="alPaginar" />
    </template>


    <AccionesSalida ref="acciones" v-model:ver="verSalida" :opciones="opciones" con-ver @cambio="alCambiar" />
    <ResultadoOperacionDialog :resultado="resultado" operacion="eliminar" @cerrar="resultado = null" />
  </div>
</template>

<script setup lang="ts">
import { useConfirm } from "primevue/useconfirm";
import { eliminarSalidas, fetchOpciones, fetchSalidas } from "@/core/salida/api";
import { ESTADOS_CALENDARIO } from "@/core/salida/calendario";
import { aQuery, etiquetaEstado, filtroInicial, type FiltroSalidas } from "@/core/salida/filtro";
import { resumen } from "@/core/salida/resultado";
import type { OpcionesSalidas, PaginaSalidas, ResultadoOperacion, SalidaFila } from "@/core/salida/types";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import CalendarioSalidas from "@/shared/salida-calendario/CalendarioSalidas.vue";
import { useCalendarioSalidasStore } from "@/shared/salida-calendario/store";
import AccionesSalida from "./AccionesSalida.vue";
import ResultadoOperacionDialog from "./ResultadoOperacionDialog.vue";
import { anunciarEnPantalla } from "@/shared/chat/integracion";

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const calendario = useCalendarioSalidasStore();

/** `/salidas`: la lista; `/salidas/calendario` (el «Tablero» del menú): el calendario, con los mismos controles. */
type Vista = "lista" | "calendario";
const vista = computed<Vista>(() => (route.name === "salidas-calendario" ? "calendario" : "lista"));

/** Página de la lista; lo demás del filtro sale de los controles del calendario. */
const pagina = ref(1);
const porPagina = ref(25);
/** Fecha vaciada en el selector de la lista: las salidas de cualquier día. El calendario siempre tiene una. */
const sinFecha = ref(false);
watch(vista, (v) => v === "calendario" && (sinFecha.value = false));
/**
 * Lo mismo que muestra el calendario: su día, empresas, hora y la ruta fijada
 * en la leyenda, sin anuladas. Sin fecha, las próximas (en curso y
 * programadas) de cualquier día, de la más cercana a la más lejana.
 */
const filtro = computed<FiltroSalidas>(() => {
  if (sinFecha.value) return { ...filtroInicial(), empresas: calendario.empresaIds, ruta: calendario.fijada, pagina: pagina.value, porPagina: porPagina.value };
  const dias = calendario.columnas;
  return {
    ...filtroInicial(),
    estados: [...ESTADOS_CALENDARIO],
    empresas: calendario.empresaIds,
    ruta: calendario.fijada,
    desde: dias[0] ?? null,
    hasta: dias[dias.length - 1] ?? null,
    hora: calendario.hora,
    orden: "fecha",
    direccion: "asc",
    pagina: pagina.value,
    porPagina: porPagina.value,
  };
});
const datos = shallowRef<PaginaSalidas | null>(null);
const opciones = shallowRef<OpcionesSalidas | null>(null);
const cargando = ref(false);
const error = ref("");
const resultado = shallowRef<ResultadoOperacion | null>(null);
/** La que muestra «Ver croquis y resumen» del menú; también llega por `?ver=id` (enlaces del chat). */
const verSalida = ref<Pick<SalidaFila, "id"> | null>(null);
watch(
  () => Number(route.query.ver),
  (id) => {
    if (Number.isInteger(id) && id > 0) verSalida.value = { id };
  },
  { immediate: true },
);
// Al cerrarla, el enlace deja de pedirla.
watch(verSalida, (v) => !v && route.query.ver && void router.replace({ query: { ...route.query, ver: undefined } }));
// Con el chat encima, la salida abierta se ofrece para adjuntar.
anunciarEnPantalla(() => {
  const v = verSalida.value;
  if (!v) return [];
  const fila = "ruta" in v ? (v as SalidaFila) : datos.value?.items.find((s) => s.id === v.id);
  return [{ tipo: "Salida", id: v.id, etiqueta: fila ? `${fila.ruta.nombre} · ${new Date(fila.fecha).toLocaleString("es-GT", { dateStyle: "short", timeStyle: "short" })}` : `Salida ${v.id}` }];
});
/** «Más acciones» de cada fila y de cada salida del calendario (ver, editar, anular, pausar la venta, traslado…). */
const acciones = ref<InstanceType<typeof AccionesSalida> | null>(null);

const fechaHora = (iso: string) => new Intl.DateTimeFormat("es-GT", { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const ocupacion = (s: SalidaFila) => (s.capacidad ? `${s.vendidos} / ${s.capacidad}` : String(s.vendidos));

/** Tras editar, anular, eliminar o pausar la venta de una salida. */
function alCambiar() {
  void cargar();
  void calendario.cargar();
}

function alPaginar(e: { page: number; rows: number }) {
  pagina.value = e.rows === porPagina.value ? e.page + 1 : 1;
  porPagina.value = e.rows;
}

// Cualquier cambio de filtro (salvo la página) vuelve a la primera página.
watch(
  () => aQuery({ ...filtro.value, pagina: 1 }),
  () => (pagina.value = 1),
);

// —— Calendario: eliminar varias ——
/** Pide confirmación y elimina las seleccionadas; las que no se pudieron (con boletos, ya salieron) se listan. */
function confirmarEliminar() {
  const ids = [...calendario.seleccion];
  if (!ids.length) return;
  confirm.require({
    header: "Eliminar salidas",
    message: `${ids.length === 1 ? "Se eliminará 1 salida" : `Se eliminarán ${ids.length} salidas`}. Las que tengan boletos o asientos apartados no se eliminan. No se puede deshacer. ¿Continuar?`,
    acceptProps: { label: "Eliminar", severity: "danger" },
    rejectProps: { label: "Volver", severity: "secondary", outlined: true },
    accept: () => void eliminar(ids),
  });
}

async function eliminar(ids: number[]) {
  try {
    const r = await eliminarSalidas(ids);
    const { texto, severidad } = resumen(r, "eliminar");
    notify[severidad](texto);
    if (r.omitidas.length) resultado.value = r;
    calendario.salirDeSeleccion();
  } catch (e) {
    notify.error(e instanceof Error ? e.message : "No se pudieron eliminar las salidas.");
  }
  await calendario.cargar();
}

let pedido = 0;
async function cargar() {
  const n = ++pedido;
  cargando.value = true;
  error.value = "";
  try {
    const r = await fetchSalidas(aQuery(filtro.value));
    if (n === pedido) datos.value = r;
  } catch (e) {
    if (n === pedido) error.value = e instanceof HttpError && e.status === 403 ? "No tiene permiso para ver las salidas (salida.ver)." : e instanceof Error ? e.message : String(e);
  } finally {
    if (n === pedido) cargando.value = false;
  }
}
// La lista se pide mientras se ve (y al volver a ella); los días los pone el calendario al montarse.
watch(
  () => (vista.value === "lista" && (sinFecha.value || filtro.value.desde) ? aQuery(filtro.value) : null),
  (q) => q && void cargar(),
  { immediate: true },
);

onMounted(async () => {
  opciones.value = await fetchOpciones().catch(() => null);
});
</script>

<style scoped>
/* Los títulos de las columnas, más marcados (como en la venta y los boletos). */
:deep(.p-datatable-thead > tr > th),
:deep(.p-datatable-column-title) {
  color: var(--p-surface-700);
  font-weight: 600;
}
</style>
