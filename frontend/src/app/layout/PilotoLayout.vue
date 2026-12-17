<!--
  Diseño de la app de pilotos (ADR-085): cabecera corta y pestañas abajo
  (Avisos, Reportar, Salidas, Chat). Sin menús ni barras laterales: el piloto
  solo abre sus pantallas y el chat. Como `AppShell`, carga los accesos, la
  cuenta y el chat del usuario, y activa las notificaciones del teléfono.
-->
<template>
  <div class="piloto flex h-full w-full flex-col bg-surface-50 text-surface-900">
    <header class="piloto-cabecera flex items-center justify-between gap-2 border-b border-surface-200 bg-surface-0 px-4 py-2">
      <span class="flex min-w-0 items-center gap-2 font-semibold"><icon name="directions-bus-outline" />{{ titulo }}</span>
      <Button severity="secondary" text size="small" label="Salir" aria-label="Cerrar sesión" @click="salir">
        <template #icon><icon name="logout" class="mr-1" /></template>
      </Button>
    </header>

    <div v-if="avisoTelefono" class="flex items-center gap-2 border-b border-surface-200 bg-yellow-50 px-4 py-2 text-sm text-yellow-900" role="status">
      <icon name="notifications-off-outline" class="shrink-0" />
      <span class="min-w-0 flex-1">{{ avisoTelefono }}</span>
      <Button v-if="estadoTelefono !== 'no-disponible'" size="small" :label="estadoTelefono === 'apagadas' ? 'Activar' : 'Reintentar'" :loading="activandoTelefono" @click="asegurarPush" />
    </div>

    <main class="min-h-0 flex-1 overflow-y-auto p-3">
      <slot />
    </main>

    <nav class="piloto-pestanas grid grid-cols-4 border-t border-surface-200 bg-surface-0" aria-label="Secciones">
      <RouterLink v-for="p in PESTANAS" :key="p.nombre" :to="{ name: p.nombre }" class="piloto-pestana" :class="{ activa: activa(p) }">
        <span class="relative">
          <icon :name="p.icono" size="1.5rem" />
          <span v-if="insignia(p)" class="piloto-insignia">{{ insignia(p) }}</span>
        </span>
        <span class="text-xs">{{ p.etiqueta }}</span>
      </RouterLink>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { salirDeStores } from '@/core/auth/alcanceSesion'
import { useSessionStore } from '@/core/auth/session'
import { useAccesoStore } from '@/core/acceso/store'
import { activarPush, desactivarPush, type EstadoPush, revisarPush } from '@/core/chat/push'
import { esAppNativa, progresoNativo } from '@/core/chat/pushNativo'
import { useChatStore } from '@/core/chat/store'
import { useCuentaStore } from '@/core/cuenta/store'

interface Pestana {
  nombre: string
  etiqueta: string
  icono: string
  /** Prefijo de las rutas que la marcan activa. */
  prefijo: string
}

const PESTANAS: Pestana[] = [
  { nombre: 'piloto', etiqueta: 'Avisos', icono: 'notifications-outline', prefijo: '/piloto/avisos' },
  { nombre: 'piloto-reportar', etiqueta: 'Reportar', icono: 'report-outline', prefijo: '/piloto/reportar' },
  { nombre: 'piloto-salidas', etiqueta: 'Salidas', icono: 'calendar-month-outline', prefijo: '/piloto/salidas' },
  { nombre: 'chat', etiqueta: 'Chat', icono: 'forum-outline', prefijo: '/chat' },
]

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const acceso = useAccesoStore()
const cuenta = useCuentaStore()
const chat = useChatStore()

const titulo = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : 'Pilotos'))

function activa(p: Pestana): boolean {
  return p.nombre === 'piloto' ? route.path === '/piloto' || route.path.startsWith(p.prefijo) : route.path.startsWith(p.prefijo)
}

function insignia(p: Pestana): string | null {
  const n = p.nombre === 'piloto' ? chat.noLeidosAvisosSistema : p.nombre === 'chat' ? chat.noLeidosConversaciones : 0
  return n > 0 ? (n > 99 ? '99+' : String(n)) : null
}

/**
 * Sin notificaciones el piloto no se entera de sus salidas: se piden al entrar
 * y, si quedan apagadas o fallan, una barra lo dice con un botón para
 * reintentar (con el error, para saber qué falló en ese teléfono).
 */
const estadoTelefono = ref<EstadoPush | 'error' | null>(null)
const errorTelefono = ref('')
const activandoTelefono = ref(false)

const avisoTelefono = computed(() => {
  switch (estadoTelefono.value) {
    case 'apagadas':
      return 'Las notificaciones están apagadas: no le avisarán de sus salidas con la app cerrada.'
    case 'bloqueadas':
      return 'Las notificaciones están bloqueadas: permítalas en Ajustes del teléfono → Aplicaciones → FDN Pilotos y toque Reintentar.'
    case 'no-disponible':
      return 'El servidor no tiene las notificaciones configuradas.'
    case 'error':
      return `No se pudieron activar las notificaciones: ${errorTelefono.value}`
    default:
      return null
  }
})

/** Pedir el permiso espera al piloto; el resto no debería tardar. Si se traba, se dice en qué paso. */
const LIMITE_MS = 30_000

function conLimite<T>(promesa: Promise<T>): Promise<T> {
  let espera: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<never>((_, rechazar) => {
    espera = setTimeout(() => rechazar(new Error('el teléfono no respondió')), LIMITE_MS)
  })
  return Promise.race([promesa, limite]).finally(() => clearTimeout(espera))
}

async function asegurarPush() {
  if (!esAppNativa() || activandoTelefono.value) return
  activandoTelefono.value = true
  try {
    let estado = await conLimite(revisarPush())
    if (estado === 'apagadas') estado = await conLimite(activarPush())
    estadoTelefono.value = estado
  } catch (e) {
    const mensaje = e instanceof Error && e.message ? e.message : String(e)
    errorTelefono.value = progresoNativo.paso ? `${mensaje} (al ${progresoNativo.paso})` : mensaje
    estadoTelefono.value = 'error'
  } finally {
    activandoTelefono.value = false
  }
}

watch(
  () => session.user,
  (user) => {
    chat.detener()
    if (!user) {
      estadoTelefono.value = null
      cuenta.limpiar()
      acceso.limpiar()
      return
    }
    void acceso.cargar()
    void cuenta.cargar()
    void chat.iniciar().then(asegurarPush)
  },
  { immediate: true },
)
onBeforeUnmount(() => chat.detener())

async function salir() {
  await desactivarPush().catch(() => undefined)
  await chat.salirDeLinea()
  await session.logout()
  await router.push({ name: 'login' })
  salirDeStores()
}
</script>

<style scoped>
.piloto {
  height: 100dvh;
}
.piloto-cabecera {
  padding-top: calc(0.5rem + env(safe-area-inset-top));
}
.piloto-pestanas {
  padding-bottom: env(safe-area-inset-bottom);
}
.piloto-pestana {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.125rem;
  padding: 0.5rem 0;
  color: var(--p-text-muted-color);
  text-decoration: none;
}
.piloto-pestana.activa {
  color: var(--p-primary-color);
}
.piloto-insignia {
  position: absolute;
  top: -0.35rem;
  right: -0.75rem;
  min-width: 1.1rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: var(--p-red-500);
  color: white;
  font-size: 0.65rem;
  line-height: 1.1rem;
  text-align: center;
}
</style>
