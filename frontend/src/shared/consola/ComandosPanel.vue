<!--
  Los comandos de consola de un tema (ADR-081): cada uno con su descripción,
  su riesgo, sus parámetros y «Ejecutar» (en segundo plano, en el worker de
  tareas pesadas); los que no se corren desde aquí dicen qué hacer en su
  lugar. Abajo, las últimas operaciones del tema con su salida.

  Correr pide `sistema.comandos` (lo decide el backend; `puedeEjecutar` solo
  apaga los botones). Uno «delicado» se confirma escribiendo su nombre.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-if="catalogo && !catalogo.puedeEjecutar" severity="info" :closable="false">
      Puede ver los comandos, pero correrlos pide el permiso <code>sistema.comandos</code>.
    </Message>
    <Skeleton v-if="!catalogo && !error" height="16rem" />

    <template v-if="catalogo">
      <section v-for="g in grupos" :key="g.grupo" class="flex flex-col gap-2" :aria-label="g.grupo">
        <h3 class="m-0 text-sm font-semibold text-muted-color">{{ g.grupo }}</h3>
        <div class="tarjetas">
          <article v-for="c in g.items" :key="c.comando" class="superficie tarjeta" :class="{ 'opacity-80': !c.ejecutable }">
            <header class="flex flex-wrap items-start gap-2">
              <div class="min-w-0 flex-1">
                <span class="block font-medium">{{ c.titulo }}</span>
                <code class="block break-all text-xs text-muted-color">{{ lineaConValores(c, valores[c.comando] ?? {}) }}</code>
              </div>
              <Tag :severity="RIESGO[c.riesgo].severidad" class="!text-xs">
                <icon :name="RIESGO[c.riesgo].icono" class="mr-1" />{{ RIESGO[c.riesgo].etiqueta }}
              </Tag>
            </header>
            <p class="m-0 text-sm">{{ c.descripcion }}</p>

            <div v-if="c.ejecutable && c.parametros.length" class="flex flex-col gap-2">
              <template v-for="p in c.parametros" :key="p.nombre">
                <label v-if="p.tipo === 'bool'" class="flex items-start gap-2 text-sm">
                  <Checkbox v-model="valores[c.comando]![p.nombre]" binary class="mt-0.5" />
                  <span>{{ p.etiqueta }}<span v-if="p.ayuda" class="block text-xs text-muted-color">{{ p.ayuda }}</span></span>
                </label>
                <div v-else class="flex flex-col gap-1">
                  <label :for="`${c.comando}-${p.nombre}`" class="text-sm">{{ p.etiqueta }}<span v-if="p.requerido" class="text-red-600"> *</span></label>
                  <Select v-if="p.tipo === 'opcion'" v-model="valores[c.comando]![p.nombre]" :input-id="`${c.comando}-${p.nombre}`" :options="p.opciones" :show-clear="!p.requerido" placeholder="—" size="small" fluid />
                  <InputNumber v-else-if="p.tipo === 'entero'" :model-value="numero(valores[c.comando]![p.nombre])" :input-id="`${c.comando}-${p.nombre}`" :min="0" :use-grouping="false" size="small" fluid @update:model-value="(v) => (valores[c.comando]![p.nombre] = v)" />
                  <InputText v-else-if="p.tipo === 'fecha'" :id="`${c.comando}-${p.nombre}`" v-model="valores[c.comando]![p.nombre] as string" type="date" size="small" fluid />
                  <InputText v-else :id="`${c.comando}-${p.nombre}`" v-model="valores[c.comando]![p.nombre] as string" size="small" fluid />
                  <small v-if="p.ayuda" class="text-muted-color">{{ p.ayuda }}</small>
                </div>
              </template>
            </div>

            <footer class="mt-auto flex flex-wrap items-center gap-2">
              <template v-if="c.ejecutable">
                <Button
                  label="Ejecutar"
                  size="small"
                  :severity="c.riesgo === 'peligroso' ? 'danger' : undefined"
                  :loading="pidiendo === c.comando"
                  :disabled="!catalogo.puedeEjecutar || pidiendo !== null || ocupado(c.comando) !== null || faltantes(c, valores[c.comando] ?? {}).length > 0"
                  @click="pedir(c)"
                >
                  <template #icon><icon name="play-arrow" class="mr-1" /></template>
                </Button>
                <Button v-if="ocupado(c.comando)" size="small" text :label="`Viendo operación #${ocupado(c.comando)!.id}`" @click="abierta = ocupado(c.comando)!.id" />
                <Button v-else-if="ultima(c.comando)" size="small" text severity="secondary" :label="`Última: ${ESTADO[ultima(c.comando)!.estado].etiqueta.toLowerCase()}`" @click="abierta = ultima(c.comando)!.id" />
              </template>
              <template v-else>
                <span class="text-sm text-muted-color">
                  <icon name="info-outline" class="mr-1 align-[-2px]" />{{ c.nota }}
                </span>
                <RouterLink v-if="c.pantalla" :to="{ name: c.pantalla }" class="text-sm">Abrir</RouterLink>
              </template>
            </footer>
          </article>
        </div>
      </section>

      <section class="superficie flex flex-col gap-2" aria-labelledby="operaciones-tema">
        <div class="flex items-center gap-2">
          <h2 id="operaciones-tema" class="m-0 text-base font-semibold">Últimas operaciones</h2>
          <Button class="ml-auto" severity="secondary" text size="small" aria-label="Actualizar" @click="cargar(true)">
            <template #icon><icon name="refresh" /></template>
          </Button>
        </div>
        <p v-if="!catalogo.operaciones.length" class="m-0 text-sm text-muted-color">Todavía no se ha corrido ningún comando de este tema desde aquí.</p>
        <ul v-else class="m-0 flex list-none flex-col p-0">
          <li v-for="o in catalogo.operaciones" :key="o.id" class="operacion">
            <Tag :value="ESTADO[o.estado].etiqueta" :severity="ESTADO[o.estado].severidad" class="!text-xs" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">#{{ o.id }} · {{ o.titulo }}</span>
              <span class="block truncate text-xs text-muted-color">{{ describirParametros(o.parametros) || "sin parámetros" }} · {{ o.solicitadoPor ?? "—" }} · {{ fechaCorta(o.solicitadoEn) }}</span>
            </span>
            <Button label="Ver salida" size="small" text @click="abierta = o.id" />
          </li>
        </ul>
      </section>
    </template>

    <OperacionDialog :id="abierta" :puede-cancelar="catalogo?.puedeEjecutar" @cerrar="abierta = null" @cambio="alCambiar" />

    <Dialog v-model:visible="confirmando" modal header="Confirmar comando delicado" :style="{ width: 'min(32rem, 94vw)' }">
      <div v-if="porConfirmar" class="flex flex-col gap-3 text-sm">
        <p class="m-0">{{ porConfirmar.descripcion }}</p>
        <code class="break-all text-xs">{{ lineaConValores(porConfirmar, valores[porConfirmar.comando] ?? {}) }}</code>
        <label for="confirmar-palabra">
          Escriba <strong>{{ palabraDeConfirmacion(porConfirmar) }}</strong> para correrlo:
        </label>
        <InputText id="confirmar-palabra" v-model="palabra" autocomplete="off" fluid @keyup.enter="palabraOk && confirmarDelicado()" />
      </div>
      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="confirmando = false" />
        <Button label="Ejecutar" severity="danger" :disabled="!palabraOk" @click="confirmarDelicado" />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from "vue";
