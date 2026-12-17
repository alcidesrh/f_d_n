<!--
  Reportar afectación (ADR-085), ruta `/piloto/reportar`: cuatro pasos, uno
  por pantalla, con botones grandes para el teléfono. 1) qué pasa (el bus,
  algo externo o los pasajeros), 2) el detalle (las partes del bus o un
  texto), 3) la urgencia y 4) el resumen para enviar. Cae sobre el bus que
  tiene asignado y la atiende logística; lo grave y lo urgente le salta en
  pantalla. Cuando la resuelven, le llega un aviso.
-->
<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-4">
    <Skeleton v-if="!datos && !error" height="10rem" />
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-else-if="!datos?.bus" severity="warn" :closable="false"
      >No tiene bus asignado. Si necesita reportar algo, escriba a logística por el chat.</Message
    >

    <template v-else-if="enviada !== null">
      <div class="flex flex-col items-center gap-3 py-8 text-center">
        <icon name="check-circle-outline" size="3rem" color="text-green-600" />
        <p class="m-0 font-semibold">Afectación enviada a logística (#{{ enviada }}).</p>
        <p class="m-0 text-sm text-muted-color">Le llegará un aviso cuando la resuelvan.</p>
        <Button label="Reportar otra" severity="secondary" @click="reiniciar" />
      </div>
    </template>

    <template v-else>
      <ol class="pasos" aria-label="Pasos">
        <li
          v-for="(nombre, i) in PASOS"
          :key="nombre"
          :class="{ 'pasos__paso--actual': i === paso, 'pasos__paso--hecho': i < paso }"
          :aria-current="i === paso ? 'step' : undefined"
        >
          <span class="pasos__num">{{ i + 1 }}</span
          ><span class="pasos__nombre">{{ nombre }}</span>
        </li>
      </ol>

      <!-- 1. Tipo -->
      <fieldset v-if="paso === 0" class="grupo">
        <legend class="grupo__titulo">¿Qué tipo de afectación es?</legend>
        <label
          v-for="t in TIPOS"
          :key="t.valor"
          class="opcion tap-target"
          :class="{ 'opcion--elegida': b.tipo === t.valor }"
        >
          <RadioButton v-model="b.tipo" :value="t.valor" name="tipo" />
          <icon :name="t.icono" lg />
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{{ t.etiqueta }}</span>
            <span class="block text-xs text-muted-color">{{ t.explicacion }}</span>
          </span>
        </label>
      </fieldset>

      <!-- 2. Afectación -->
      <fieldset v-else-if="paso === 1" class="grupo">
        <template v-if="b.tipo === 'bus'">
          <legend class="grupo__titulo">
            ¿Qué partes del bus {{ datos.bus.codigo }} están afectadas?
          </legend>
          <div class="partes">
            <label
              v-for="p in datos.partes"
              :key="p"
              class="opcion opcion--chica tap-target"
              :class="{ 'opcion--elegida': b.partes.includes(p) }"
            >
              <Checkbox v-model="b.partes" :value="p" name="partes" />
              <span>{{ p }}</span>
            </label>
          </div>
          <label for="detalle" class="mt-2 text-sm font-medium"
            >Detalle {{ b.partes.includes('Otra') ? '' : '(opcional)' }}</label
          >
        </template>
        <template v-else>
          <legend class="grupo__titulo">Afectación:</legend>
        </template>
        <Textarea
          id="detalle"
          v-model="b.descripcion"
          rows="5"
          auto-resize
          fluid
          :maxlength="MAX_DETALLE"
          :placeholder="b.tipo === 'bus' ? 'Qué nota, desde cuándo…' : 'Qué pasa y dónde está…'"
        />
      </fieldset>

      <!-- 3. Urgencia -->
      <fieldset v-else-if="paso === 2" class="grupo">
        <legend class="grupo__titulo">¿Qué tan urgente es?</legend>
        <label
          v-for="u in URGENCIAS"
          :key="u.valor"
          class="opcion tap-target"
          :class="{ 'opcion--elegida': b.urgencia === u.valor, [`opcion--${u.valor}`]: true }"
        >
          <RadioButton v-model="b.urgencia" :value="u.valor" name="urgencia" />
          <span class="min-w-0 flex-1">
            <span class="block font-medium">{{ u.etiqueta }}</span>
            <span class="block text-xs text-muted-color">{{ u.explicacion }}</span>
          </span>
        </label>
      </fieldset>

      <!-- 4. Resumen -->
      <section v-else class="grupo">
        <h2 class="grupo__titulo">Revise y envíe</h2>
        <dl class="resumen">
          <dt>Bus</dt>
          <dd>
            {{ datos.bus.codigo
            }}<template v-if="datos.bus.matricula"> · {{ datos.bus.matricula }}</template>
          </dd>
          <dt>Tipo</dt>
          <dd>{{ etiquetaTipo(b.tipo) }}</dd>
          <template v-if="b.tipo === 'bus'">
            <dt>Partes</dt>
            <dd>{{ b.partes.join(', ') }}</dd>
          </template>
          <template v-if="b.descripcion.trim()">
            <dt>Afectación</dt>
            <dd class="whitespace-pre-line">{{ b.descripcion.trim() }}</dd>
          </template>
          <dt>Urgencia</dt>
          <dd>{{ etiquetaUrgencia(b.urgencia) }}</dd>
        </dl>
      </section>

      <p v-if="intentoSeguir && falta" class="m-0 text-sm text-red-600" role="alert">{{ falta }}</p>

      <div class="flex gap-2">
        <Button
          v-if="paso > 0"
          label="Atrás"
          severity="secondary"
          outlined
          class="flex-1"
          :disabled="enviando"
          @click="atras"
        />
        <Button
          v-if="paso < PASOS.length - 1"
          label="Siguiente"
          class="flex-1"
          @click="siguiente"
        />
        <Button v-else label="Enviar" class="flex-1" :loading="enviando" @click="enviar">
          <template #icon><icon name="send-outline" class="mr-1" /></template>
        </Button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { fetchParaReportarPiloto, reportarAfectacionPiloto } from '@/core/piloto/api'
import {
  cuerpo,
  etiquetaTipo,
  etiquetaUrgencia,
  faltaEnPaso,
  MAX_DETALLE,
  PASOS,
  TIPOS,
  URGENCIAS,
  vacio,
} from '@/core/piloto/reporte'
import type { ParaReportarPiloto } from '@/core/piloto/tipos'
import { notify } from '@/core/notify'

const datos = ref<ParaReportarPiloto | null>(null)
const error = ref<string | null>(null)
const b = reactive(vacio())
const paso = ref(0)
const intentoSeguir = ref(false)
const enviando = ref(false)
const enviada = ref<number | null>(null)
const falta = computed(() => faltaEnPaso(paso.value, b))

async function cargar() {
  try {
    datos.value = await fetchParaReportarPiloto()
    error.value = null
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}
void cargar()

// Al cambiar de tipo, el detalle del otro ya no aplica.
watch(
  () => b.tipo,
  () => {
    b.partes = []
  },
)

function siguiente() {
  intentoSeguir.value = true
  if (falta.value) return
  intentoSeguir.value = false
  paso.value++
}

function atras() {
  intentoSeguir.value = false
  paso.value--
}

async function enviar() {
  intentoSeguir.value = true
  if (falta.value || enviando.value) return
  enviando.value = true
  try {
    enviada.value = (await reportarAfectacionPiloto(cuerpo(b))).id
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e))
  } finally {
    enviando.value = false
  }
}

