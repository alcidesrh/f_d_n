<!--
  Ajustes de una tarea del programador (ADR-081): si corre, cada cuánto, a
  qué hora (el ancla del horario), cuánto aguanta sin correr antes de darla
  por detenida y sus parámetros. Lo vacío es lo del catálogo; «Restablecer»
  vuelve todo al catálogo. El programador rehace su horario en segundos.
-->
<template>
  <Dialog :visible="tarea !== null" modal :header="tarea ? `Ajustes: ${tarea.nombre}` : ''" :style="{ width: 'min(38rem, 96vw)' }" @update:visible="(v) => !v && emit('cerrar')">
    <form v-if="tarea" id="tarea-ajustes" class="flex flex-col gap-4" @submit.prevent="guardar">
      <label class="flex items-center gap-3">
        <ToggleSwitch v-model="activa" input-id="tarea-activa" />
        <span>
          <span class="block font-medium">{{ activa ? "Activa: corre según su horario" : "Pausada: el horario no la corre" }}</span>
          <span class="text-xs text-muted-color">Pausada, «Ejecutar ahora» la sigue corriendo a mano.</span>
        </span>
      </label>

      <fieldset class="campo">
        <legend>Frecuencia</legend>
        <div class="flex gap-2">
          <InputNumber v-model="frecuencia.cantidad" :min="1" :max="1440" show-buttons button-layout="horizontal" :use-grouping="false" input-class="w-16 text-center" aria-label="Cantidad" />
          <Select v-model="frecuencia.unidad" :options="UNIDADES" option-label="plural" option-value="value" aria-label="Unidad" />
        </div>
        <small class="text-muted-color">Catálogo: {{ tarea.catalogo.cuando }}.</small>
      </fieldset>

      <fieldset class="campo">
        <legend>Hora (ancla)</legend>
        <div class="flex items-center gap-2">
          <InputText v-model="hora" type="time" aria-label="Hora" class="w-32" />
          <Button v-if="hora" label="Sin hora" text size="small" severity="secondary" @click="hora = ''" />
        </div>
        <small class="text-muted-color">
          Una diaria corre a esta hora; una de intervalo cuenta desde ella («cada 6 horas desde las 00:30»). Vacía: {{ tarea.catalogo.hora ? `la del catálogo (${tarea.catalogo.hora})` : "cuenta desde que arranca el programador" }}.
        </small>
      </fieldset>

      <fieldset class="campo">
        <legend>Tolerancia</legend>
        <div class="flex gap-2">
          <InputNumber v-model="tolerancia.cantidad" :min="1" :max="1440" show-buttons button-layout="horizontal" :use-grouping="false" input-class="w-16 text-center" aria-label="Cantidad" />
          <Select v-model="tolerancia.unidad" :options="UNIDADES" option-label="plural" option-value="value" aria-label="Unidad" />
        </div>
        <small class="text-muted-color">Sin una corrida buena en este lapso, el tablero avisa que está detenida. Catálogo: {{ intervaloLegible(tarea.catalogo.tolerancia) }}.</small>
      </fieldset>

      <fieldset v-for="p in tarea.parametros" :key="p.clave" class="campo">
        <legend>{{ p.etiqueta }}</legend>
        <div class="flex items-center gap-2">
          <InputNumber v-model="parametros[p.clave]" :min="p.minimo" :max="p.maximo" :use-grouping="false" input-class="w-24" :aria-label="p.etiqueta" />
          <span class="text-sm">{{ p.unidad }}</span>
        </div>
        <small class="text-muted-color">{{ p.ayuda }} De {{ p.minimo }} a {{ p.maximo }}; catálogo: {{ p.defecto }}.</small>
      </fieldset>

      <Message v-if="invalido" severity="warn" :closable="false">{{ invalido }}</Message>
      <p v-if="tarea.ajuste?.cambiadoPor" class="m-0 text-xs text-muted-color">Último cambio: {{ tarea.ajuste.cambiadoPor }}, {{ fechaCorta(tarea.ajuste.cambiadoEn) }}.</p>
    </form>
    <template #footer>
      <Button v-if="tarea?.ajuste" label="Restablecer al catálogo" severity="secondary" text :loading="restableciendo" @click="restablecer" />
      <Button label="Cancelar" severity="secondary" text @click="emit('cerrar')" />
      <Button type="submit" form="tarea-ajustes" label="Guardar" :loading="guardando" :disabled="!!invalido" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { notify } from "@/core/notify";
import {
  ajustarTarea,
  escribirIntervalo,
  intervaloLegible,
  leerIntervalo,
  restablecerTarea,
  UNIDADES,
  validarPlan,
  type Intervalo,
  type TareaProgramada,
} from "@/core/programador/tareas";
import { fechaCorta } from "@/core/sistema/api";

const props = defineProps<{ tarea: TareaProgramada | null }>();
const emit = defineEmits<{ cerrar: []; guardada: [tarea: TareaProgramada] }>();

const activa = ref(true);
const frecuencia = reactive<Intervalo>({ cantidad: 1, unidad: "minute" });
const tolerancia = reactive<Intervalo>({ cantidad: 15, unidad: "minute" });
const hora = ref("");
const parametros = reactive<Record<string, number | null>>({});
const guardando = ref(false);
const restableciendo = ref(false);

watch(
  () => props.tarea,
  (t) => {
    if (!t) return;
    activa.value = t.plan.activa;
    Object.assign(frecuencia, leerIntervalo(t.plan.frecuencia) ?? { cantidad: 1, unidad: "minute" });
    Object.assign(tolerancia, leerIntervalo(t.plan.tolerancia) ?? { cantidad: 15, unidad: "minute" });
    hora.value = t.plan.hora ?? "";
    for (const k of Object.keys(parametros)) delete parametros[k];
    for (const p of t.parametros) parametros[p.clave] = t.plan.parametros[p.clave] ?? p.defecto;
  },
  { immediate: true },
);

const invalido = computed(() => validarPlan(frecuencia, tolerancia, hora.value || null));

/** Lo igual al catálogo va como null: así la tarea sigue al catálogo si este cambia. */
function cambio() {
  const t = props.tarea!;
  const f = escribirIntervalo(frecuencia);
  const tol = escribirIntervalo(tolerancia);
  return {
    activa: activa.value,
    frecuencia: f === t.catalogo.frecuencia ? null : f,
    tolerancia: tol === t.catalogo.tolerancia ? null : tol,
    hora: !hora.value || hora.value === t.catalogo.hora ? null : hora.value,
    parametros: Object.fromEntries(t.parametros.map((p) => [p.clave, parametros[p.clave] === p.defecto ? null : parametros[p.clave] ?? null])),
  };
}

async function guardar() {
  if (!props.tarea || invalido.value) return;
  guardando.value = true;
  try {
    const t = await ajustarTarea(props.tarea.codigo, cambio());
    notify.success(`«${t.nombre}»: ${t.plan.activa ? t.cuando : "pausada"}. El programador toma el cambio en unos segundos.`);
    emit("guardada", t);
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    guardando.value = false;
  }
}

async function restablecer() {
  if (!props.tarea) return;
  restableciendo.value = true;
  try {
    const t = await restablecerTarea(props.tarea.codigo);
    notify.success(`«${t.nombre}» vuelve al catálogo: ${t.cuando}.`);
    emit("guardada", t);
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    restableciendo.value = false;
  }
}
</script>

<style scoped>
.campo {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  margin: 0;
  padding: 0;
  border: 0;
}
.campo legend {
  margin-bottom: 0.25rem;
  font-weight: 500;
  font-size: 0.875rem;
}
</style>