import { useConfirm } from "primevue/useconfirm";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import {
  agrupar,
  describirParametros,
  ESTADO,
  faltantes,
  fetchCatalogo,
  lineaConValores,
  palabraDeConfirmacion,
  RIESGO,
  solicitarComando,
  valoresIniciales,
  viva,
  type CatalogoTema,
  type Comando,
  type Operacion,
  type Tema,
  type Valores,
} from "@/core/consola/comandos";
import { fechaCorta } from "@/core/sistema/api";
import OperacionDialog from "./OperacionDialog.vue";

const props = defineProps<{ tema: Tema }>();
const emit = defineEmits<{ terminada: [operacion: Operacion]; catalogo: [catalogo: CatalogoTema] }>();

const confirm = useConfirm();
const catalogo = shallowRef<CatalogoTema | null>(null);
const error = ref("");
const valores = reactive<Record<string, Valores>>({});
const pidiendo = ref<string | null>(null);
const abierta = ref<number | null>(null);
const confirmando = ref(false);
const porConfirmar = ref<Comando | null>(null);
const palabra = ref("");

const grupos = computed(() => agrupar(catalogo.value?.comandos ?? []));
const palabraOk = computed(() => !!porConfirmar.value && palabra.value.trim() === palabraDeConfirmacion(porConfirmar.value));

