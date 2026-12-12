<!--
  Migración y sincronización con el legado (ADR-042, ADR-056, ADR-081).

  - Estado: interruptor, último ciclo y barrido, lo que espera en cada lado,
    salidas sin traer, conexión y configuración del legado (si FDN no
    responde: permitir o bloquear), las instancias de FDN que lo leen, cada
    una con su cola (ADR-084), configuración del servidor (sin secretos).
  - Pendientes: los cambios de aquí que esperan ir al legado (reintentar o descartar).
  - Comandos: conciliar, instalar o quitar en el legado, precompras, y lo
    que se trae del legado (tarifas de encomiendas, roles y usuarios, geografía).

  Ver pide `config.editar`; actuar, `sistema.comandos` (el interruptor, `config.editar`).
-->
<template>
  <div class="@container flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <Tag v-if="estado" :value="estado.activo ? (estado.configuracion.soloTraer ? 'Encendida (solo trae)' : 'Encendida') : 'Apagada'" :severity="estado.activo ? 'success' : 'secondary'" />
      <Tag v-if="estado?.ultimoError" value="Último ciclo con error" severity="danger" />
      <span v-if="actualizado" class="text-sm text-muted-color">Actualizado {{ fechaCorta(actualizado.toISOString()) }}</span>
      <Button class="ml-auto" severity="secondary" text size="small" :loading="cargando" aria-label="Actualizar" @click="cargar(false)">
        <template #icon><icon name="refresh" /></template>
      </Button>
    </div>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-for="a in avisos" :key="a" severity="warn" :closable="false">{{ a }}</Message>
    <Skeleton v-if="cargando && !estado" height="16rem" />

    <Tabs v-if="estado" v-model:value="pestana">
      <TabList>
        <Tab value="estado">Estado</Tab>
        <Tab value="pendientes">Pendientes <Badge v-if="estado.pendientesAqui?.total" :value="estado.pendientesAqui.total" :severity="estado.pendientesAqui.conError ? 'warn' : 'secondary'" class="ml-1" /></Tab>
        <Tab value="comandos">Comandos y migración</Tab>
      </TabList>
      <TabPanels class="!px-0">
        <TabPanel value="estado">
          <div class="columnas">
            <section class="superficie flex flex-col gap-3" aria-labelledby="sinc-interruptor">
              <h2 id="sinc-interruptor" class="titulo">Interruptor y ciclo</h2>
              <label class="flex items-center gap-3">
                <ToggleSwitch :model-value="estado.activo" :disabled="cambiando || !estado.instalada" @update:model-value="interruptor" />
                <span>
                  <span class="block font-medium">{{ estado.activo ? "Encendida" : "Apagada" }}</span>
                  <span v-if="estado.cambiadoEn" class="text-xs text-muted-color">Desde {{ fechaCorta(estado.cambiadoEn) }}, por {{ estado.cambiadoPor ?? "—" }}</span>
                </span>
              </label>
              <dl class="datos">
                <div><dt>Último ciclo</dt><dd>{{ fechaCorta(estado.ultimoCicloEn) }}</dd></div>
                <div><dt>Último barrido de salidas</dt><dd>{{ fechaCorta(estado.barridoEn) }}</dd></div>
                <div><dt>Esperan ir al legado</dt><dd>{{ estado.pendientesAqui?.total ?? 0 }}<template v-if="estado.pendientesAqui?.agotados"> · {{ estado.pendientesAqui.agotados }} agotados</template></dd></div>
                <div><dt>Precompras anuladas aquí</dt><dd>{{ estado.precompras.boletos }} boletos en {{ estado.precompras.ventas }} ventas</dd></div>
              </dl>
              <p v-if="estado.ultimoError" class="m-0 break-words text-sm text-red-600">{{ estado.ultimoError }}</p>
              <p v-else-if="estado.ultimoCiclo" class="m-0 break-words text-xs text-muted-color">Último ciclo: {{ describirResumen(estado.ultimoCiclo) }}</p>
              <div class="flex flex-wrap gap-2">
                <Button label="Correr un ciclo ahora" size="small" :loading="corriendo === 'ciclo'" :disabled="corriendo !== null || !estado.activo" @click="correr('ciclo')">
                  <template #icon><icon name="sync" class="mr-1" /></template>
                </Button>
                <Button label="Barrer salidas ahora" size="small" severity="secondary" outlined :loading="corriendo === 'barrido'" :disabled="corriendo !== null" @click="correr('barrido')" />
                <RouterLink :to="{ name: 'administracion-programador' }" class="self-center text-sm">Frecuencia y pausa: programador de tareas</RouterLink>
              </div>
              <div v-if="sinTraer.length" class="flex flex-col gap-1">
                <h3 class="m-0 text-sm font-semibold">Salidas con boletos del legado sin traer ({{ sinTraer.length }})</h3>
                <ul class="m-0 flex max-h-56 list-none flex-col overflow-auto p-0 text-sm">
                  <li v-for="s in sinTraer" :key="s.id" class="border-t border-surface-200 py-1 dark:border-surface-700">
                    #{{ s.id }} · {{ s.fecha }} · {{ s.boletos }} boletos<span v-if="s.motivo" class="text-muted-color"> — {{ s.motivo }}</span>
                  </li>
                </ul>
              </div>
            </section>

            <section class="superficie flex flex-col gap-3" aria-labelledby="sinc-legado">
              <div class="flex items-center gap-2">
                <h2 id="sinc-legado" class="titulo">Legado (TerminalOmnibus)</h2>
                <Button class="ml-auto" size="small" text severity="secondary" label="Comprobar" :loading="cargandoLegado" @click="cargarLegado" />
              </div>
              <Skeleton v-if="cargandoLegado && !legado" height="6rem" />
              <template v-else-if="legado">
                <Message v-if="!legado.accesible" severity="error" :closable="false">No responde: {{ legado.error }}</Message>
                <dl v-else class="datos">
                  <div><dt>Conexión</dt><dd>Responde ({{ legado.ms }} ms)</dd></div>
                  <div><dt>Tablas y triggers</dt><dd>{{ legado.instalado ? `instalados (${legado.triggers} triggers)` : "no instalados" }}</dd></div>
                  <template v-if="legado.instalado">
                    <div><dt>Interruptor allá</dt><dd>{{ legado.activo ? "encendido" : "apagado" }}</dd></div>
                    <div><dt>Esperan venir aquí</dt><dd>{{ legado.pendientes }}<template v-if="legado.pendientesConError"> · {{ legado.pendientesConError }} con error</template></dd></div>
                    <div><dt>URL de FDN guardada</dt><dd class="break-all">{{ legado.urlFdn ?? "—" }}</dd></div>
                    <div><dt>Clave</dt><dd>{{ !legado.claveConfigurada ? "sin clave" : legado.claveCoincide === false ? "no coincide con la de aquí" : "coincide" }}</dd></div>
                    <div v-if="legado.version !== undefined"><dt>Versión del esquema</dt><dd>{{ legado.version }}<template v-if="legado.version !== legado.versionCodigo"> (este código espera la {{ legado.versionCodigo }})</template></dd></div>
                    <div v-if="legado.version !== undefined"><dt>Principal</dt><dd>{{ legado.principal ?? "—" }}</dd></div>
                  </template>
                </dl>
                <div v-if="legado.accesible && legado.instancias?.length" class="flex flex-col gap-1">
                  <h3 class="m-0 text-sm font-semibold">Instancias de FDN que leen el legado</h3>
                  <ul class="m-0 flex list-none flex-col p-0 text-sm">
                    <li v-for="i in legado.instancias" :key="i.nombre" class="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-surface-200 py-1 dark:border-surface-700">
                      <span class="font-medium">{{ i.nombre }}</span>
                      <Tag :value="i.principal ? 'principal' : 'solo trae'" :severity="i.principal ? 'info' : 'secondary'" />
                      <Tag v-if="i.nombre === estado.configuracion.instancia" value="esta" severity="contrast" />
                      <Tag v-if="!i.activa" value="de baja" severity="warn" />
                      <span class="text-muted-color">
                        latido {{ fechaCorta(i.vistoEn) }} · {{ i.pendientes }} {{ i.pendientes === 1 ? "pendiente" : "pendientes" }}<template v-if="i.conError"> · {{ i.conError }} con error</template><template v-if="i.motivoBaja"> · {{ i.motivoBaja }}</template>
                      </span>
                    </li>
                  </ul>
                </div>
                <div v-if="legado.accesible && legado.instalado && esPrincipal(estado, legado)" class="flex flex-col gap-1">
                  <span class="text-sm font-medium">Si FDN no responde al apartar un asiento, el legado…</span>
                  <SelectButton :model-value="legado.siFalla" :options="SI_FALLA" option-label="label" option-value="value" :allow-empty="false" :disabled="cambiandoSiFalla" @update:model-value="siFalla" />
                </div>
              </template>
              <p v-else class="m-0 text-sm text-muted-color">Pulse «Comprobar» para conectarse al legado.</p>
            </section>

            <section class="superficie flex flex-col gap-2" aria-labelledby="sinc-config">
              <h2 id="sinc-config" class="titulo">Configuración del servidor</h2>
              <p class="m-0 text-xs text-muted-color">Variables de entorno: se cambian en <code>.env.prod.local</code> (producción, con <code>make prod</code>) o <code>backend/.env.local</code>. Los secretos no se muestran.</p>
              <dl class="datos">
                <div><dt>Modo</dt><dd>{{ estado.configuracion.soloTraer ? "Solo traer (SINCRONIZACION_SOLO_TRAER)" : "Completo: trae y lleva" }}</dd></div>
                <div><dt>SINCRONIZACION_INSTANCIA</dt><dd class="break-all">{{ estado.configuracion.instancia || "—" }}</dd></div>
                <div><dt>SINCRONIZACION_URL_FDN</dt><dd class="break-all">{{ estado.configuracion.urlFdn || "—" }}</dd></div>
                <div><dt>SINCRONIZACION_CLAVE</dt><dd>{{ estado.configuracion.claveConfigurada ? "configurada" : "vacía" }}</dd></div>
                <div><dt>SINCRONIZACION_USUARIO_LEGADO</dt><dd>{{ estado.configuracion.usuarioLegado ?? "—" }}</dd></div>
                <div><dt>Servidor del legado</dt><dd class="break-all">{{ estado.configuracion.servidorLegado || "—" }} / {{ estado.configuracion.baseLegado || "—" }}</dd></div>
                <div><dt>GEOGRAFIA_ORIGEN_URL</dt><dd>{{ estado.configuracion.geografiaOrigenConfigurado ? "configurada" : "vacía" }}</dd></div>
                <div><dt>Intentos por cambio</dt><dd>{{ estado.maxIntentos }}</dd></div>
              </dl>
            </section>
          </div>
        </TabPanel>

        <TabPanel value="pendientes">
          <PendientesPanel v-if="pestana === 'pendientes'" :max-intentos="estado.maxIntentos" @cambio="cargar(true)" />
        </TabPanel>

        <TabPanel value="comandos">
          <div v-if="pestana === 'comandos'" class="flex flex-col gap-3">
            <Message severity="info" :closable="false">
              La migración masiva del legado ya se hizo y su código se quitó (ADR-056): <code>app:migrar:todo</code> ya no existe. Lo que cambia allá lo trae la sincronización; lo de abajo trae piezas sueltas o repara.
            </Message>
            <ComandosPanel tema="sincronizacion" @catalogo="(c) => (host = c.host)" @terminada="cargar(true)" />
            <ComandosServidor v-if="host.length" :comandos="host" />
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useConfirm } from "primevue/useconfirm";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import type { ComandoServidor } from "@/core/consola/comandos";
import { describirResumen } from "@/core/programador/tareas";
import { cambiar } from "@/core/sincronizacion/api";
import {
  avisosConfiguracion,
  cambiarSiFalla,
  correrAhora,
  esPrincipal,
  fetchAdministracion,
  fetchLegado,
  type EstadoAdministracion,
  type EstadoLegado,
} from "@/core/sincronizacion/administracion";
import { fechaCorta } from "@/core/sistema/api";
import ComandosPanel from "@/shared/consola/ComandosPanel.vue";
import ComandosServidor from "@/shared/consola/ComandosServidor.vue";
import PendientesPanel from "./PendientesPanel.vue";

