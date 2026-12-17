<!--
  Cancelar, Revertir, Chequear o mandar por Correo varios boletos a la vez:
  la lista de lo que se procesa (`core/boleto/lote.ts`), lo que haga falta
  (el motivo al cancelar, opcional y el mismo para todos; el correo de cada
  venta) y la cola: uno tras otro, cada uno queda hecho o con su error, y
  «Detener» corta después del que va. Lo que falló se puede reintentar.
  `listo` avisa cada vez que algo se hizo (para refrescar la lista).
-->
<template>
  <Dialog :visible="visible" modal :header="TITULOS[accion]" :closable="!procesando" :close-on-escape="!procesando" class="w-[min(36rem,calc(100vw-1rem))]" @update:visible="cerrar" @show="abrir">
    <div class="flex flex-col gap-3">
      <Message v-if="AVISOS[accion]" severity="info" :closable="false">{{ AVISOS[accion] }}</Message>
      <ol class="lista m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Boletos en cola">
        <li v-for="it in items" :key="it.clave" class="item" :class="`item--${estados[it.clave]?.estado ?? 'pendiente'}`">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="font-medium">{{ it.titulo }}</div>
              <div class="truncate text-xs text-muted-color">{{ it.detalle }}</div>
            </div>
            <ProgressSpinner v-if="estados[it.clave]?.estado === 'procesando'" class="!m-0 !size-5 shrink-0" stroke-width="6" aria-label="Procesando" />
            <icon v-else-if="estados[it.clave]?.estado === 'hecho'" name="check-circle" class="shrink-0 text-green-600" aria-label="Hecho" />
            <icon v-else-if="estados[it.clave]?.estado === 'error'" name="error" class="shrink-0 text-red-600" aria-label="No se pudo" />
          </div>
          <InputText v-if="accion === 'correo'" v-model="it.correo" type="email" inputmode="email" autocomplete="email" size="small" placeholder="Sin correo: no se envía" :disabled="procesando || estados[it.clave]?.estado === 'hecho'" :aria-label="`Correo de la ${it.titulo.toLowerCase()}`" fluid class="mt-1.5" />
          <div v-if="estados[it.clave]?.error" class="mt-1 text-xs text-red-600">{{ estados[it.clave]!.error }}</div>
        </li>
      </ol>
      <label v-if="accion === 'cancelar'" class="flex flex-col gap-1">
        <span class="text-sm font-medium">Motivo <span class="font-normal text-muted-color">(opcional, el mismo para todos)</span></span>
        <Textarea v-model="motivo" rows="2" auto-resize maxlength="200" placeholder="P. ej. los pasajeros avisaron que no viajan" :disabled="procesando" fluid />
      </label>
      <Message v-if="resumen" :severity="fallidos ? 'warn' : 'success'" :closable="false">{{ resumen }}</Message>
    </div>
    <template #footer>
      <Button v-if="procesando" label="Detener" severity="secondary" text :disabled="detener" @click="detener = true" />
      <Button v-else :label="resumen ? 'Cerrar' : 'Volver'" severity="secondary" text @click="cerrar(false)" />
      <Button v-if="porHacer.length" :label="botonProcesar" :severity="accion === 'cancelar' ? 'warn' : undefined" :loading="procesando" @click="procesar" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { chequearBoletos } from '@/core/abordaje/api'
import { cancelarBoleto, enviarBoletoPorCorreo, revertirBoleto } from '@/core/boleto/api'
import { type AccionLote, type ItemLote, itemsDeLote, resumenLote } from '@/core/boleto/lote'
import type { BoletoFila } from '@/core/boleto/types'
import { HttpError } from '@/core/http'

const props = defineProps<{ visible: boolean; accion: AccionLote; boletos: BoletoFila[] }>()
const emit = defineEmits<{ 'update:visible': [visible: boolean]; listo: [] }>()

