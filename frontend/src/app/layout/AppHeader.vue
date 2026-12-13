<template>
  <header class="app-header">
    <div class="left-header">
      <div class="flex btn-siderbar-header">
        <button type="button" class="icon-btn" aria-label="Menú de navegación" :aria-expanded="ui.isMobile ? sidebarStore.drawer : sidebarStore.mode !== 'close'" @click="sidebarStore.toggle()">
          <icon name="menu" size="26" :weight="300" color="text-surface-500" />
        </button>
      </div>

      <Divider v-if="sidebarStore.mode == 'close'" layout="vertical" class="mx-[0px]! hidden! lg:flex!" />

      <!-- El reloj sobre la marca, a la izquierda; la ruta de navegación, al centro. -->
      <div class="brand">
        <div class="header-clock" v-html="currentTime"></div>
        <div class="brand-name">FDN</div>
      </div>
    </div>

    <div class="header-crumbs">
      <nav class="crumbs" aria-label="Breadcrumb">
        <router-link :to="'/'" class="crumb-link inline-flex items-center gap-1"> <icon name="home-outline" size=".8rem"></icon> Inicio </router-link>
        <icon name="chevron-right" size=".8rem"></icon>
        <template v-for="(crumb, i) in navigationHistory.entries" :key="crumb.path + i">
          <icon v-if="i > 0" name="chevron-right" size=".8rem"></icon>
          <icon v-if="crumb.icon" :name="crumb.icon" size=".8rem"></icon>
          <router-link
            :to="crumb.name ? { name: crumb.name, params: crumb.params } : crumb.path"
            class="crumb-link"
            :class="{
              'crumb-current': i === navigationHistory.entries.length - 1,
            }"
          >
            {{ crumb.label }}
          </router-link>
        </template>
      </nav>
    </div>

    <div class="right-header">
      <div class="header-actions">
        <slot name="menu-content"></slot>

        <button type="button" class="icon-btn header-chat header-escritorio" :aria-label="sinLeer ? `Mensajes y correo, ${sinLeer} sin leer` : 'Mensajes y correo'" v-tooltip.bottom="'Mensajes y correo'" @click="invocarChat">
          <icon name="forum-outline" />
          <span v-if="sinLeer" class="header-chat__badge">{{ sinLeer > 99 ? "99+" : sinLeer }}</span>
        </button>
        <!-- Campana: autorizaciones (ADR-040), los avisos automáticos del chat (salidas, etc.) y las afectaciones graves o urgentes que atiende (ADR-085), aparte de las conversaciones. -->
        <button type="button" class="icon-btn header-chat" :aria-label="pendientesCampana ? `Notificaciones, ${pendientesCampana} por atender` : 'Notificaciones'" aria-haspopup="true" aria-controls="menu-campana" v-tooltip.bottom="'Notificaciones'" @click="abrirCampana">
          <icon name="notifications-outline" />
          <span v-if="pendientesCampana" class="header-chat__badge">{{ pendientesCampana > 99 ? "99+" : pendientesCampana }}</span>
        </button>
        <Menu id="menu-campana" ref="menuCampana" :model="opcionesCampana" popup>
          <template #item="{ item, props }">
            <a v-bind="props.action" class="flex items-center gap-2">
              <icon :name="String(item.iconName)" size="1.1rem" />
              <span class="flex-1">{{ item.label }}</span>
              <span v-if="item.pendientes" class="header-chat__badge static!">{{ item.pendientes > 99 ? "99+" : item.pendientes }}</span>
            </a>
          </template>
        </Menu>
      </div>
      <!-- Se corre con las acciones cuando se cierra el sidebar derecho (ver header.css). -->
      <div class="header-sinc">
        <IndicadorSincronizacion />
      </div>
      <!-- Estación de trabajo (ADR-039): donde opera; se cambia entre las de sus asignaciones. -->
      <button v-if="acceso.estacionTrabajo || acceso.debeElegirEstacion" type="button" class="icon-btn header-estacion" :class="{ 'header-estacion--falta': !acceso.estacionTrabajo }" :aria-label="acceso.estacionTrabajo ? `Estación de trabajo: ${acceso.estacionTrabajo.nombre}. Cambiar` : 'Elegir estación de trabajo'" v-tooltip.bottom="acceso.estaciones.length > 1 ? 'Estación de trabajo' : undefined" :disabled="acceso.estaciones.length < 2 && !!acceso.estacionTrabajo" @click="acceso.eligiendoEstacion = true">
        <icon name="person_pin_circle-outline" :size="ui.isMobile ? undefined : '1.05rem'" />
        <span class="header-estacion__nombre">{{ acceso.estacionTrabajo?.alias || acceso.estacionTrabajo?.nombre || "Elegir estación" }}</span>
      </button>
      <!-- Fuera de la franja que scrollea: Mi cuenta, Instalar app, Ayuda y Cerrar sesión siempre a la vista. -->
      <div class="header-user-wrap">
        <button type="button" class="header-user" :title="session.user ?? ''" aria-haspopup="true" aria-controls="menu-usuario" @click="menuUsuario?.toggle($event)">
          <ChatAvatar :id="cuenta.cuenta?.id ?? 0" :nombre="cuenta.nombre" :foto="cuenta.foto" tamano="sm" />
          <span class="header-user__name">{{ session.user }}</span>
          <icon name="keyboard-arrow-down" size=".9rem" class="hidden! md:inline-block!" />
        </button>
        <Menu id="menu-usuario" ref="menuUsuario" :model="opcionesUsuario" popup>
          <template #start>
            <div class="header-user__card">
              <ChatAvatar :id="cuenta.cuenta?.id ?? 0" :nombre="cuenta.nombre" :foto="cuenta.foto" tamano="lg" />
              <div class="min-w-0">
                <div class="truncate font-semibold">{{ cuenta.nombre }}</div>
                <div class="truncate text-xs text-muted-color">@{{ session.user }}</div>
              </div>
            </div>
          </template>
          <template #item="{ item, props }">
            <a v-bind="props.action" class="flex items-center gap-2">
              <icon :name="String(item.iconName)" size="1.1rem" />
              <span>{{ item.label }}</span>
            </a>
          </template>
        </Menu>
      </div>
      <div v-if="rightSidebar" class="flex btn-siderbar-header">
        <Divider layout="vertical" class="mx-0!" />
        <button type="button" class="icon-btn right" title="Mostrar/ocultar panel" aria-label="Panel lateral derecho" :aria-expanded="ui.isMobile ? rightSidebar.drawer : rightSidebar.mode !== 'close'" @click="rightSidebar.toggle()">
          <icon :name="pantalla.meta.panel ? 'tune' : 'apps'" size="24" :weight="300" color="text-surface-500" />
        </button>
      </div>
    </div>
  </header>
