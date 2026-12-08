<!--
  Programador de tareas (ADR-044, ADR-081). Reemplaza a /configuracion/programador.

  - Tareas: el latido y el plan de cada una, con «Ejecutar ahora», pausar o
    reanudar, detener (pausa y quita de la cola lo que espera), ajustes
    (frecuencia, hora, tolerancia, parámetros) e historial de corridas.
  - Colas: mensajes por cola y fallidos (reintentar o descartar).
  - Comandos: los de consola del tema y los del servidor.

  Todo pide `config.editar` (lo decide el backend). Se actualiza cada 15 s.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <Tag v-if="cuenta.detenidas" :value="`${cuenta.detenidas} detenida${cuenta.detenidas === 1 ? '' : 's'}`" severity="danger" />
      <Tag v-if="cuenta.pausadas" :value="`${cuenta.pausadas} pausada${cuenta.pausadas === 1 ? '' : 's'}`" severity="contrast" />
      <Tag v-if="cuenta.corriendo" :value="`${cuenta.corriendo} corriendo`" severity="info" />
      <Tag v-if="cuenta.ajustadas" :value="`${cuenta.ajustadas} con ajustes`" severity="secondary" />
      <Tag v-if="estado && !cuenta.detenidas && !sinCorrer" value="Todas al día" severity="success" />
      <span v-if="actualizado" class="text-sm text-muted-color">Actualizado {{ hora(actualizado) }}</span>
      <Button class="ml-auto" severity="secondary" text size="small" :loading="cargando" aria-label="Actualizar" v-tooltip.left="'Actualizar'" @click="cargar(false)">
        <template #icon><icon name="refresh" /></template>
      </Button>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-if="sinCorrer" severity="warn" :closable="false">Ninguna tarea ha corrido todavía. Revise que estén arriba los contenedores <code>programador</code> y <code>worker</code>.</Message>
    <Message v-if="estado?.fallidos" severity="warn" :closable="false">
      {{ estado.fallidos }} trabajo{{ estado.fallidos === 1 ? "" : "s" }} en segundo plano agot{{ estado.fallidos === 1 ? "ó" : "aron" }} sus reintentos.
      <a href="#" @click.prevent="pestana = 'colas'">Ver en «Colas»</a>.
    </Message>

    <Tabs v-model:value="pestana">
      <TabList>
        <Tab value="tareas">Tareas <Badge v-if="estado" :value="estado.tareas.length" severity="secondary" class="ml-1" /></Tab>
        <Tab value="colas">Colas <Badge v-if="estado?.fallidos" :value="estado.fallidos" severity="warn" class="ml-1" /></Tab>
        <Tab value="comandos">Comandos</Tab>
      </TabList>
      <TabPanels class="!px-0">
        <TabPanel value="tareas">
          <div class="mb-3 flex flex-wrap items-center gap-3">
            <IconField class="min-w-0 flex-1">
              <InputIcon><icon name="search" /></InputIcon>
              <InputText v-model="filtro" placeholder="Buscar tarea" aria-label="Buscar tarea" fluid />
            </IconField>
            <label class="flex items-center gap-2 text-sm"><ToggleSwitch v-model="soloProblemas" /> Solo con problemas o pausadas</label>
          </div>
          <Skeleton v-if="cargando && !estado" height="16rem" />
          <p v-else-if="estado && !visibles.length" class="text-sm text-muted-color">Ninguna tarea coincide.</p>
          <ul v-if="estado" class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="t in visibles" :key="t.codigo" class="tarea" :class="{ pausada: !t.plan.activa }">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-2 @md:items-start">
                <div class="min-w-0 basis-full @md:flex-1 @md:basis-0">
                  <span class="block font-medium">{{ t.nombre }}</span>
                  <span class="block text-xs text-muted-color">
                    {{ t.cuando }}<template v-if="t.ajuste"> <Tag value="ajustada" severity="secondary" class="!px-1 !py-0 !text-[0.65rem]" /></template>
                    · <code>{{ t.codigo }}</code> · cola {{ t.cola }}
                  </span>
                </div>
                <Tag :value="SALUD[salud(t)].etiqueta" :severity="SALUD[salud(t)].severidad" class="!text-xs" />
                <Tag v-if="t.esperando" :value="`${t.esperando} en cola`" severity="secondary" class="!text-xs" />
                <div class="ml-auto flex flex-wrap items-center gap-1 @md:ml-0">
                  <Button label="Ejecutar ahora" size="small" severity="secondary" outlined :loading="ocupada === `${t.codigo}:ejecutar`" :disabled="ocupada !== null" @click="ejecutar(t)">
                    <template #icon><icon name="play-arrow" class="mr-1" /></template>
                  </Button>
                  <Button
                    v-if="t.plan.activa"
                    v-tooltip.top="'Pausar: el horario deja de correrla'"
                    size="small"
                    severity="secondary"
                    text
                    aria-label="Pausar"
                    :disabled="ocupada !== null"
                    @click="pausar(t, true)"
                  >
                    <template #icon><icon name="pause" /></template>
                  </Button>
                  <Button v-else v-tooltip.top="'Reanudar'" size="small" severity="success" text aria-label="Reanudar" :disabled="ocupada !== null" @click="pausar(t, false)">
                    <template #icon><icon name="play-circle-outline" /></template>
                  </Button>
                  <Button v-tooltip.top="'Detener: pausa y quita de la cola lo que espera'" size="small" severity="danger" text aria-label="Detener" :disabled="ocupada !== null" @click="detener(t)">
                    <template #icon><icon name="stop-circle-outline" /></template>
                  </Button>
                  <Button v-tooltip.top="'Ajustes'" size="small" severity="secondary" text aria-label="Ajustes" @click="editando = t">
                    <template #icon><icon name="tune" /></template>
                  </Button>
                  <Button v-tooltip.top="'Historial'" size="small" severity="secondary" text aria-label="Historial" @click="historial = t">
                    <template #icon><icon name="history" /></template>
                  </Button>
                </div>
              </div>
              <dl class="datos">
                <div>
                  <dt>Última buena</dt>
                  <dd>{{ t.ultimoExito ? fecha(t.ultimoExito) : "—" }}</dd>
                </div>
                <div>
                  <dt>Último intento</dt>
                  <dd>
                    {{ t.ultimoInicio ? fecha(t.ultimoInicio) : "—" }}<template v-if="t.resultado === 'omitida'"> (omitida: la anterior seguía)</template
                    ><template v-else-if="t.duracionMs !== null && !t.enCurso"> · {{ duracion(t.duracionMs) }}</template>
                  </dd>
                </div>
                <div>
                  <dt>Próxima</dt>
                  <dd>{{ t.plan.activa ? (proximaCorrida(t, ahora) ? `≈ ${fecha(proximaCorrida(t, ahora)!.toISOString())}` : "—") : "pausada" }}</dd>
                </div>
                <div>
                  <dt>Corridas</dt>
                  <dd>
                    {{ t.corridas }}<template v-if="t.fallosSeguidos"> · {{ t.fallosSeguidos }} fallo{{ t.fallosSeguidos === 1 ? "" : "s" }} seguido{{ t.fallosSeguidos === 1 ? "" : "s" }}</template>
                  </dd>
                </div>
              </dl>
              <p v-if="t.parametros.length" class="m-0 text-xs text-muted-color">
                <template v-for="(p, i) in t.parametros" :key="p.clave">{{ i ? " · " : "" }}{{ p.etiqueta }}: {{ t.plan.parametros[p.clave] }} {{ p.unidad }}</template>
              </p>
              <p v-if="t.resultado === 'error' && t.error" class="m-0 break-words text-sm text-red-600">{{ t.error }}</p>
              <p v-else-if="describirResumen(t.resumen)" class="m-0 break-words text-xs text-muted-color">Última corrida: {{ describirResumen(t.resumen) }}</p>
              <RouterLink v-if="CONFIGURACION_RELACIONADA[t.codigo]" :to="{ name: CONFIGURACION_RELACIONADA[t.codigo]!.ruta, query: CONFIGURACION_RELACIONADA[t.codigo]!.query }" class="self-start text-xs">
                Configurar lo que hace: {{ CONFIGURACION_RELACIONADA[t.codigo]!.etiqueta }}
              </RouterLink>
            </li>
          </ul>
        </TabPanel>
        <TabPanel value="colas">
          <ColasPanel v-if="pestana === 'colas'" @cambio="cargar(true)" />
        </TabPanel>
        <TabPanel value="comandos">
          <div v-if="pestana === 'comandos'" class="flex flex-col gap-3">
            <ComandosPanel tema="programador" @catalogo="(c) => (host = c.host)" />
            <ComandosServidor v-if="host.length" :comandos="host" />
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <TareaAjustesDialog :tarea="editando" @cerrar="editando = null" @guardada="alGuardar" />
    <TareaHistorialDialog :tarea="historial" :dias="estado?.historialDias ?? 14" @cerrar="historial = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useConfirm } from "primevue/useconfirm";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import type { ComandoServidor } from "@/core/consola/comandos";