const SI_FALLA = [
  { value: "permitir", label: "Vende igual" },
  { value: "bloquear", label: "No vende" },
];

const confirm = useConfirm();
const estado = shallowRef<EstadoAdministracion | null>(null);
const legado = shallowRef<EstadoLegado | null>(null);
const cargando = ref(false);
const cargandoLegado = ref(false);
const cambiando = ref(false);
const cambiandoSiFalla = ref(false);
const corriendo = ref<"ciclo" | "barrido" | null>(null);
const error = ref("");
const actualizado = ref<Date | null>(null);
const pestana = ref("estado");
const host = ref<ComandoServidor[]>([]);

const avisos = computed(() => (estado.value ? avisosConfiguracion(estado.value, legado.value) : []));
const sinTraer = computed(() => estado.value?.salidasSinTraer?.conBoletos ?? []);

function mensaje(e: unknown): string {
  if (e instanceof HttpError && e.status === 403) return "Esta acción pide el permiso sistema.comandos (ver, config.editar).";
  return e instanceof Error ? e.message : String(e);
}

async function cargar(silent = true) {
  cargando.value = true;
  try {
    estado.value = await fetchAdministracion(silent);
    actualizado.value = new Date();
    error.value = "";
  } catch (e) {
    error.value = mensaje(e);
  } finally {
    cargando.value = false;
  }
}