</template>
<script setup lang="ts">
import type { MenuItem } from "primevue/menuitem";
import type Menu from "primevue/menu";
import { instalar, puedeInstalar } from "@/app/pwa";
import { router } from "@/app/router";
import { useUiStore } from "@/app/ui";
import { salirDeStores } from "@/core/auth/alcanceSesion";
import { useSessionStore } from "@/core/auth/session";
import { useAccesoStore } from "@/core/acceso/store";
import { desactivarPush } from "@/core/chat/push";
import { useChatStore } from "@/core/chat/store";
import { useCorreoStore } from "@/core/correo/store";
import { useCuentaStore } from "@/core/cuenta/store";
import { pendientesDe } from "@/core/autorizacion/reglas";
import { clavesDeRuta } from "@/core/ayuda/reglas";
import { useAutorizacionesStore } from "@/core/autorizacion/store";
import { useAlertasAfectacionStore } from "@/core/afectacion/alertas";
import { useVentanaChat } from "@/features/chat/ventana";
import ChatAvatar from "@/shared/chat/ChatAvatar.vue";
import IndicadorSincronizacion from "./IndicadorSincronizacion.vue";
import { useNavigationHistoryStore } from "./navigationHistory";
import { defineSidebarStore, type SidebarStore } from "./sidebarStore";

/** Store del panel derecho visible (menú o panel propio de la ruta). */
defineProps<{ rightSidebar: SidebarStore | null }>();

const session = useSessionStore();
const acceso = useAccesoStore();
const chat = useChatStore();
const correo = useCorreoStore();
/** Lo sin leer del chat y del correo (ADR-048): cohabitan en la misma ventana. Los avisos automáticos van en la campana. */
const sinLeer = computed(() => chat.noLeidosConversaciones + correo.noLeidos);
const cuenta = useCuentaStore();
const autorizaciones = useAutorizacionesStore();
const autorizacionesPendientes = computed(() => pendientesDe(autorizaciones.resumen));
const alertas = useAlertasAfectacionStore();
/** Las afectaciones graves o urgentes que atiende y siguen sin resolver (ADR-085). */
const afectacionesPendientes = computed(() => alertas.alertas.length);
const pendientesCampana = computed(() => autorizacionesPendientes.value + chat.noLeidosAvisosSistema + afectacionesPendientes.value);

