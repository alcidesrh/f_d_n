<!--
  Ícono de Material Symbols que la página no conoce al compilar (`@/iconos`), como el
  de cada enclave, elegido en la administración. El dibujo llega con su grupo; sin
  nombre, o si no existe, queda vacío, como mientras llega.
-->
<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" v-html="cuerpo" />
</template>

<script lang="ts">
import grupos from 'virtual:iconos'
import { cargadorIconos } from '@/iconos'

/** Uno para toda la página: cada grupo se pide una sola vez. */
const cargar = cargadorIconos(grupos)
</script>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{ nombre: string | null | undefined }>()
const cuerpo = ref('')

/** Si el nombre cambia antes de que llegue el dibujo, manda el último pedido. */
let ultimo = 0
async function dibujar() {
  const pedido = ++ultimo
  let dibujo: string | null = null
  try {
    dibujo = props.nombre ? await cargar(props.nombre) : null
  } catch {
    // Sin red: queda vacío hasta el próximo cambio.
  }
  if (pedido === ultimo) cuerpo.value = dibujo ?? ''
}

onMounted(dibujar)
watch(() => props.nombre, dibujar)
</script>
