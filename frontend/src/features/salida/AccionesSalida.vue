<!--
  Menú «Más acciones» de una salida con sus diálogos: reportar por chat,
  bitácora, chequear boletos, pausar o reanudar la venta (ADR-080), cambiar
  bus y pasar pasajeros (ADR-079), manifiestos y editar, anular o eliminar
  (con propagación). Lo usan el listado de salidas y la venta (`/venta`).

  `abrir(evento, salida)`: con la fila del listado, o con el id (la pide al
  backend; así la venta, que tiene otro resumen, ofrece lo mismo). Las
  opciones de la gestión (permisos, buses para editar) se piden una vez si
  no llegan por `opciones`. Emite `cambio` tras lo que modifica la salida.
  Con `conVer`, la salida que muestra «Ver croquis y resumen» es
  `v-model:ver`: la pantalla puede abrirla (un enlace) o saber cuál está a
  la vista; si no lo enlaza, queda aquí.
-->
<template>
  <Menu ref="menu" :model="items" popup>
    <template #item="{ item, props: enlace }">
      <a v-bind="enlace.action" class="flex items-center gap-2" :class="item.clase">
        <icon :name="String(item.iconName)" size="1.1rem" class="text-inherit" />
        <span>{{ item.label }}</span>
      </a>
    </template>
  </Menu>
  <VerSalidaDialog v-if="conVer" :salida="ver" @cerrar="ver = null" />
  <BitacoraDialog v-if="bitacora !== null" :visible="true" tipo="salida" :id="bitacora" @update:visible="(v: boolean) => !v && (bitacora = null)" />
  <EnviarPorChatDialog :visible="!!reportar" :referencias="reportar ? [{ tipo: 'Salida', id: reportar.id }] : []" @update:visible="(v: boolean) => !v && (reportar = null)" />
  <EditarSalidaDialog v-if="opcionesEfectivas" :salida="operacion === 'editar' ? seleccion : null" :opciones="opcionesEfectivas" @cerrar="seleccion = null" @hecho="alTerminar" />
  <ConfirmarOperacionDialog :salida="operacion !== 'editar' ? seleccion : null" :operacion="operacion === 'eliminar' ? 'eliminar' : 'anular'" @cerrar="seleccion = null" @hecho="alTerminar" />
  <ResultadoOperacionDialog :resultado="resultado" :operacion="operacion" @cerrar="resultado = null" />
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import type { MenuItem } from "primevue/menuitem";
import { fetchFila, fetchOpciones, pausarVenta } from "@/core/salida/api";
import { resumen, type Operacion } from "@/core/salida/resultado";
import type { OpcionesSalidas, ResultadoOperacion, SalidaFila } from "@/core/salida/types";
import { notify } from "@/core/notify";
import BitacoraDialog from "@/shared/bitacora/BitacoraDialog.vue";
import EnviarPorChatDialog from "@/shared/chat/EnviarPorChatDialog.vue";
import ConfirmarOperacionDialog from "./ConfirmarOperacionDialog.vue";
import EditarSalidaDialog from "./EditarSalidaDialog.vue";
import ResultadoOperacionDialog from "./ResultadoOperacionDialog.vue";
import VerSalidaDialog from "./VerSalidaDialog.vue";
import { abrirManifiesto, MANIFIESTOS } from "./manifiesto";

const props = withDefaults(
  defineProps<{
    /** Las de la página, si ya las tiene; si no, se piden al abrir el primer menú. */
    opciones?: OpcionesSalidas | null;
    /** Agrega «Ver» al menú (donde la fila no lo tiene a la vista). */
    conVer?: boolean;
  }>(),
  { opciones: null, conVer: false },
);
const emit = defineEmits<{ cambio: [] }>();

const router = useRouter();
const menu = ref<{ toggle: (e: Event, objetivo?: unknown) => void } | null>(null);
const items = ref<MenuItem[]>([]);
const propias = shallowRef<OpcionesSalidas | null>(null);
const opcionesEfectivas = computed(() => props.opciones ?? propias.value);

const ver = defineModel<Pick<SalidaFila, "id"> | null>("ver", { default: null });
const bitacora = ref<number | null>(null);
const reportar = ref<SalidaFila | null>(null);
const seleccion = ref<SalidaFila | null>(null);
const operacion = ref<Operacion>("editar");
const resultado = shallowRef<ResultadoOperacion | null>(null);

