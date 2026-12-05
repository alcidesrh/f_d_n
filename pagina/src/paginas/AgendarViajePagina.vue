<!--
  Agendar un viaje pospuesto («Mis compras»): por cada asiento pendiente, el
  cliente elige la nueva fecha, la salida y un asiento del mismo precio que
  pagó (`SelectorAsientoViaje` con `precio`). Sin cobro: la factura y la
  transacción de la tarjeta no cambian. Puede agendar solo algunos; los
  demás siguen pendientes.
-->
<template>
  <div class="contenedor flex max-w-3xl flex-col gap-4 py-6 md:py-10">
    <RouterLink :to="{ name: 'misCompras', params: { idioma: locale } }" class="flex items-center gap-1 text-sm font-medium text-marca-700 no-underline">
      <icon name="arrow-left" size="1rem" />{{ t('misCompras.titulo') }}
    </RouterLink>

    <Skeleton v-if="cargando" height="20rem" border-radius="1rem" />

    <section v-else-if="!viaje" class="panel flex flex-col items-center gap-3 py-8 text-center">
      <icon name="alert" size="2.5rem" class="text-acento-500" />
      <p class="m-0 font-medium">{{ error || t('agendar.noDisponible') }}</p>
      <RouterLink :to="{ name: 'misCompras', params: { idioma: locale } }" class="no-underline"><Button :label="t('misCompras.titulo')" /></RouterLink>
    </section>

    <section v-else-if="listo" class="panel flex flex-col gap-4">
      <div class="flex items-start gap-3">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><icon name="calendar-check" size="1.8rem" /></span>
        <div>
          <h1 class="m-0 text-2xl font-bold">{{ t('agendar.listo') }}</h1>
          <p class="m-0 mt-1 text-muted-color">{{ t('agendar.listoTexto') }}</p>
        </div>
      </div>
      <RouterLink :to="{ name: 'misCompras', params: { idioma: locale } }" class="no-underline"><Button :label="t('modificar.verCompras')" /></RouterLink>
    </section>

    <template v-else>
      <header>
        <h1 class="m-0 text-2xl font-bold text-marca-900">{{ t('agendar.titulo') }}</h1>
        <p class="m-0 mt-1 text-muted-color">{{ viaje.origen }} → {{ viaje.destino }} · ID {{ viaje.codigoBarras }}</p>
        <p class="m-0 mt-2 text-sm">{{ t('agendar.texto') }}</p>
      </header>

      <section class="panel flex flex-col gap-3">
        <h2 class="m-0 text-lg font-semibold">{{ t('modificar.susAsientos') }}</h2>
        <ul class="m-0 flex list-none flex-col gap-3 p-0">
          <li v-for="b in viaje.boletos" :key="b.id" class="flex flex-col gap-2 rounded-xl bg-surface-50 p-3 ring-1 ring-surface-200">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="m-0 flex items-center gap-1.5 font-semibold">
                  <icon name="pin" size="1rem" class="text-acento-700" />{{ t('pago.asiento', { numero: b.asiento }) }} · {{ t('modificar.clase', { clase: b.clase }) }}
                  <span v-if="b.precio" class="font-normal">{{ t('agendar.pagado', { precio: b.precio.texto }) }}</span>
                </p>
                <p class="m-0 text-sm text-muted-color line-through">
                  {{ b.trayecto.origen.nombre }} → {{ b.trayecto.destino.nombre }} · {{ fechaHora(b.salida.salidaOrigen) }}
                </p>
              </div>
              <Button v-if="b.agendable" size="small" :outlined="!!elegidos[b.id]" :disabled="enviando" @click="abrir(b)">
                <icon :name="elegidos[b.id] ? 'edit' : 'calendar'" size="1rem" /><span>{{ t(elegidos[b.id] ? 'agendar.cambiar' : 'agendar.elegir') }}</span>
              </Button>
            </div>
            <p v-if="!b.agendable && b.motivo" class="m-0 text-xs text-muted-color">{{ b.motivo }}</p>
            <div v-if="elegidos[b.id]" class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200">
              <div>
                <p class="m-0 flex items-center gap-1 font-semibold text-emerald-800">
                  <icon name="arrow-right" size="1rem" />{{ t('pago.asiento', { numero: elegidos[b.id]!.numero }) }} · {{ t('modificar.clase', { clase: elegidos[b.id]!.clase }) }}
                </p>
                <p class="m-0 text-sm">{{ elegidos[b.id]!.origen }} → {{ elegidos[b.id]!.destino }} · {{ fechaHora(elegidos[b.id]!.hora) }}</p>
              </div>
              <Button size="small" text severity="secondary" :disabled="enviando" :label="t('modificar.deshacer')" @click="delete elegidos[b.id]" />
            </div>
          </li>
        </ul>
      </section>

      <Message v-if="error" severity="error" :closable="false">
        <div>{{ error }}</div>
        <div v-if="errorDetalle" class="mt-1 text-sm opacity-90">{{ errorDetalle }}</div>
      </Message>

      <div>
        <Button size="large" class="boton-compra w-full sm:w-auto" :disabled="!Object.keys(elegidos).length" :loading="enviando" @click="confirmar">
          <icon name="check" size="1.1rem" /><span>{{ t('agendar.confirmar') }}</span>
        </Button>
      </div>
    </template>

    <Dialog
      v-model:visible="selectorAbierto"
      modal
      :header="boletoSelector ? t('agendar.elegirAsiento', { numero: boletoSelector.asiento }) : ''"
      :draggable="false"
      class="w-[min(46rem,calc(100vw-1rem))]"
      :pt="{ content: { class: 'pb-4' } }"
    >
      <template v-if="boletoSelector">
        <p v-if="boletoSelector.precio" class="m-0 mb-3 text-sm text-muted-color">{{ t('agendar.mismoPrecio', { precio: boletoSelector.precio.texto }) }}</p>
        <SelectorAsientoViaje
          :key="selectorClave"
          :origen="boletoSelector.trayecto.origen.id"
          :destino="boletoSelector.trayecto.destino.id"
          :dia="diaISO(new Date(boletoSelector.salida.salidaOrigen))"
          :tomados="tomados"
          :precio="boletoSelector.precio?.centavos"
          @elegido="elegir"
        />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import * as api from '@/api'
