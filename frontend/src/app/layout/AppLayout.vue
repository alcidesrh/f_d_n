<template>
  <BlankLayout v-if="route.meta.layout === 'blank'"><slot /></BlankLayout>
  <PilotoLayout v-else-if="appPiloto"><slot /></PilotoLayout>
  <AppShell v-else><slot /></AppShell>
</template>

<script setup lang="ts">
import { esAppPiloto } from '@/core/piloto/app'
import AppShell from './AppShell.vue'
import BlankLayout from './BlankLayout.vue'
import PilotoLayout from './PilotoLayout.vue'

const route = useRoute()
// En el APK de pilotos (ADR-085) todo lo que no es público usa su diseño.
const appPiloto = esAppPiloto()
</script>
