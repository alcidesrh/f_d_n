<!--
  Las tarifas de un trayecto, desde su indicador en el mapa. Casillas por
  empresa (las comparte con los números del mapa: `v-model:desmarcadas`),
  cada fila editable en línea (cada campo se guarda al cambiarlo), su detalle
  y borrar al final; «+» abre el alta con el origen y el destino fijos. Tras
  cada cambio avisa (`cambio`) y la página vuelve a leer las tarifas. Sin
  permiso de edición, la lista es solo de lectura. Reglas en `core/tarifa/`.
-->
<template>
  <Dialog :visible="trayecto !== null" modal class="w-[min(64rem,96vw)]" @update:visible="!$event && emit('cerrar')" @show="alAbrir" @after-hide="alta = false">
    <template #header>
      <div v-if="trayecto" class="flex min-w-0 flex-col">
        <span class="p-dialog-title truncate">{{ trayecto.origen }} → {{ trayecto.destino }}</span>
        <span class="text-xs text-muted-color" aria-live="polite">{{ resumen }}</span>
      </div>
    </template>

    <div v-if="trayecto" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div v-if="empresas.length > 1" class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm" role="group" aria-label="Empresas">
          <label v-for="e in empresas" :key="e.id" class="flex cursor-pointer items-center gap-2" :for="`tarifas-empresa-${e.id}`">
            <Checkbox :model-value="!desmarcadas.includes(e.id)" binary :input-id="`tarifas-empresa-${e.id}`" @update:model-value="marcar(e.id, $event)" />
            <span>{{ e.nombre }}</span>
          </label>
        </div>
        <Button v-if="puedeEditar" size="small" rounded :outlined="!alta" class="tap-target ml-auto" aria-label="Nueva tarifa" v-tooltip.left="'Nueva tarifa'" :aria-expanded="alta" @click="alta = !alta">
          <template #icon><icon :name="alta ? 'close' : 'add'" class="text-inherit" /></template>
        </Button>
      </div>

      <NuevaTarifaForm v-if="alta" :trayecto="trayecto" :empresas="empresas" :sin-empresa="sinEmpresa" :bus-clases="busClases" :buses="buses" @cancelar="alta = false" @creada="alCrear" />

      <DataTable v-model:expanded-rows="expandidas" :value="visibles" data-key="id" size="small" scrollable :row-class="(t: TarifaMapa) => (guardando.has(t.id) ? 'opacity-60' : '')">
        <template #empty>
          <div class="p-4 text-center text-muted-color">{{ trayecto.tarifas.length ? "Ninguna tarifa de las empresas marcadas." : puedeEditar ? "Este trayecto no tiene tarifas. Agregue una con «+»." : "Este trayecto no tiene tarifas." }}</div>
        </template>

        <Column header="Clase de asiento" class="min-w-[6.5rem]">
          <template #body="{ data }">
            <Select v-if="puedeEditar" :model-value="valor(data, 'clase')" :options="CLASES_ASIENTO" option-label="label" option-value="value" size="small" fluid :disabled="guardando.has(data.id)" aria-label="Clase de asiento" @update:model-value="guardar(data, 'clase', $event)" />
            <span v-else>{{ data.clase }}</span>
          </template>
        </Column>
        <Column header="Clase de bus" class="min-w-[11rem]">
          <template #body="{ data }">
            <Select v-if="puedeEditar" :model-value="valor(data, 'busClaseId')" :options="opcionesBusClase" option-label="label" option-value="id" placeholder="Cualquiera" show-clear size="small" fluid :disabled="guardando.has(data.id)" aria-label="Clase de bus" @update:model-value="guardar(data, 'busClaseId', $event ?? null)" />
            <span v-else>{{ data.busClase ?? "Cualquiera" }}</span>
          </template>
        </Column>
        <Column header="Bus" class="min-w-[9rem]">
          <template #body="{ data }">
            <Select v-if="puedeEditar" :model-value="valor(data, 'busId')" :options="opcionesBus" option-label="label" option-value="id" placeholder="Cualquiera" :filter="opcionesBus.length > 8" show-clear size="small" fluid :disabled="guardando.has(data.id)" aria-label="Bus" @update:model-value="guardar(data, 'busId', $event ?? null)" />
            <span v-else>{{ data.bus ?? "Cualquiera" }}</span>
          </template>
        </Column>
        <Column header="Desde" class="min-w-[7rem]">
          <template #body="{ data }">
            <InputText v-if="puedeEditar" type="time" :model-value="valor(data, 'horaDesde') ?? ''" size="small" class="w-full tabular-nums" :disabled="guardando.has(data.id)" aria-label="Hora desde" @change="guardar(data, 'horaDesde', ($event.target as HTMLInputElement).value)" />
            <span v-else class="tabular-nums">{{ data.horaDesde ?? "…" }}</span>
          </template>
        </Column>
        <Column header="Hasta" class="min-w-[7rem]">
          <template #body="{ data }">
            <InputText v-if="puedeEditar" type="time" :model-value="valor(data, 'horaHasta') ?? ''" size="small" class="w-full tabular-nums" :disabled="guardando.has(data.id)" aria-label="Hora hasta" @change="guardar(data, 'horaHasta', ($event.target as HTMLInputElement).value)" />
            <span v-else class="tabular-nums">{{ data.horaHasta ?? "…" }}</span>
          </template>
        </Column>
        <Column header="Precio" class="min-w-[8rem]" header-class="[&>div]:justify-end">
          <template #body="{ data }">
            <InputNumber
              v-if="puedeEditar"
              :model-value="valor(data, 'precio')"
              :min="0"
              :max="100000"
              :min-fraction-digits="2"
              :max-fraction-digits="2"
              size="small"
              fluid
              input-class="text-right tabular-nums"
              :disabled="guardando.has(data.id)"
              aria-label="Precio"
              @update:model-value="precios.set(data.id, $event)"
              @blur="confirmarPrecio(data)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <span v-else class="block text-right tabular-nums">{{ data.importe ?? "—" }}</span>
          </template>
        </Column>
        <Column frozen align-frozen="right" class="w-0 whitespace-nowrap text-right">
          <template #body="{ data }">
            <Button text rounded size="small" severity="secondary" class="tap-target" :aria-label="expandidas[data.id] ? 'Ocultar el detalle' : 'Ver el detalle'" :aria-expanded="!!expandidas[data.id]" v-tooltip.left="'Detalle'" @click="alternarDetalle(data.id)">
              <template #icon><icon :name="expandidas[data.id] ? 'expand-less' : 'expand-more'" /></template>
            </Button>
            <Button v-if="puedeEliminar" text rounded size="small" severity="danger" class="tap-target" aria-label="Borrar la tarifa" v-tooltip.left="'Borrar'" :disabled="guardando.has(data.id)" @click="borrar(data)">
              <template #icon><icon name="delete-outline" color="text-inherit" /></template>
            </Button>
          </template>
        </Column>

        <template #expansion="{ data }">
          <dl class="tarifa-detalle">
            <dt>Empresa</dt>
            <dd>{{ data.empresa ?? "Todas las empresas" }}</dd>
            <dt>Nombre</dt>
            <dd>{{ data.nombre ?? "—" }}</dd>
            <dt>Vigente desde</dt>
            <dd class="tabular-nums">{{ data.vigenteDesde.replace(" ", " · ") }}</dd>
            <dt>Registró</dt>
            <dd>{{ data.usuario ?? "—" }}</dd>
          </dl>
        </template>
      </DataTable>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { useConfirm } from "primevue/useconfirm";
