<template>
  <div class="shell" :class="{ 'shell--sin-derecha': !hasRightSidebar, 'shell--desplazado': desplazado }">
    <AppHeader :right-sidebar="hasRightSidebar ? rightSidebar : null">
      <template #menu-content>
        <NavArea area="topbar_right" />
      </template>
    </AppHeader>
    <div class="body-row">
      <!-- Debajo de `lg` los sidebars son drawers: el fondo los cierra. -->
      <Transition name="fade">
        <div v-if="drawerOpen" class="shell-backdrop" aria-hidden="true" @click="closeDrawers" />
      </Transition>
      <SidebarLeft />
      <main ref="areaPrincipal" class="main" @scroll.passive="alDesplazar">
        <div class="main-inner">
          <slot />
        </div>
      </main>
      <Sidebar v-if="panel" :key="String(route.name)" :store="rightSidebar" nomini>
        <template #menu-content>
          <component :is="panel" />
        </template>
      </Sidebar>
      <!-- Sin menús en el área derecha para el usuario, no hay barra (ni su botón en la cabecera). -->
      <SidebarRight v-else-if="hasRightMenus" />
    </div>
    <ChatAviso />
    <ChatVentana v-if="ventana.esVentana && session.user" />
    <ChatFlotante />

    <EstacionTrabajoDialog v-if="session.user" />
    <SolicitarAutorizacionDialog v-if="session.user" />
    <AlertasAfectacionDialog v-if="session.user" />
    <SuplantacionAviso />
  </div>
</template>

<script setup lang="ts">
import { configuracionesVencidas } from '@/core/entities/registry'
import { defineAsyncComponent, provide } from 'vue'
import { useUiStore } from '@/app/ui'
import { useAparienciaStore } from '@/app/apariencia/store'
import { useSessionStore } from '@/core/auth/session'
import { useAccesoStore } from '@/core/acceso/store'
import { useUserMenusStore } from '@/core/navigation/userMenus'
import { syncVueRoutes } from '@/app/routeSync'
import { useChatStore } from '@/core/chat/store'
import { activarPush, revisarPush } from '@/core/chat/push'
import { esAppNativa } from '@/core/chat/pushNativo'
import { useCorreoStore } from '@/core/correo/store'
import { useCuentaStore } from '@/core/cuenta/store'
import { useAutorizacionesStore } from '@/core/autorizacion/store'
import { useAlertasAfectacionStore } from '@/core/afectacion/alertas'
import { useMetadataStore } from '@/core/metadata/sincronizacion'
import { detenerActividad, iniciarActividad } from '@/core/actividad/captura'
import EstacionTrabajoDialog from '@/features/acceso/EstacionTrabajoDialog.vue'
import AlertasAfectacionDialog from '@/features/afectacion/AlertasAfectacionDialog.vue'
import ChatAviso from '@/features/chat/ChatAviso.vue'
import { useVentanaChat } from '@/features/chat/ventana'
import SolicitarAutorizacionDialog from '@/shared/autorizacion/SolicitarAutorizacionDialog.vue'
import { LISTADO_DE_REGISTROS, REPORTES_ADJUNTABLES } from '@/shared/chat/integracion'
import { EDITOR_DE_APARIENCIA } from '@/shared/cuenta/integracion'
import AppHeader from './AppHeader.vue'
import ChatFlotante from './ChatFlotante.vue'
import NavArea from './navigation/NavArea.vue'
import Sidebar from './Sidebar.vue'
import SidebarLeft from './SidebarLeft.vue'
import SidebarRight from './SidebarRight.vue'
import SuplantacionAviso from './SuplantacionAviso.vue'
import { defineSidebarStore } from './sidebarStore'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const userMenus = useUserMenusStore()
const chat = useChatStore()
const correo = useCorreoStore()
const cuenta = useCuentaStore()
const metadata = useMetadataStore()
const ventana = useVentanaChat()
const autorizaciones = useAutorizacionesStore()
const alertas = useAlertasAfectacionStore()
/** Quien atiende afectaciones (o a los pilotos) recibe sus alertas (ADR-085). */
const ATIENDE_AFECTACIONES = ['piloto.logistica', 'piloto.administracion', 'afectacion.flota', 'afectacion.informatica', 'afectacion.insumos', 'afectacion.instalaciones', 'afectacion.supervisar']

// La ventana del chat (conversación, redactor, correo…) se baja al abrirla.
const ChatVentana = defineAsyncComponent(() => import('@/features/chat/ChatVentana.vue'))

// El selector de registros del chat usa el listado genérico (una feature no importa a otra).
provide(LISTADO_DE_REGISTROS, defineAsyncComponent(() => import('@/features/entity-crud/ListPage.vue')))

// La sección "Apariencia" de Mi cuenta edita el tema, que es del shell.
provide(EDITOR_DE_APARIENCIA, defineAsyncComponent(() => import('@/app/apariencia/EditorApariencia.vue')))

provide(REPORTES_ADJUNTABLES, [
  { id: 'cuadre-venta-boletos', nombre: 'Cuadre de venta', icono: 'request-quote-outline', componente: defineAsyncComponent(() => import('@/features/reporte/CuadreVentaBoletosPage.vue')) },
  { id: 'detalle-factura-boletos', nombre: 'Detalle de facturas', icono: 'receipt-long-outline', componente: defineAsyncComponent(() => import('@/features/reporte/DetalleFacturaBoletosPage.vue')) },
  { id: 'cuadre-voucher', nombre: 'Cuadre de voucher', icono: 'confirmation-number-outline', componente: defineAsyncComponent(() => import('@/features/reporte/CuadreVoucherPage.vue')) },
])

