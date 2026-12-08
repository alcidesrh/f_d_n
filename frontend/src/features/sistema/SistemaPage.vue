<!--
  Sistema (ADR-081): la aplicación nueva como tal.

  - Resumen: entorno, PHP y Symfony, base de datos (tamaño, conexiones,
    tablas más grandes), migraciones (pendientes, últimas aplicadas) y colas.
  - Comandos: los de consola del tema (migraciones, cachés, metadata,
    mantenimiento) y los del servidor (Docker, despliegue, pruebas, mapas),
    que solo se copian: la aplicación no maneja Docker.

  Ver pide `config.editar`; correr comandos, `sistema.comandos`.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <Tag v-if="estado" :value="`Entorno ${estado.aplicacion.entorno}`" :severity="estado.aplicacion.entorno === 'prod' ? 'info' : 'warn'" />
      <Tag v-if="estado?.migraciones.pendientes.length" :value="`${estado.migraciones.pendientes.length} migraciones pendientes`" severity="danger" />
      <Tag v-else-if="estado" value="Base al día" severity="success" />
      <Button class="ml-auto" severity="secondary" text size="small" :loading="cargando" aria-label="Actualizar" @click="cargar(false)">
        <template #icon><icon name="refresh" /></template>
      </Button>
    </div>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-if="cargando && !estado" height="16rem" />

    <Tabs v-if="estado" v-model:value="pestana">
      <TabList>
        <Tab value="resumen">Resumen</Tab>
        <Tab value="comandos">Comandos</Tab>
        <Tab value="servidor">Docker y despliegue</Tab>
      </TabList>
      <TabPanels class="!px-0">
        <TabPanel value="resumen">
          <div class="columnas">
            <section class="superficie flex flex-col gap-2" aria-labelledby="sis-migraciones">
              <h2 id="sis-migraciones" class="titulo">Migraciones</h2>
              <p class="m-0 text-sm">
                {{ estado.migraciones.aplicadas }} aplicadas de {{ estado.migraciones.enCodigo }} en el código.
                <template v-if="estado.migraciones.sinTabla"> La base no tiene <code>doctrine_migration_versions</code>: se hizo con SchemaTool.</template>
              </p>
              <template v-if="estado.migraciones.pendientes.length">
                <h3 class="m-0 text-sm font-semibold text-red-600">Pendientes</h3>
                <ul class="lista">
                  <li v-for="m in estado.migraciones.pendientes" :key="m.version">
                    <code>{{ m.version }}</code> <span class="text-muted-color">· {{ fechaDeVersion(m.version) }}</span>
                    <span class="block text-xs">{{ m.descripcion ?? "" }}</span>
                  </li>
                </ul>
                <p class="m-0 text-xs text-muted-color">Se aplican en «Comandos › Aplicar migraciones pendientes» o con <code>make deploy</code> en el servidor.</p>
              </template>
              <p v-if="estado.migraciones.desconocidas.length" class="m-0 text-xs text-orange-600">
                Aplicadas que no están en el código: {{ estado.migraciones.desconocidas.join(", ") }} (¿la base vino de otra rama?).
              </p>
              <h3 class="m-0 text-sm font-semibold">Últimas aplicadas</h3>
              <ul class="lista">
                <li v-for="m in estado.migraciones.ultimas" :key="m.version">
                  <code>{{ m.version }}</code> <span class="text-muted-color">· {{ fechaCorta(m.aplicada) }}</span>
                  <span class="block text-xs">{{ m.descripcion ?? "" }}</span>
                </li>
              </ul>
            </section>

            <section class="superficie flex flex-col gap-2" aria-labelledby="sis-base">
              <h2 id="sis-base" class="titulo">Base de datos</h2>
              <dl class="datos">
                <div><dt>PostgreSQL</dt><dd>{{ estado.base.version }}</dd></div>
                <div><dt>Base</dt><dd>{{ estado.base.nombre }}</dd></div>
                <div><dt>Tamaño</dt><dd>{{ bytes(estado.base.tamano) }}</dd></div>
                <div><dt>Conexiones</dt><dd>{{ totalConexiones }} de {{ estado.base.maxConexiones }} <span class="text-xs text-muted-color">({{ estado.base.conexiones.map((c) => `${c.estado} ${c.cantidad}`).join(", ") }})</span></dd></div>
              </dl>
              <h3 class="m-0 text-sm font-semibold">Tablas más grandes</h3>
              <DataTable :value="estado.base.tablas" size="small" class="text-sm">
                <Column field="tabla" header="Tabla" />
                <Column header="Filas (aprox.)"><template #body="{ data }">{{ numero(data.filas) }}</template></Column>
                <Column header="Tamaño"><template #body="{ data }">{{ bytes(data.tamano) }}</template></Column>
              </DataTable>
            </section>

            <section class="superficie flex flex-col gap-2" aria-labelledby="sis-app">
              <h2 id="sis-app" class="titulo">Aplicación</h2>
              <dl class="datos">
                <div><dt>Entorno</dt><dd>{{ estado.aplicacion.entorno }}{{ estado.aplicacion.debug ? " (debug)" : "" }}</dd></div>
                <div><dt>PHP</dt><dd>{{ estado.aplicacion.php }} ({{ estado.aplicacion.servidor }})</dd></div>
                <div><dt>Symfony</dt><dd>{{ estado.aplicacion.symfony }}</dd></div>
                <div><dt>Zona horaria</dt><dd>{{ estado.aplicacion.zonaHoraria }}</dd></div>
                <div><dt>Hora del servidor</dt><dd>{{ fechaCorta(estado.aplicacion.horaServidor) }}</dd></div>
                <div><dt>Memoria por proceso</dt><dd>{{ estado.aplicacion.memoriaLimite }}</dd></div>
              </dl>
              <div class="flex flex-wrap gap-1">
                <Tag v-for="e in estado.aplicacion.extensiones" :key="e.nombre" :value="e.nombre" :severity="e.cargada ? 'success' : 'secondary'" class="!text-xs" :class="{ 'line-through': !e.cargada }" />
              </div>
            </section>

            <section class="superficie flex flex-col gap-2" aria-labelledby="sis-colas">
              <div class="flex items-center gap-2">
                <h2 id="sis-colas" class="titulo">Colas</h2>
                <RouterLink :to="{ name: 'administracion-programador' }" class="ml-auto text-sm">Programador de tareas</RouterLink>
              </div>
              <dl class="datos">
                <div v-for="c in estado.colas" :key="c.cola">
                  <dt>{{ c.cola }}</dt>
                  <dd>{{ c.esperando }} esperando<template v-if="c.enProceso"> · {{ c.enProceso }} en proceso</template></dd>
                </div>
              </dl>
            </section>
          </div>
        </TabPanel>

        <TabPanel value="comandos">
          <ComandosPanel v-if="pestana === 'comandos'" tema="sistema" @catalogo="(c) => (host = c.host)" @terminada="cargar(true)" />
        </TabPanel>

        <TabPanel value="servidor">
          <div v-if="pestana === 'servidor'" class="flex flex-col gap-3">
            <Message severity="info" :closable="false">
              Docker, el despliegue y las pruebas se manejan en la VPS: el código va montado desde el checkout, así que un cambio de PHP es <code>make reiniciar</code>, del frontend <code>make front</code>, y <code>make deploy</code> hace solo lo que cambió (migraciones incluidas).
            </Message>
            <ComandosServidor v-if="host.length" :comandos="host" />
            <Skeleton v-else height="12rem" />
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { HttpError } from "@/core/http";
import { fetchCatalogo, type ComandoServidor } from "@/core/consola/comandos";
import { bytes, fechaCorta, fechaDeVersion, fetchSistema, type EstadoSistema } from "@/core/sistema/api";
import ComandosPanel from "@/shared/consola/ComandosPanel.vue";
import ComandosServidor from "@/shared/consola/ComandosServidor.vue";

const estado = shallowRef<EstadoSistema | null>(null);
const cargando = ref(false);
const error = ref("");
const pestana = ref("resumen");
const host = ref<ComandoServidor[]>([]);

const totalConexiones = computed(() => estado.value?.base.conexiones.reduce((s, c) => s + c.cantidad, 0) ?? 0);
const numero = (n: number) => new Intl.NumberFormat("es-GT").format(n);

async function cargar(silent = true) {
  cargando.value = true;
  try {
    estado.value = await fetchSistema(silent);
    error.value = "";
  } catch (e) {
    error.value = e instanceof HttpError && e.status === 403 ? "La pantalla Sistema pide el permiso config.editar." : e instanceof Error ? e.message : String(e);
  } finally {
    cargando.value = false;
  }
}

// La pestaña del servidor no monta el panel de comandos: pide el catálogo sola.
watch(pestana, async (p) => {
  if (p === "servidor" && !host.value.length) host.value = (await fetchCatalogo("sistema", true)).host;
});

onMounted(() => void cargar(false));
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
.lista {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
</style>