import { useAccesoStore } from "@/core/acceso/store";
import { idDeOpcion } from "@/core/entities/busquedaRemota";
import { getEntity } from "@/core/entities/registry";
import { notify } from "@/core/notify";
import { borrarTarifa, cambiarTarifa } from "@/core/tarifa/api";
import { CLASES_ASIENTO, cambioDeTarifa, horaDe, type CampoTarifa } from "@/core/tarifa/edicion";
import { tarifasDeEmpresas, type EmpresaMapa, type TarifaMapa, type TrayectoMapa } from "@/core/tarifa/mapa";
import NuevaTarifaForm, { type OpcionCatalogo } from "./NuevaTarifaForm.vue";

const props = defineProps<{ trayecto: TrayectoMapa | null; empresas: EmpresaMapa[] }>();
/** Ids de las empresas desmarcadas (vacío = todas marcadas). */
const desmarcadas = defineModel<number[]>("desmarcadas", { required: true });
const emit = defineEmits<{ cerrar: []; cambio: [] }>();

const acceso = useAccesoStore();
const confirm = useConfirm();
const puedeEditar = computed(() => acceso.puedeRecurso("BoletoTarifa", "editar"));
const puedeEliminar = computed(() => acceso.puedeRecurso("BoletoTarifa", "eliminar"));
const sinEmpresa = computed(() => acceso.enTodasLasEmpresas("tarifa.editar"));

const visibles = computed(() => (props.trayecto ? tarifasDeEmpresas(props.trayecto.tarifas, props.empresas, desmarcadas.value) : []));
const resumen = computed(() => {
  const total = props.trayecto?.tarifas.length ?? 0;
  const n = visibles.value.length;
  const texto = `${n} ${n === 1 ? "tarifa" : "tarifas"}`;
  return n === total ? texto : `${texto} de ${total}`;
});

function marcar(id: number, marcada: boolean) {
  const resto = desmarcadas.value.filter((x) => x !== id);
  desmarcadas.value = marcada ? resto : [...resto, id];
}

// Catálogos de las listas (clase de bus y bus), una vez -------------------------
const busClases = ref<OpcionCatalogo[]>([]);
const buses = ref<OpcionCatalogo[]>([]);
let catalogos: Promise<void> | null = null;

function alAbrir() {
  catalogos ??= Promise.all([getEntity("BusClase").loadFullList(), getEntity("Bus").loadFullList()])
    .then(([clases, todos]) => {
      busClases.value = clases.map((o) => ({ id: idDeOpcion(o), label: o.label }));
      buses.value = todos.map((o) => ({ id: idDeOpcion(o), label: o.label }));
    })
    .catch((e) => {
      catalogos = null;
      notify.error(e instanceof Error ? e.message : String(e));
    });
}