const TITULOS: Record<AccionLote, string> = { cancelar: 'Cancelar boletos', revertir: 'Revertir cancelaciones', chequear: 'Chequear boletos', correo: 'Enviar boletos por correo' }
const AVISOS: Record<AccionLote, string> = {
  cancelar: 'Cada asiento queda libre para venderse otra vez. Las ventas, sus facturas y sus importes se conservan: no es una anulación y no se devuelve dinero.',
  revertir: 'Cada boleto vuelve a emitido si su asiento sigue libre.',
  chequear: 'Los pasajeros se presentaron a abordar: quedan chequeados (en tránsito si su salida ya inició).',
  correo: 'Va un correo por venta, con el PDF de todos sus boletos y los datos de la factura.',
}
const VERBOS: Record<AccionLote, [string, string]> = { cancelar: ['Cancelar', 'boleto'], revertir: ['Revertir', 'boleto'], chequear: ['Chequear', 'boleto'], correo: ['Enviar', 'correo'] }
const FALLOS: Record<AccionLote, string> = { cancelar: 'No se pudo cancelar.', revertir: 'No se pudo revertir.', chequear: 'No se pudo chequear.', correo: 'No se pudo enviar.' }

type Estado = 'pendiente' | 'procesando' | 'hecho' | 'error'
const items = ref<ItemLote[]>([])
const estados = reactive<Record<string, { estado: Estado; error?: string }>>({})
const motivo = ref('')
const procesando = ref(false)
const detener = ref(false)
const hechos = ref(0)
const fallidos = ref(0)
const resumen = ref('')

function abrir() {
  items.value = itemsDeLote(props.accion, props.boletos)
  for (const k of Object.keys(estados)) delete estados[k]
  motivo.value = ''
  resumen.value = ''
  hechos.value = fallidos.value = 0
}

/** Lo que falta (lo pendiente y lo que falló); por correo, solo con dirección. */
const porHacer = computed(() => items.value.filter((it) => estados[it.clave]?.estado !== 'hecho' && (props.accion !== 'correo' || it.correo.trim() !== '')))
const botonProcesar = computed(() => {
  const [verbo, cosa] = VERBOS[props.accion]
  const n = porHacer.value.length
  const reintento = porHacer.value.some((it) => estados[it.clave]?.estado === 'error')
  return `${reintento ? 'Reintentar' : verbo} ${n} ${n === 1 ? cosa : `${cosa}s`}`
})

function operar(it: ItemLote): Promise<unknown> {
  const b = it.boletos[0]!
  switch (props.accion) {
    case 'cancelar':
      return cancelarBoleto(b.id, motivo.value.trim())
    case 'revertir':
      return revertirBoleto(b.id)
    case 'chequear':
      return chequearBoletos(b.salidaId, { si: [b.id], no: [] })
    case 'correo':
      return enviarBoletoPorCorreo(b.id, it.correo.trim())
  }
}

/** La cola: uno tras otro, en el orden de la lista; «Detener» corta antes del siguiente. */
async function procesar() {
  procesando.value = true
  detener.value = false
  let alguno = false
  for (const it of porHacer.value) {
    if (detener.value) break
    estados[it.clave] = { estado: 'procesando' }
    try {
      await operar(it)
      estados[it.clave] = { estado: 'hecho' }
      alguno = true
    } catch (e) {
      estados[it.clave] = { estado: 'error', error: e instanceof HttpError ? e.message : FALLOS[props.accion] }
    }
  }
  procesando.value = false
  hechos.value = items.value.filter((it) => estados[it.clave]?.estado === 'hecho').length
  fallidos.value = items.value.filter((it) => estados[it.clave]?.estado === 'error').length
  resumen.value = resumenLote(props.accion, hechos.value, fallidos.value)
  if (alguno) emit('listo')
}

function cerrar(visible: boolean) {
  if (!visible && procesando.value) return
  emit('update:visible', visible)
}
</script>

<style scoped>
.lista {
  max-height: 45dvh;
  overflow-y: auto;
}
.item {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
}
.item--hecho {
  border-color: var(--p-green-300);
}
.item--error {
  border-color: var(--p-red-300);
}
</style>