function reiniciar() {
  Object.assign(b, vacio())
  paso.value = 0
  intentoSeguir.value = false
  enviada.value = null
  void cargar()
}
</script>

<style scoped>
.pasos {
  display: flex;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pasos li {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.375rem;
  padding-bottom: 0.375rem;
  border-bottom: 3px solid var(--p-content-border-color);
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
}
.pasos__num {
  display: inline-grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: var(--p-content-border-color);
  font-weight: 600;
}
.pasos__paso--hecho,
.pasos__paso--actual {
  border-color: var(--p-primary-color);
  color: var(--p-text-color);
}
.pasos__paso--actual .pasos__num,
.pasos__paso--hecho .pasos__num {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
@media (max-width: 30rem) {
  .pasos li:not(.pasos__paso--actual) .pasos__nombre {
    display: none;
  }
}
.grupo {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  border: 0;
}
.grupo__titulo {
  margin: 0 0 0.25rem;
  padding: 0;
  font-size: 1.05rem;
  font-weight: 600;
}
.opcion {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius);
  background: var(--p-content-background);
  cursor: pointer;
}
.opcion--chica {
  padding: 0.625rem 0.75rem;
  gap: 0.5rem;
}
.opcion--elegida {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 1px var(--p-primary-color);
}
.opcion--grave.opcion--elegida {
  border-color: var(--c-warning);
  box-shadow: 0 0 0 1px var(--c-warning);
}
.opcion--urgente.opcion--elegida {
  border-color: var(--c-danger);
  box-shadow: 0 0 0 1px var(--c-danger);
}
.partes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  gap: 0.5rem;
}
.resumen {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.375rem 1rem;
  margin: 0;
}
.resumen dt {
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}
.resumen dd {
  margin: 0;
}
</style>