/** Lo que ya tiene alguna tarifa sigue como opción aunque no esté en el catálogo (otra empresa, inactivo). */
function conLasDeTarifas(opciones: OpcionCatalogo[], deTarifa: (t: TarifaMapa) => [number | null, string | null]): OpcionCatalogo[] {
  const ids = new Set(opciones.map((o) => o.id));
  const faltan: OpcionCatalogo[] = [];
  for (const t of props.trayecto?.tarifas ?? []) {
    const [id, label] = deTarifa(t);
    if (id !== null && !ids.has(id)) {
      ids.add(id);
      faltan.push({ id, label: label ?? `#${id}` });
    }
  }
  return faltan.length ? [...opciones, ...faltan] : opciones;
}
const opcionesBusClase = computed(() => conLasDeTarifas(busClases.value, (t) => [t.busClaseId, t.busClase]));
const opcionesBus = computed(() => conLasDeTarifas(buses.value, (t) => [t.busId, t.bus]));

// Edición en línea ------------------------------------------------------------
/** Lo elegido mientras se guarda y llegan las tarifas de nuevo: el control no vuelve al valor anterior. */
const elegidos = reactive(new Map<string, unknown>());
const guardando = reactive(new Set<number>());
/** Lo tecleado en el precio; se guarda al salir del campo (o con Enter) y ahí se descarta. */
const precios = new Map<number, number | null>();
// Llegaron las tarifas de nuevo: lo elegido ya está en ellas, salvo lo de una fila que todavía se guarda
// (la lectura que pidió otro cambio pudo salir antes que este).
watch(
  () => props.trayecto,
  () => {
    for (const clave of elegidos.keys()) if (!guardando.has(Number(clave.split(":")[0]))) elegidos.delete(clave);
  },
);

const valor = (t: TarifaMapa, campo: CampoTarifa) => {
  const clave = `${t.id}:${campo}`;
  return (elegidos.has(clave) ? elegidos.get(clave) : t[campo]) as never;
};

/** Normaliza lo del control como lo trae la tarifa (horas `HH:mm` o null) para no guardar lo que no cambió. */
const comoTarifa = (campo: CampoTarifa, v: unknown) => (campo === "horaDesde" || campo === "horaHasta" ? horaDe(v) : (v ?? null));

async function guardar(t: TarifaMapa, campo: CampoTarifa, nuevo: unknown) {
  if (comoTarifa(campo, nuevo) === comoTarifa(campo, valor(t, campo))) return;
  const cambio = cambioDeTarifa(campo, nuevo);
  if (!cambio) return void notify.error(campo === "precio" ? "Escriba un precio válido (cero o más)." : "Ese valor no es válido.");
  const clave = `${t.id}:${campo}`;
  elegidos.set(clave, comoTarifa(campo, nuevo));
  guardando.add(t.id);
  try {
    await cambiarTarifa(t.id, cambio);
    notify.success("Cambio guardado");
    emit("cambio");
  } catch (e) {
    elegidos.delete(clave);
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    guardando.delete(t.id);
  }
}

function confirmarPrecio(t: TarifaMapa) {
  // El modelo de InputNumber se fija al terminar el blur: se lee en el siguiente tick.
  void nextTick(() => {
    if (!precios.has(t.id)) return;
    const precio = precios.get(t.id) ?? null;
    precios.delete(t.id);
    void guardar(t, "precio", precio);
  });
}

// Detalle y borrar -------------------------------------------------------------
/** Filas desplegadas (DataTable con `data-key`: la clave presente = desplegada). */
const expandidas = ref<Record<number, boolean>>({});

function alternarDetalle(id: number) {
  const { [id]: abierta, ...resto } = expandidas.value;
  expandidas.value = abierta ? resto : { ...resto, [id]: true };
}

function borrar(t: TarifaMapa) {
  confirm.require({
    header: "Borrar tarifa",
    message: `¿Borrar la tarifa clase ${t.clase} de ${t.importe ?? "—"} (${t.empresa ?? "todas las empresas"})? No se puede deshacer.`,
    acceptProps: { label: "Borrar", severity: "danger" },
    rejectProps: { label: "Cancelar", severity: "secondary" },
    accept: async () => {
      guardando.add(t.id);
      try {
        await borrarTarifa(t.id);
        notify.success("Tarifa borrada");
        emit("cambio");
      } catch (e) {
        notify.error(e instanceof Error ? e.message : String(e));
      } finally {
        guardando.delete(t.id);
      }
    },
  });
}

// Alta ---------------------------------------------------------------------------
const alta = ref(false);

function alCrear() {
  alta.value = false;
  emit("cambio");
}
</script>

<style scoped>
.tarifa-detalle {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.25rem 1rem;
  margin: 0;
  padding: 0.25rem 0.5rem;
  font-size: 0.85rem;
}
.tarifa-detalle dt {
  color: var(--p-text-muted-color);
}
.tarifa-detalle dd {
  margin: 0;
}
</style>