// Los menús llegan podados del backend: solo lo que el usuario puede abrir (ADR-049).
const acceso = useAccesoStore()
/**
 * Quien configura la aplicación publica al entrar las rutas con lo que exige
 * cada pantalla: con eso el backend poda menús y administración (ADR-049).
 */
async function sincronizarRutas() {
  if (!acceso.puede('config.editar')) return
  const resultado = await syncVueRoutes()
  if (!resultado.ok) console.warn('[vueRoutes] no se pudieron sincronizar las rutas:', resultado.error)
  else if (resultado.desconocidas.length) console.warn('[vueRoutes] capacidades que no están en el catálogo (esas pantallas no las abre nadie):', resultado.desconocidas)
}
// Con otros roles le puede tocar otra configuración de cada listado (ADR-043).
const dejarDeEscuchar = acceso.suscribir(() => {
  void userMenus.load()
  configuracionesVencidas()
})
/** Al volver a la pestaña, por si cambiaron sus accesos mientras no miraba. */
const alVolver = () => document.visibilityState === 'visible' && session.user && void acceso.cargar()
document.addEventListener('visibilitychange', alVolver)

/**
 * En la app del teléfono (no en el navegador) las notificaciones se piden al entrar,
 * una vez, como en las de pilotos y agencias; en el navegador siguen en Mi cuenta.
 */
async function asegurarPush() {
  if (!esAppNativa()) return
  const estado = await revisarPush().catch(() => 'no-disponible' as const)
  if (estado === 'apagadas') await activarPush().catch(() => undefined)
}

// Accesos, menús y chat del usuario: se cargan al entrar al shell y al cambiar de usuario.
// La metadata del cliente (ADR-036) se escucha mientras hay sesión.
watch(
  () => session.user,
  (user) => {
    chat.detener()
    correo.detener()
    metadata.detener()
    detenerActividad()
    alertas.limpiar()
    if (!user) {
      cuenta.limpiar()
      acceso.limpiar()
      return userMenus.clear()
    }
    void acceso.cargar().then(async () => {
      if (acceso.puede(ATIENDE_AFECTACIONES)) alertas.iniciar()
      await sincronizarRutas()
      await userMenus.load()
    })
    void cuenta.cargar()
    void autorizaciones.cargarResumen()
    // Suplantando con el chat bloqueado, ni el chat ni el correo del usuario se abren.
    void (session.suplantando ? acceso.asegurar() : Promise.resolve(null)).then((a) => {
      if (a?.suplantacion?.chat === 'bloquear') return
      void chat.iniciar().then(asegurarPush)
      void correo.iniciar()
    })
    metadata.iniciar()
    void iniciarActividad(router)
  },
  { immediate: true },
)
// La apariencia guardada en la cuenta llega con ella: sigue al usuario entre equipos.
const apariencia = useAparienciaStore()
watch(
  () => cuenta.cuenta,
  (c) => c && apariencia.recibirDeLaCuenta(c.apariencia),
)
// El centinela avisa por el canal del sistema: llegó un aviso, puede ser una alerta nueva.
watch(
  () => chat.noLeidosAvisosSistema,
  (n, antes) => n > antes && alertas.activa && void alertas.cargar(),
)
onBeforeUnmount(() => {
  alertas.detener()
  chat.detener()
  correo.detener()
  metadata.detener()
  detenerActividad()
  dejarDeEscuchar()
  document.removeEventListener('visibilitychange', alVolver)
})

// La cabecera (fija) pone sombra cuando el contenido ya se metió por debajo.
const areaPrincipal = ref<HTMLElement | null>(null)
const desplazado = ref(false)
function alDesplazar() {
  desplazado.value = (areaPrincipal.value?.scrollTop ?? 0) > 0
}

/** Panel propio de la ruta (`meta.panel`), con su propio store de ancho/modo. */
const panel = computed(() =>
  route.meta.panel ? defineAsyncComponent(route.meta.panel.component) : null,
)

/** Barra derecha: el panel de la ruta o, si no tiene, los menús del área derecha del usuario. */
const hasRightMenus = computed(() => userMenus.areas.sidebar_right.length > 0)
const hasRightSidebar = computed(() => Boolean(panel.value) || hasRightMenus.value)

const rightSidebar = computed(() => {
  if (!route.meta.panel) return defineSidebarStore('right')()
  const store = defineSidebarStore('right', `panel:${String(route.name)}`)()
  store.open = route.meta.panel.width ?? store.open
  return store
})

// Drawers (debajo de `lg`) --------------------------------------------------
const ui = useUiStore()
const leftSidebar = defineSidebarStore('left')()
const drawerOpen = computed(() => leftSidebar.drawer || (hasRightSidebar.value && rightSidebar.value.drawer))

function closeDrawers() {
  leftSidebar.drawer = false
  rightSidebar.value.drawer = false
}

// Uno a la vez; se cierran al navegar y al pasar a escritorio.
watch(
  () => leftSidebar.drawer,
  (open) => open && (rightSidebar.value.drawer = false),
)
watch(
  () => rightSidebar.value.drawer,
  (open) => open && (leftSidebar.drawer = false),
)
watch(() => route.fullPath, closeDrawers)
watch(
  () => ui.isMobile,
  (mobile) => !mobile && closeDrawers(),
)

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && drawerOpen.value) closeDrawers()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>
