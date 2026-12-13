<!--
  Rutas de la agencia (ADR-086), ruta `/agencia/rutas`: las rutas en las que
  vende. Se eligen al primer inicio y se pueden cambiar cuando quiera; valen
  para todos los usuarios de la agencia.
-->
<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <p class="m-0 text-sm text-muted-color">
      {{ store.primeraVez ? 'Elija las rutas en las que vende su agencia. Podrá cambiarlas después.' : 'Las rutas en las que vende su agencia. Valen para todos sus usuarios.' }}
    </p>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-if="!store.rutas" height="12rem" />
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
      <li v-for="r in store.rutas.rutas" :key="r.id">
        <label class="flex items-center gap-3 rounded-lg border border-surface-200 bg-surface-0 px-3 py-3">
          <Checkbox v-model="marcadas" :value="r.id" />
          <span class="flex min-w-0 flex-col">
            <span class="font-medium">{{ r.siglas }}</span>
            <span class="truncate text-xs text-muted-color">{{ r.nombre }}</span>
          </span>
        </label>
      </li>
    </ul>
    <div class="sticky bottom-0 flex gap-2 bg-surface-50 py-2">
      <Button v-if="!store.primeraVez" class="flex-1" severity="secondary" outlined label="Cancelar" @click="router.back()" />
      <Button class="flex-1" label="Guardar" :disabled="!marcadas.length" :loading="guardando" @click="guardar" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { notify } from '@/core/notify'
import { errorVenta } from '@/core/venta/api'
import { useVentaAgenciaStore } from './store'

const store = useVentaAgenciaStore()
const router = useRouter()
const marcadas = ref<number[]>([])
const guardando = ref(false)
const error = ref('')

async function guardar() {
  guardando.value = true
  error.value = ''
  try {
    await store.guardarRutas(marcadas.value)
    notify.success('Rutas guardadas')
    await router.replace({ name: 'agencia' })
  } catch (e) {
    error.value = errorVenta(e)?.error ?? 'No se pudieron guardar las rutas.'
  } finally {
    guardando.value = false
  }
}

onMounted(async () => {
  try {
    if (!store.rutas) await store.cargarRutas()
    marcadas.value = [...store.elegidas]
  } catch (e) {
    error.value = errorVenta(e)?.error ?? 'No se pudieron cargar las rutas.'
  }
})
</script>
