<!--
  Ventas de la agencia (ADR-086), ruta `/agencia/ventas`: las del día, las
  últimas primero, de todos los usuarios de la agencia. Filtros por día, ruta
  y usuario. Cada fila se puede ver (el boleto) y enviar por correo.
  `?venta=` resalta y abre una venta (el enlace de «Boleto guardado en ventas»).
-->
<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
      <Select v-model="ruta" :options="opcionesRuta" option-label="label" option-value="value" class="col-span-2 w-full min-w-0" label-class="truncate" aria-label="Ruta" />
      <DatePicker v-model="dia" date-format="D d/mm" :max-date="new Date()" show-icon icon-display="input" input-class="w-full" class="w-full min-w-0" aria-label="Día" />
      <Select v-model="usuario" :options="opcionesUsuario" option-label="label" option-value="value" class="w-full min-w-0" label-class="truncate" aria-label="Usuario" />
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-if="cargando && !ventas.length">
      <Skeleton v-for="i in 3" :key="i" height="4rem" />
    </template>
    <p v-else-if="!ventas.length" class="m-0 py-8 text-center text-sm text-muted-color">No hay ventas este día.</p>
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
      <li v-for="v in ventas" :key="v.id" class="venta" :class="{ resaltada: v.id === resaltada, 'opacity-60': v.anulada }">
        <span class="flex min-w-0 flex-col">
          <span class="flex items-baseline gap-2">
            <span class="font-semibold">{{ v.ruta.siglas }}</span>
            <span class="text-sm">{{ v.asientos }} {{ v.asientos === 1 ? 'asiento' : 'asientos' }}</span>
            <Tag v-if="v.anulada" severity="secondary" value="Anulada" class="!text-xs" />
          </span>
          <span class="text-xs text-muted-color">Sale {{ fechaHora(v.salida) }}</span>
          <span class="text-xs text-muted-color">Vendida {{ hora(v.creada) }} · {{ v.usuario?.username ?? '—' }}</span>
        </span>
        <span class="flex shrink-0 gap-1">
          <Button text rounded aria-label="Ver boleto" @click="ver(v.id)"><template #icon><icon name="visibility-outline" /></template></Button>
          <Button text rounded aria-label="Enviar boleto" :disabled="v.anulada" @click="enviar(v.id)"><template #icon><icon name="send-outline" /></template></Button>
        </span>
      </li>
    </ul>

    <BoletoDialog v-model:visible="viendo" :venta="ventaVista" />

    <Dialog v-model:visible="enviando" modal header="Enviar boleto" class="w-[22rem] max-w-[95vw]">
      <form class="flex flex-col gap-2" @submit.prevent="mandar">
        <label for="agencia-enviar-correo" class="text-sm">Correo</label>
        <InputText id="agencia-enviar-correo" v-model="correo" type="email" inputmode="email" autocomplete="email" autofocus :invalid="correo !== '' && !correoValido(correo)" />
        <div class="flex justify-end gap-2 pt-2">
          <Button type="button" severity="secondary" outlined label="Cancelar" @click="enviando = false" />
          <Button type="submit" label="Enviar" :disabled="!correo.trim() || !correoValido(correo)" :loading="mandando" />
        </div>
      </form>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { enviarBoletoAgencia, fetchVentasAgencia } from '@/core/agencia/appApi'
import type { VentaAgenciaFila } from '@/core/agencia/appTypes'
import { correoValido } from '@/core/agencia/appVenta'
import { notify } from '@/core/notify'
import { errorVenta } from '@/core/venta/api'
import { diaISO, hora } from '@/core/venta/modelo'
import BoletoDialog from './BoletoDialog.vue'
import { useVentaAgenciaStore } from './store'

const store = useVentaAgenciaStore()
const route = useRoute()

const dia = ref(new Date())
const ruta = ref<number | null>(null)
const usuario = ref<number | null>(null)
const ventas = ref<VentaAgenciaFila[]>([])
const usuarios = ref<Array<{ id: number; username: string }>>([])
const cargando = ref(false)
const error = ref('')
const resaltada = ref<number | null>(null)

const opcionesRuta = computed(() => [{ label: 'Todas las rutas', value: null }, ...(store.rutas?.rutas ?? []).filter((r) => store.elegidas.includes(r.id)).map((r) => ({ label: r.nombre, value: r.id }))])
const opcionesUsuario = computed(() => [{ label: 'Todos', value: null }, ...usuarios.value.map((u) => ({ label: u.username, value: u.id }))])

const fechaHora = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Guatemala' }).format(new Date(iso)) : '—'

let pedido = 0
async function cargar() {
  const n = ++pedido
  cargando.value = true
  error.value = ''
  try {
    const r = await fetchVentasAgencia({ fecha: diaISO(dia.value), ruta: ruta.value, usuario: usuario.value })
    if (n !== pedido) return
    ventas.value = r.ventas
    usuarios.value = r.usuarios
  } catch (e) {
    if (n === pedido) error.value = errorVenta(e)?.error ?? 'No se pudieron cargar las ventas.'
  } finally {
    if (n === pedido) cargando.value = false
  }
}
watch([dia, ruta, usuario], cargar)

// Ver
const viendo = ref(false)
const ventaVista = ref<number | null>(null)
function ver(id: number) {
  ventaVista.value = id
  viendo.value = true
}

// Enviar
const enviando = ref(false)
const mandando = ref(false)
const correo = ref('')
const ventaAEnviar = ref<number | null>(null)
function enviar(id: number) {
  ventaAEnviar.value = id
  correo.value = ''
  enviando.value = true
}
async function mandar() {
  if (!ventaAEnviar.value || !correoValido(correo.value) || !correo.value.trim()) return
  mandando.value = true
  try {
    await enviarBoletoAgencia(ventaAEnviar.value, correo.value.trim())
    notify.success(`Boleto enviado a ${correo.value.trim()}`)
    enviando.value = false
  } catch (e) {
    notify.error(errorVenta(e)?.error ?? 'No se pudo enviar el boleto.')
  } finally {
    mandando.value = false
  }
}

onMounted(async () => {
  if (!store.rutas) void store.cargarRutas().catch(() => undefined)
  const id = Number(route.query.venta)
  if (id > 0) resaltada.value = id
  await cargar()
})
</script>

<style scoped>
.venta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.25rem 0.5rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  background: var(--p-content-background);
}
.venta.resaltada {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 1px var(--p-primary-color);
}
</style>