import SelectorAsientoViaje from '@/componentes/modificar/SelectorAsientoViaje.vue'
import { mensajeDeError } from '@/errores'
import { REGION, type Idioma } from '@/i18n'
import { guardarLlave, leerLlave } from '@/llave'
import { diaISO, fechaCorta, hora } from '@/modelo'
import { pedidoDeModificacion, tomadosEnModificacion, type AsientoDestino } from '@/modificacion'
import type { BoletoViaje, ViajeComprado } from '@/tipos'

const props = defineProps<{ viaje: number }>()
const { t, te, locale } = useI18n()
const region = computed(() => REGION[locale.value as Idioma])
const fechaHora = (iso: string) => `${fechaCorta(iso, region.value)}, ${hora(iso, region.value)}`

const cargando = ref(true)
const viaje = ref<ViajeComprado | null>(null)
const error = ref('')
const errorDetalle = ref('')
const enviando = ref(false)
const listo = ref(false)

/** Asiento elegido para cada boleto pendiente. */
const elegidos = reactive<Record<number, AsientoDestino>>({})
const tomados = computed(() => tomadosEnModificacion(Object.values(elegidos), []))

const boletoSelector = ref<BoletoViaje | null>(null)
const selectorAbierto = ref(false)
const selectorClave = ref(0)

function abrir(b: BoletoViaje) {
  boletoSelector.value = b
  selectorClave.value++
  selectorAbierto.value = true
}

function elegir(a: AsientoDestino) {
  if (!boletoSelector.value) return
  elegidos[boletoSelector.value.id] = a
  selectorAbierto.value = false
  error.value = ''
}

onMounted(async () => {
  const llave = leerLlave()
  try {
    if (!llave) return
    const r = await api.misCompras(llave)
    guardarLlave(r.llave)
    const v = r.pendientes.find((x) => x.id === props.viaje) ?? null
    viaje.value = v?.agendable ? v : null
    if (v && !v.agendable) error.value = v.motivo ?? ''
  } catch (e) {
    if (e instanceof api.ErrorPublico && e.estado === 401) guardarLlave(null)
    error.value = mensajeDeError(e, t, te).titulo
  } finally {
    cargando.value = false
  }
})

async function confirmar() {
  const llave = leerLlave()
  if (!llave || !viaje.value) return
  enviando.value = true
  error.value = ''
  errorDetalle.value = ''
  try {
    await api.agendar(llave, viaje.value.id, pedidoDeModificacion(elegidos, []).cambios)
    listo.value = true
  } catch (e) {
    const m = mensajeDeError(e, t, te)
    error.value = m.titulo
    errorDetalle.value = m.detalle ?? ''
  } finally {
    enviando.value = false
  }
}
</script>