async function cargarLegado() {
  cargandoLegado.value = true;
  try {
    legado.value = await fetchLegado();
  } catch (e) {
    notify.error(mensaje(e));
  } finally {
    cargandoLegado.value = false;
  }
}

function interruptor(encender: boolean) {
  confirm.require({
    header: encender ? "Encender sincronización" : "Apagar sincronización",
    message: encender
      ? "Las ventas de aquí se escribirán también en el sistema anterior y las de allá llegarán aquí. ¿Encender?"
      : "Las ventas dejarán de comprobarse en el otro sistema: el mismo asiento podría venderse dos veces. ¿Apagar?",
    acceptLabel: encender ? "Encender" : "Apagar",
    rejectLabel: "Cancelar",
    accept: async () => {
      cambiando.value = true;
      try {
        const r = await cambiar(encender);
        if (r.aviso) notify.warning(r.aviso);
        else notify.success(encender ? "Sincronización encendida." : "Sincronización apagada.");
        await Promise.all([cargar(), legado.value ? cargarLegado() : Promise.resolve()]);
      } catch (e) {
        notify.error(mensaje(e));
      } finally {
        cambiando.value = false;
      }
    },
  });
}

async function correr(accion: "ciclo" | "barrido") {
  corriendo.value = accion;
  try {
    await correrAhora(accion);
    notify.success(accion === "ciclo" ? "Ciclo en cola: el worker lo corre en unos segundos." : "Barrido en cola.");
    setTimeout(() => void cargar(), 6_000);
  } catch (e) {
    notify.error(mensaje(e));
  } finally {
    corriendo.value = null;
  }
}

function siFalla(modo: "permitir" | "bloquear") {
  confirm.require({
    header: "Si FDN no responde",
    message: modo === "bloquear" ? "El legado no venderá asientos de salidas compartidas mientras FDN no responda. ¿Cambiar?" : "El legado venderá aunque FDN no responda, y FDN lo traerá al volver (conviene conciliar luego). ¿Cambiar?",
    acceptLabel: "Cambiar",
    rejectLabel: "Cancelar",
    accept: async () => {
      cambiandoSiFalla.value = true;
      try {
        legado.value = await cambiarSiFalla(modo);
        notify.success("Guardado en el legado.");
      } catch (e) {
        notify.error(mensaje(e));
      } finally {
        cambiandoSiFalla.value = false;
      }
    },
  });
}

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  void cargar(false);
  timer = setInterval(() => document.visibilityState === "visible" && pestana.value === "estado" && void cargar(), 30_000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<style scoped>
.titulo {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}
.columnas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  align-items: start;
}
@container (min-width: 64rem) {
  .columnas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.datos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.375rem 1rem;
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
</style>
