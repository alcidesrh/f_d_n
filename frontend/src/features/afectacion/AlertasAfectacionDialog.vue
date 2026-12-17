<!--
  Alertas de afectaciones (ADR-085): las graves y urgentes que reportan los
  pilotos interrumpen la sesión de quien las atiende. No se cierra sin
  revisarlas: «Revisar» lleva a la afectación y las da por vistas en esta
  sesión. En la próxima vuelven a salir si siguen sin resolver.
-->
<template>
  <Dialog
    :visible="visible"
    modal
    :closable="false"
    :close-on-escape="false"
    :header="titulo"
    class="w-[min(32rem,calc(100vw-1rem))]"
  >
    <ul class="alertas">
      <li
        v-for="a in alertas.pendientes"
        :key="a.id"
        class="alerta"
        :style="{ '--acento': `var(--c-${a.prioridad === 'urgente' ? 'danger' : 'warning'})` }"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-semibold">
              {{ a.tipo }} <span class="font-normal text-muted-color">· #{{ a.id }}</span>
            </div>
            <div class="text-xs text-muted-color">
              {{ a.lugar }}<template v-if="a.reportadaPor"> · {{ a.reportadaPor }}</template> ·
              {{ hora(a.creadaEn) }}
            </div>
          </div>
          <Tag
            :value="PRIORIDADES[a.prioridad].etiqueta"
            :severity="PRIORIDADES[a.prioridad].severidad"
          />
        </div>
        <p v-if="a.partes.length" class="m-0 text-sm">
          <span class="text-muted-color">Partes:</span> {{ a.partes.join(', ') }}
        </p>
        <p class="m-0 line-clamp-3 text-sm whitespace-pre-line">{{ a.descripcion }}</p>
        <div class="flex justify-end">
          <Button label="Revisar" size="small" @click="revisar(a.id)" />
        </div>
      </li>
    </ul>
  </Dialog>
</template>

<script setup lang="ts">
import { router } from '@/app/router'
import { useAlertasAfectacionStore } from '@/core/afectacion/alertas'
import { PRIORIDADES } from '@/core/afectacion/reglas'

const alertas = useAlertasAfectacionStore()
const visible = computed(() => alertas.pendientes.length > 0)
const titulo = computed(() => {
  const n = alertas.pendientes.length
  const urgentes = alertas.pendientes.some((a) => a.prioridad === 'urgente')
  return n === 1
    ? urgentes
      ? 'Afectación urgente'
      : 'Afectación grave'
    : `${n} afectaciones por atender`
})

const formato = new Intl.DateTimeFormat('es-GT', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Guatemala',
})
const hora = (iso: string) => formato.format(new Date(iso))

/** Lleva a la afectación; las que estaban a la vista quedan revisadas en esta sesión. */
function revisar(id: number) {
  alertas.revisar(alertas.pendientes.map((a) => a.id))
  void router.push({ name: 'afectaciones', query: { vista: 'abiertas', id: String(id) } })
}
</script>

<style scoped>
.alertas {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: min(60vh, 30rem);
  overflow-y: auto;
}
.alerta {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-left: 4px solid var(--acento);
  border-radius: var(--p-content-border-radius);
}
</style>