/** Antes de salir (programada o abordando, con bus) se trasladan boletos (ADR-079) y se pausa la venta (ADR-080). */
const antesDeSalir = (s: SalidaFila) => !!opcionesEfectivas.value?.puede.editar && !!s.bus && ["programada", "abordando"].includes(s.estado);

/** Se chequean boletos (ADR-032) mientras la salida no ha terminado. */
const chequeable = (s: SalidaFila) => ["programada", "abordando", "iniciada"].includes(s.estado);

/** Editar, anular y eliminar: habilitadas según el estado de la salida y los permisos del usuario. */
function operaciones(s: SalidaFila) {
  const p = opcionesEfectivas.value?.puede;
  const programada = s.estado === "programada";
  return [
    { op: "editar" as const, icono: "edit-outline", etiqueta: "Editar", peligro: false, habilitada: !!p?.editar && programada },
    { op: "anular" as const, icono: "block", etiqueta: "Anular", peligro: false, habilitada: !!p?.anular && programada },
    { op: "eliminar" as const, icono: "delete-outline", etiqueta: "Eliminar", peligro: true, habilitada: !!p?.eliminar && (programada || s.estado === "cancelada") },
  ].filter((a) => a.habilitada);
}

function itemsDe(s: SalidaFila): MenuItem[] {
  const ops = operaciones(s);
  return [
    ...(props.conVer ? [{ label: "Ver croquis y resumen", iconName: "visibility-outline", command: () => (ver.value = s) }] : []),
    { label: "Reportar por chat", iconName: "forum-outline", command: () => (reportar.value = s) },
    { label: "Bitácora", iconName: "history", command: () => (bitacora.value = s.id) },
    ...(chequeable(s) ? [{ label: "Chequear boletos", iconName: "how-to-reg-outline", command: () => void router.push({ name: "salidas-chequeo", query: { salida: s.id } }) }] : []),
    // ADR-080: no se ofrece ni se vende en ningún canal mientras esté pausada.
    ...(antesDeSalir(s)
      ? [
          s.ventaPausada
            ? { label: "Reanudar venta", iconName: "play-circle-outline", command: () => void alternarVenta(s) }
            : { label: "Pausar venta", iconName: "pause-circle-outline", command: () => void alternarVenta(s) },
          // Traslado de boletos (ADR-079): con cualquier bus o hacia otra salida.
          { label: "Cambiar bus", iconName: "directions-bus-outline", command: () => void router.push({ name: "salida-traslado", params: { id: s.id } }) },
          { label: "Pasar pasajeros a otra salida", iconName: "swap-horiz", command: () => void router.push({ name: "salida-traslado", params: { id: s.id }, query: { modo: "salida" } }) },
        ]
      : []),
    ...MANIFIESTOS.map((m) => ({ label: m.etiqueta, iconName: "picture-as-pdf-outline", command: () => void abrirManifiesto(s.id, m.tipo) })),
    ...(ops.length ? [{ separator: true }] : []),
    ...ops.map((a) => ({ label: a.etiqueta, iconName: a.icono, clase: a.peligro ? "text-red-600" : "", command: () => abrirOperacion(a.op, s) })),
  ];
}

/** Abre el menú junto al botón que lo pidió. */
async function abrir(e: Event, salida: SalidaFila | number) {
  // Tras esperar, `currentTarget` ya no está: el menú se ancla al botón guardado.
  const objetivo = e.currentTarget;
  try {
    const [fila] = await Promise.all([typeof salida === "number" ? fetchFila(salida) : Promise.resolve(salida), props.opciones || propias.value ? null : fetchOpciones().then((o) => (propias.value = o))]);
    items.value = itemsDe(fila);
    menu.value?.toggle(e, objetivo);
  } catch (err) {
    notify.error(err instanceof Error ? err.message : String(err));
  }
}

async function alternarVenta(s: SalidaFila) {
  try {
    const r = await pausarVenta(s.id, !s.ventaPausada);
    notify.success(r.ventaPausada ? `Venta pausada: la salida #${s.id} ya no se ofrece en estaciones, agencias ni la página.` : `Venta reanudada en la salida #${s.id}.`);
    emit("cambio");
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  }
}

function abrirOperacion(op: Operacion, s: SalidaFila) {
  operacion.value = op;
  seleccion.value = s;
}

function alTerminar(r: ResultadoOperacion) {
  seleccion.value = null;
  const { texto, severidad } = resumen(r, operacion.value);
  notify[severidad](texto);
  if (r.omitidas.length) resultado.value = r;
  emit("cambio");
}

defineExpose({ abrir });
</script>