const numero = (v: unknown) => (typeof v === "number" ? v : null);
const ocupado = (comando: string) => catalogo.value?.operaciones.find((o) => o.comando === comando && viva(o)) ?? null;
const ultima = (comando: string) => catalogo.value?.operaciones.find((o) => o.comando === comando) ?? null;

let timer: ReturnType<typeof setTimeout> | undefined;

async function cargar(conAviso = false) {
  clearTimeout(timer);
  try {
    const anteriores = new Map((catalogo.value?.operaciones ?? []).map((o) => [o.id, o.estado]));
    const nuevo = await fetchCatalogo(props.tema, !conAviso);
    for (const c of nuevo.comandos) valores[c.comando] ??= valoresIniciales(c);
    for (const o of nuevo.operaciones) {
      const antes = anteriores.get(o.id);
      if (antes && antes !== o.estado && !viva(o)) avisarFin(o);
    }
    catalogo.value = nuevo;
    emit("catalogo", nuevo);
    error.value = "";
    // Mientras algo corre, se mira cada pocos segundos.
    if (nuevo.operaciones.some(viva)) timer = setTimeout(() => void cargar(), 3000);
  } catch (e) {
    error.value = e instanceof HttpError && e.status === 403 ? "Ver los comandos pide el permiso config.editar." : e instanceof Error ? e.message : String(e);
  }
}

function avisarFin(o: Operacion) {
  if (o.estado === "ok") notify.success(`«${o.titulo}» terminó bien.`);
  else if (o.estado === "error") notify.error(`«${o.titulo}» falló: vea su salida.`);
  emit("terminada", o);
}

function alCambiar(o: Operacion) {
  if (!viva(o)) avisarFin(o);
  void cargar();
}

function pedir(c: Comando) {
  if (c.riesgo === "peligroso") {
    porConfirmar.value = c;
    palabra.value = "";
    confirmando.value = true;
    return;
  }
  if (c.riesgo === "cambia") {
    confirm.require({
      header: c.titulo,
      message: `${c.descripcion}\n\n¿Ejecutar ahora?`,
      acceptLabel: "Ejecutar",
      rejectLabel: "Cancelar",
      accept: () => void ejecutar(c),
    });
    return;
  }
  void ejecutar(c);
}

function confirmarDelicado() {
  const c = porConfirmar.value;
  confirmando.value = false;
  if (c) void ejecutar(c);
}

async function ejecutar(c: Comando) {
  pidiendo.value = c.comando;
  try {
    const { id } = await solicitarComando(c.comando, valores[c.comando] ?? {});
    notify.info(`«${c.titulo}» quedó en cola (operación #${id}).`);
    abierta.value = id;
    await cargar();
  } catch (e) {
    if (e instanceof HttpError && e.status === 409) {
      notify.warning(e.message);
      await cargar();
    } else notify.error(e instanceof HttpError && e.status === 403 ? "Correr comandos pide el permiso sistema.comandos." : e instanceof Error ? e.message : String(e));
  } finally {
    pidiendo.value = null;
  }
}

onMounted(() => void cargar());
onBeforeUnmount(() => clearTimeout(timer));

defineExpose({ cargar });
</script>

<style scoped>
.tarjetas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}
@container (min-width: 48rem) {
  .tarjetas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (min-width: 80rem) {
  .tarjetas {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.tarjeta {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
.operacion {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0;
  border-top: 1px solid var(--p-content-border-color);
}
.operacion:first-child {
  border-top: 0;
}
</style>
