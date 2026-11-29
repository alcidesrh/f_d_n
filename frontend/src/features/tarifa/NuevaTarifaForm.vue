<!--
  Alta de una tarifa desde el mapa, dentro del diálogo del trayecto: el origen
  y el destino son los del trayecto y no se cambian; el usuario lo pone el
  backend con la sesión. Validación y cuerpo en `core/tarifa/edicion.ts`.
-->
<template>
  <form class="nueva-tarifa" aria-label="Nueva tarifa" novalidate @submit.prevent="guardar">
    <p class="m-0 text-sm font-semibold">Nueva tarifa</p>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
      <label class="campo">
        <span>Origen</span>
        <InputText :model-value="trayecto.origen" size="small" disabled fluid />
      </label>
      <label class="campo">
        <span>Destino</span>
        <InputText :model-value="trayecto.destino" size="small" disabled fluid />
      </label>
      <label class="campo">
        <span>Nombre</span>
        <InputText v-model="form.nombre" maxlength="255" size="small" :invalid="!!errores.nombre" fluid />
        <small v-if="errores.nombre" class="text-red-600">{{ errores.nombre }}</small>
      </label>
      <label class="campo">
        <span>Empresa</span>
        <Select v-model="form.empresaId" :options="empresas" option-label="nombre" option-value="id" :placeholder="sinEmpresa ? 'Todas las empresas' : 'Elija la empresa'" :show-clear="sinEmpresa" size="small" :invalid="!!errores.empresaId" fluid />
        <small v-if="errores.empresaId" class="text-red-600">{{ errores.empresaId }}</small>
      </label>
      <label class="campo">
        <span>Clase de asiento</span>
        <Select v-model="form.clase" :options="CLASES_ASIENTO" option-label="label" option-value="value" size="small" :invalid="!!errores.clase" fluid />
        <small v-if="errores.clase" class="text-red-600">{{ errores.clase }}</small>
      </label>
      <label class="campo">
        <span>Clase de bus</span>
        <Select v-model="form.busClaseId" :options="busClases" option-label="label" option-value="id" placeholder="Cualquiera" show-clear size="small" fluid />
      </label>
      <label class="campo">
        <span>Bus</span>
        <Select v-model="form.busId" :options="buses" option-label="label" option-value="id" placeholder="Cualquiera" :filter="buses.length > 8" show-clear size="small" fluid />
      </label>
      <div class="campo">
        <span id="nueva-tarifa-horario">Horario</span>
        <div class="flex items-center gap-2" role="group" aria-labelledby="nueva-tarifa-horario">
          <InputText v-model="horaDesde" type="time" size="small" class="min-w-0 flex-1 tabular-nums" aria-label="Hora desde" :invalid="!!errores.horaDesde" />
          <span aria-hidden="true">–</span>
          <InputText v-model="horaHasta" type="time" size="small" class="min-w-0 flex-1 tabular-nums" aria-label="Hora hasta" :invalid="!!errores.horaHasta" />
        </div>
        <small v-if="errores.horaDesde || errores.horaHasta" class="text-red-600">{{ errores.horaDesde ?? errores.horaHasta }}</small>
      </div>
      <label class="campo">
        <span>Precio</span>
        <InputNumber v-model="form.precio" mode="currency" currency="GTQ" locale="es-GT" :min="0" :max="100000" size="small" :invalid="!!errores.precio" fluid />
        <small v-if="errores.precio" class="text-red-600">{{ errores.precio }}</small>
      </label>
      <label class="campo">
        <span>Vigente desde</span>
        <DatePicker v-model="form.vigenteDesde" show-time hour-format="24" date-format="dd/mm/yy" size="small" :invalid="!!errores.vigenteDesde" fluid />
        <small v-if="errores.vigenteDesde" class="text-red-600">{{ errores.vigenteDesde }}</small>
      </label>
    </div>
    <Message v-if="error" severity="error" size="small" :closable="false">{{ error }}</Message>
    <div class="flex flex-wrap justify-end gap-2">
      <Button type="button" label="Cancelar" severity="secondary" text size="small" @click="emit('cancelar')" />
      <Button type="submit" label="Guardar tarifa" size="small" :loading="guardando" />
    </div>
  </form>
</template>

<script setup lang="ts">
import { crearTarifa } from "@/core/tarifa/api";
import { CLASES_ASIENTO, altaDeTarifa, erroresNuevaTarifa, nuevaTarifa, type ErroresTarifa } from "@/core/tarifa/edicion";
import type { EmpresaMapa } from "@/core/tarifa/mapa";
import { notify } from "@/core/notify";

export interface OpcionCatalogo {
  id: number;
  label: string;
}

const props = defineProps<{
  trayecto: { id: number; origen: string; destino: string };
  empresas: EmpresaMapa[];
  /** Puede crear tarifas para todas las empresas (sin empresa). */
  sinEmpresa: boolean;
  busClases: OpcionCatalogo[];
  buses: OpcionCatalogo[];
}>();
const emit = defineEmits<{ creada: []; cancelar: [] }>();

const unica = !props.sinEmpresa && props.empresas.length === 1 ? props.empresas[0]!.id : null;
const form = ref(nuevaTarifa(props.trayecto, new Date(), unica));
// `<input type="time">` da "" al vaciarlo; el formulario guarda null.
const horaDesde = computed({ get: () => form.value.horaDesde ?? "", set: (v: string) => (form.value.horaDesde = v || null) });
const horaHasta = computed({ get: () => form.value.horaHasta ?? "", set: (v: string) => (form.value.horaHasta = v || null) });

const intentado = ref(false);
const errores = computed<ErroresTarifa>(() => (intentado.value ? erroresNuevaTarifa(form.value, props.sinEmpresa) : {}));
const guardando = ref(false);
const error = ref("");

async function guardar() {
  intentado.value = true;
  error.value = "";
  if (Object.keys(errores.value).length > 0) return;
  guardando.value = true;
  try {
    await crearTarifa(altaDeTarifa(form.value, props.trayecto.id));
    notify.success("Tarifa creada");
    emit("creada");
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    guardando.value = false;
  }
}
</script>

<style scoped>
.nueva-tarifa {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 1px solid var(--p-surface-200);
  border-radius: var(--p-border-radius-md);
  background: var(--p-surface-50);
}
</style>
