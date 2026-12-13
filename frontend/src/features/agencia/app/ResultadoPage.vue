<!--
  Estado de la venta (ADR-086), ruta `/agencia/resultado`: si se registró, a
  quién se envió el boleto y el enlace a la venta en «Ventas». Si un tramo no
  se pudo vender, el motivo y la opción de reintentar (lo ya vendido no se repite).
-->
<template>
  <div v-if="r" class="mx-auto flex w-full max-w-xl flex-col items-center gap-4 py-6 text-center">
    <icon :name="r.error ? 'error-outline' : 'check-circle-outline'" size="4rem" :color="r.error ? 'text-red-500' : 'text-green-600'" />
    <h2 class="m-0 text-xl font-semibold">{{ titulo }}</h2>

    <Message v-if="r.error" severity="error" :closable="false" class="w-full text-left">{{ r.error }}</Message>

    <p v-if="r.correo" class="m-0">Boleto enviado a: <strong class="break-all">{{ r.correo }}</strong></p>
    <Message v-if="r.errorCorreo" severity="warn" :closable="false" class="w-full text-left">{{ r.errorCorreo }} Puede enviarlo desde «Ventas».</Message>

    <RouterLink v-for="v in r.ventas" :key="v.id" :to="{ name: 'agencia-ventas', query: { venta: String(v.id) } }" class="flex items-center gap-1 text-primary no-underline">
      Boleto guardado en ventas<template v-if="r.ventas.length > 1"> (#{{ v.id }})</template>
      <icon name="open-in-new" color="text-current" />
    </RouterLink>

    <div class="flex w-full flex-col gap-2 pt-2">
      <Button v-if="r.error" label="Reintentar" @click="router.push({ name: 'agencia-detalle' })" />
      <Button :severity="r.error ? 'secondary' : undefined" :outlined="!!r.error" label="Nueva venta" @click="nueva" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVentaAgenciaStore } from './store'

const store = useVentaAgenciaStore()
const router = useRouter()
const r = computed(() => store.resultado)

const titulo = computed(() => {
  if (!r.value) return ''
  if (!r.value.error) return r.value.ventas.length > 1 ? 'Ida y regreso vendidos' : 'Venta registrada'
  return r.value.ventas.length ? 'Se vendió solo una parte' : 'No se pudo vender'
})

function nueva() {
  store.nuevaVenta()
  void router.push({ name: 'agencia' })
}

onMounted(() => {
  if (!r.value) void router.replace({ name: 'agencia' })
})
</script>