const menuCampana = ref<InstanceType<typeof Menu> | null>(null);
function verAutorizaciones() {
  void router.push({ name: "autorizaciones", query: autorizacionesPendientes.value && autorizaciones.resumen?.porResolver ? { vista: "por-resolver" } : {} });
}
function verAvisos() {
  void router.push({ name: "chat", params: { canal: chat.canalAvisos ?? undefined } });
}
function verAfectaciones() {
  void router.push({ name: "afectaciones", query: { vista: "abiertas" } });
}
const opcionesCampana = computed<MenuItem[]>(() => [
  { label: "Avisos del sistema", iconName: "campaign-outline", pendientes: chat.noLeidosAvisosSistema, visible: chat.canalAvisos !== null, command: verAvisos },
  { label: "Autorizaciones", iconName: "verified-user-outline", pendientes: autorizacionesPendientes.value, command: verAutorizaciones },
  { label: "Afectaciones", iconName: "report-outline", pendientes: afectacionesPendientes.value, visible: afectacionesPendientes.value > 0, command: verAfectaciones },
]);
/** Directo a lo único pendiente; con más de una cosa pendiente a la vez, se elige. */
function abrirCampana(evento: Event) {
  const conPendientes = [
    { n: chat.noLeidosAvisosSistema, ir: verAvisos },
    { n: autorizacionesPendientes.value, ir: verAutorizaciones },
    { n: afectacionesPendientes.value, ir: verAfectaciones },
  ].filter((o) => o.n > 0);
  if (conPendientes.length > 1) return menuCampana.value?.toggle(evento);
  (conPendientes[0]?.ir ?? verAutorizaciones)();
}
const pantalla = router.currentRoute;
/** La entidad en las pantallas genéricas; si no, el nombre corto de la ruta. */
const tituloPantalla = computed(() => {
  const { meta, params } = pantalla.value;
  return typeof params.entity === "string" && params.entity ? params.entity.replace(/-/g, " ") : (meta.label ?? meta.title ?? "");
});
/** Ayuda de la pantalla actual (la clave más específica); desde la ayuda misma, todas las guías. */
const destinoAyuda = computed(() => {
  const { name, params } = pantalla.value;
  const clave = name === "ayuda" ? null : clavesDeRuta(name, params)[0];
  return { name: "ayuda", query: clave ? { pantalla: clave } : {} };
});
const ui = useUiStore();
const ventanaChat = useVentanaChat();

/** El chat tal como quedó: la página (centro) o la ventana con su modo y estado. */
function invocarChat() {
  if (ventanaChat.esVentana) return ventanaChat.invocar();
  if (ventanaChat.seccion === "correo") return void router.push({ name: "correo", params: { correo: ventanaChat.correo ?? undefined } });
  void router.push({ name: "chat", params: { canal: ventanaChat.canal ?? undefined } });
}

const sidebarStore = defineSidebarStore("left")();
const navigationHistory = useNavigationHistoryStore();

function formatClock(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours12 = date.getHours() % 12 || 12;
  const seconds10 = Math.floor(date.getSeconds() / 10) * 10;
  const ampm = date.getHours() >= 12 ? "pm" : "am";
  return `${pad(hours12)}:${pad(date.getMinutes())} <span class="text-[.8rem] font-bold">${pad(seconds10)}</span> ${ampm}`;
}
const currentTime = ref(formatClock(new Date()));
let clockTimer: ReturnType<typeof setInterval>;

onMounted(() => {
  clockTimer = setInterval(() => {
    currentTime.value = formatClock(new Date());
  }, 1000);
});
onUnmounted(() => clearInterval(clockTimer));

const menuUsuario = ref<InstanceType<typeof Menu> | null>(null);
const opcionesUsuario = computed<MenuItem[]>(() => [
  { label: "Mi cuenta", iconName: "manage-accounts-outline", command: () => void router.push({ name: "mi-cuenta" }) },
  ...(acceso.estaciones.length > 1 ? [{ label: "Estación de trabajo", iconName: "location-on-outline", command: () => (acceso.eligiendoEstacion = true) }] : []),
  ...(puedeInstalar.value ? [{ label: "Instalar app", iconName: "install-mobile", command: () => void instalar() }] : []),
  // Las guías de la pantalla actual (o todas si no hay).
  { label: "Ayuda", iconName: "help-outline", command: () => void router.push(destinoAyuda.value) },
  { separator: true },
  { label: "Cerrar sesión", iconName: "logout", command: () => void logout() },
]);

async function logout() {
  // Antes del logout (después el token ya no vale): en una taquilla compartida el siguiente no debe recibirlas.
  await desactivarPush().catch(() => undefined);
  await chat.salirDeLinea();
  await session.logout();
  await router.push({ name: "login" });
  // Ya fuera de las pantallas del usuario: nada montado usa sus stores.
  salirDeStores();
}
</script>