import {
  ajustarTarea,
  CONFIGURACION_RELACIONADA,
  describirResumen,
  detenerTarea,
  duracion,
  ejecutarTarea,
  fetchProgramador,
  nuncaCorrio,
  proximaCorrida,
  salud,
  SALUD,
  type EstadoProgramador,
  type TareaProgramada,
} from "@/core/programador/tareas";
import ComandosPanel from "@/shared/consola/ComandosPanel.vue";
import ComandosServidor from "@/shared/consola/ComandosServidor.vue";
import ColasPanel from "./ColasPanel.vue";
import TareaAjustesDialog from "./TareaAjustesDialog.vue";
import TareaHistorialDialog from "./TareaHistorialDialog.vue";

const CADA_MS = 15_000;

const confirm = useConfirm();
const estado = shallowRef<EstadoProgramador | null>(null);
const cargando = ref(false);
const error = ref("");
const ocupada = ref<string | null>(null);
const actualizado = ref<Date | null>(null);
const ahora = ref(new Date());
const pestana = ref("tareas");
const filtro = ref("");
const soloProblemas = ref(false);
const editando = ref<TareaProgramada | null>(null);
const historial = ref<TareaProgramada | null>(null);
const host = ref<ComandoServidor[]>([]);

const cuenta = computed(() => {
  const tareas = estado.value?.tareas ?? [];
  return {
    detenidas: tareas.filter((t) => t.detenida).length,
    pausadas: tareas.filter((t) => !t.plan.activa).length,
    corriendo: tareas.filter((t) => t.enCurso).length,
    ajustadas: tareas.filter((t) => t.ajuste).length,
  };
});
const sinCorrer = computed(() => !!estado.value && nuncaCorrio(estado.value.tareas));
const visibles = computed(() => {
  const q = filtro.value.trim().toLowerCase();
  return (estado.value?.tareas ?? []).filter(
    (t) => (!q || t.nombre.toLowerCase().includes(q) || t.codigo.includes(q)) && (!soloProblemas.value || !["bien", "sin-correr", "en-curso"].includes(salud(t))),
  );
});

