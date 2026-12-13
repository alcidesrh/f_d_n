<!--
  Diseño de la app de agencias (ADR-086): cabecera corta con el saldo de la
  agencia y pestañas abajo (Vender, Ventas, Depósito, Chat). Sin menús ni
  barras laterales. Como `AppShell`, carga los accesos, la cuenta y el chat del
  usuario, y activa las notificaciones del teléfono.
-->
<template>
  <div class="agencia flex h-full w-full flex-col bg-surface-50 text-surface-900">
    <header class="agencia-cabecera flex items-center justify-between gap-2 border-b border-surface-200 bg-surface-0 px-4 py-2">
      <span class="flex min-w-0 items-center gap-2 font-semibold"><icon name="confirmation-number-outline" />{{ titulo }}</span>
      <span v-if="saldo" class="ml-auto text-xs text-muted-color">Saldo <strong class="tabular-nums text-surface-900">{{ saldo }}</strong></span>
      <Button severity="secondary" text size="small" label="Salir" aria-label="Cerrar sesión" @click="salir">
        <template #icon><icon name="logout" class="mr-1" /></template>
      </Button>
    </header>

    <main class="min-h-0 flex-1 overflow-y-auto p-3">
      <slot />
    </main>

    <nav class="agencia-pestanas grid grid-cols-4 border-t border-surface-200 bg-surface-0" aria-label="Secciones">
      <RouterLink v-for="p in PESTANAS" :key="p.nombre" :to="{ name: p.nombre }" class="agencia-pestana" :class="{ activa: activa(p) }">
        <span class="relative">
          <icon :name="p.icono" size="1.5rem" />
          <span v-if="insignia(p)" class="agencia-insignia">{{ insignia(p) }}</span>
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
import { activarPush, desactivarPush, revisarPush } from '@/core/chat/push'
import { useChatStore } from '@/core/chat/store'
import { useCuentaStore } from '@/core/cuenta/store'
import { useVentaAgenciaStore } from '@/features/agencia/app/store'

interface Pestana {
  nombre: string
  etiqueta: string
  icono: string
  /** Prefijo de las rutas que la marcan activa. */
  prefijo: string
}

const PESTANAS: Pestana[] = [
  { nombre: 'agencia', etiqueta: 'Vender', icono: 'confirmation-number-outline', prefijo: '/agencia' },
  { nombre: 'agencia-ventas', etiqueta: 'Ventas', icono: 'receipt-long-outline', prefijo: '/agencia/ventas' },
  { nombre: 'agencia-deposito', etiqueta: 'Depósito', icono: 'savings-outline', prefijo: '/agencia/deposito' },
  { nombre: 'chat', etiqueta: 'Chat', icono: 'forum-outline', prefijo: '/chat' },
]

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const acceso = useAccesoStore()
const cuenta = useCuentaStore()
const chat = useChatStore()

const venta = useVentaAgenciaStore()

const titulo = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : 'Agencias'))
const saldo = computed(() => venta.contexto?.agencia?.saldo.texto ?? null)

/** «Vender» cubre todo el flujo de venta (`/agencia/...`) salvo las otras pestañas. */
function activa(p: Pestana): boolean {
  if (p.nombre !== 'agencia') return route.path.startsWith(p.prefijo)
  return route.path.startsWith('/agencia') && !PESTANAS.some((o) => o.nombre !== 'agencia' && route.path.startsWith(o.prefijo))
}

function insignia(p: Pestana): string | null {
  const n = p.nombre === 'chat' ? chat.noLeidosConversaciones : 0
  return n > 0 ? (n > 99 ? '99+' : String(n)) : null
}

/** Sin notificaciones no llegan los mensajes del chat: se piden al entrar, una vez. */
async function asegurarPush() {
  const estado = await revisarPush().catch(() => 'no-disponible' as const)
  if (estado === 'apagadas') await activarPush().catch(() => undefined)
}

watch(
  () => session.user,
  (user) => {
    chat.detener()
    if (!user) {
      cuenta.limpiar()
      acceso.limpiar()
      return
    }
    void acceso.cargar()
    void cuenta.cargar()
    void venta.cargarContexto()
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
.agencia {
  height: 100dvh;
}
.agencia-cabecera {
  padding-top: calc(0.5rem + env(safe-area-inset-top));
}
.agencia-pestanas {
  padding-bottom: env(safe-area-inset-bottom);
}
.agencia-pestana {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.125rem;
  padding: 0.5rem 0;
  color: var(--p-text-muted-color);
  text-decoration: none;
}
.agencia-pestana.activa {
  color: var(--p-primary-color);
}
.agencia-insignia {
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