const fecha = (iso: string) => new Intl.DateTimeFormat("es-GT", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(iso));
const hora = (d: Date) => new Intl.DateTimeFormat("es-GT", { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(d);

function mensaje(causa: unknown): string {
  if (causa instanceof HttpError && causa.status === 403) return "El programador de tareas pide el permiso config.editar.";
  return causa instanceof Error ? causa.message : String(causa);
}

async function cargar(silent = true) {
  cargando.value = true;
  try {
    estado.value = await fetchProgramador(silent);
    actualizado.value = ahora.value = new Date();
    error.value = "";
  } catch (causa) {
    error.value = mensaje(causa);
  } finally {
    cargando.value = false;
  }
}

/** Reemplaza una tarea con lo que devolvió el backend, sin esperar la próxima carga. */
function reemplazar(t: TareaProgramada) {
  if (!estado.value) return;
  estado.value = { ...estado.value, tareas: estado.value.tareas.map((x) => (x.codigo === t.codigo ? t : x)) };
}

function alGuardar(t: TareaProgramada) {
  reemplazar(t);
  editando.value = null;
}

async function accion(t: TareaProgramada, clave: string, fn: () => Promise<void>) {
  ocupada.value = `${t.codigo}:${clave}`;
  try {
    await fn();
  } catch (causa) {
    notify.error(mensaje(causa));
  } finally {
    ocupada.value = null;
  }
}

function ejecutar(t: TareaProgramada) {
  void accion(t, "ejecutar", async () => {
    await ejecutarTarea(t.codigo);
    notify.success(`«${t.nombre}» quedó en la cola; el worker la corre en unos segundos${t.plan.activa ? "" : " (aunque esté pausada)"}.`);
    setTimeout(() => void cargar(), 4_000);
  });
}

function pausar(t: TareaProgramada, pausa: boolean) {
  void accion(t, "pausar", async () => {
    reemplazar(await ajustarTarea(t.codigo, { activa: !pausa }));
    notify.success(pausa ? `«${t.nombre}» pausada: el horario no la corre hasta reanudarla.` : `«${t.nombre}» reanudada.`);
  });
}

function detener(t: TareaProgramada) {
  confirm.require({
    header: `Detener «${t.nombre}»`,
    message: "Se pausa (el horario deja de correrla) y se quita de la cola lo que espera. Si ahora mismo está corriendo, esa corrida termina sola: el worker no se corta a medias. ¿Detener?",
    acceptLabel: "Detener",
    rejectLabel: "Cancelar",
    acceptProps: { severity: "danger" },
    accept: () =>
      void accion(t, "detener", async () => {
        const r = await detenerTarea(t.codigo);
        reemplazar(r);
        notify.success(`«${t.nombre}» detenida${r.quitadosDeLaCola ? `; se quitaron ${r.quitadosDeLaCola} de la cola` : ""}.`);
      }),
  });
}

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void cargar(false);
  timer = setInterval(() => {
    ahora.value = new Date();
    if (document.visibilityState === "visible" && pestana.value === "tareas" && !editando.value) void cargar();
  }, CADA_MS);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<style scoped>
.tarea {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  background: var(--p-content-background);
  border-radius: var(--p-content-border-radius, 0.75rem);
  padding: 0.875rem 1rem;
}
.tarea.pausada {
  border-left: 3px solid var(--p-surface-500);
}
.datos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem 1rem;
  margin: 0;
  font-size: 0.875rem;
}
.datos dt {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.datos dd {
  margin: 0;
}
@container (min-width: 48rem) {
  .datos {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
