<!--
  Pago de un enlace de cobro (ADR-077): quien lo recibió paga con tarjeta a
  la empresa del enlace lo que escriba, sin boletos. El enlace dice hasta
  cuándo vale y a nombre de quién sale la factura (si lleva). Se paga una
  sola vez: pagado, muestra el comprobante. El pago puede tener pasos de
  3-D Secure, como el de los boletos: tras cada uno se vuelve a enviar con
  `continuar`. Los datos de la tarjeta solo viven en esta página.
-->
<template>
  <div class="contenedor flex max-w-3xl flex-col gap-4 py-6 md:py-10">
    <Skeleton v-if="cargando" height="24rem" border-radius="1rem" />

    <section v-else-if="aviso" class="panel flex flex-col items-center gap-3 py-8 text-center">
      <icon :name="aviso.icono" size="2.5rem" class="text-acento-500" />
      <p class="m-0 font-medium">{{ aviso.texto }}</p>
      <Button v-if="aviso.reintentar" :label="t('comun.reintentar')" severity="secondary" outlined @click="cargar" />
    </section>

    <!-- Pagado: el comprobante. -->
    <section v-else-if="enlace?.pago" class="panel flex flex-col gap-5">
      <div class="flex items-start gap-3">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><icon name="check" size="1.8rem" /></span>
        <div>
          <h1 class="m-0 text-2xl font-bold">{{ t('cobro.listo') }}</h1>
          <p class="m-0 mt-1 text-muted-color">{{ t('cobro.listoTexto', { empresa: enlace.empresa }) }}</p>
        </div>
      </div>
      <dl class="m-0 grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-xl bg-surface-50 p-4 text-sm ring-1 ring-surface-200 sm:grid-cols-2">
        <div><dt class="text-muted-color">{{ t('cobro.monto') }}</dt><dd class="m-0 text-lg font-bold">{{ quetzales(enlace.pago.monto.centavos, region) }}</dd></div>
        <div><dt class="text-muted-color">{{ t('cobro.concepto') }}</dt><dd class="m-0 font-medium">{{ enlace.pago.concepto }}</dd></div>
        <div><dt class="text-muted-color">{{ t('cobro.autorizacion') }}</dt><dd class="m-0 font-medium tabular-nums">{{ enlace.pago.autorizacion ?? '—' }}</dd></div>
        <div><dt class="text-muted-color">{{ t('cobro.tarjetaUsada') }}</dt><dd class="m-0 font-medium">{{ enlace.pago.tarjeta }}</dd></div>
        <div><dt class="text-muted-color">{{ t('cobro.fecha') }}</dt><dd class="m-0 font-medium">{{ fechaYHora(enlace.pago.fecha) }}</dd></div>
        <div v-if="enlace.factura"><dt class="text-muted-color">{{ t('pago.factura') }}</dt><dd class="m-0 font-medium">{{ enlace.factura.nombre }} · NIT {{ enlace.factura.nit }}</dd></div>
      </dl>
      <a v-if="enlace.pago.factura?.pdf" :href="enlace.pago.factura.pdf" target="_blank" rel="noopener" class="self-start no-underline">
        <Button severity="secondary" outlined><icon name="receipt" size="1.1rem" /><span>{{ t('cobro.verFactura') }}</span></Button>
      </a>
      <p v-else-if="enlace.pago.facturaPendiente" class="m-0 text-sm text-muted-color">{{ t('cobro.facturaPendiente') }}</p>
      <p class="m-0 flex items-center gap-1.5 text-sm text-muted-color"><icon name="info" size="1rem" />{{ t('cobro.guarde') }}</p>
    </section>

    <template v-else-if="enlace">
      <header class="flex flex-col gap-1">
        <h1 class="m-0 text-2xl font-bold">{{ t('cobro.titulo', { empresa: enlace.empresa }) }}</h1>
        <p class="m-0 text-muted-color">{{ t('cobro.intro') }}</p>
        <p class="m-0 flex items-center gap-1.5 text-sm text-muted-color"><icon name="clock" size="1rem" />{{ t('cobro.vence', { fecha: fechaYHora(enlace.expira) }) }}</p>
      </header>

      <FormKit id="cobro" v-model="datos" type="form" :actions="false" :incomplete-message="t('pago.revise')" form-class="flex flex-col gap-4" @submit="pagar">
        <section class="panel">
          <h2 class="m-0 mb-1 flex items-center gap-2 text-lg font-semibold"><icon name="receipt" class="text-marca-700" />{{ t('cobro.pago') }}</h2>
          <p class="m-0 mb-4 text-sm text-muted-color">
            {{ enlace.factura ? t('cobro.conFactura', { nombre: enlace.factura.nombre, nit: enlace.factura.nit }) : t('cobro.sinFactura') }}
          </p>
          <div class="grid grid-cols-1 gap-x-4 md:grid-cols-[12rem_minmax(0,1fr)]">
            <FormKit
              type="InputText"
              name="monto"
              :label="t('cobro.monto')"
              :help="t('cobro.montoAyuda', { maximo: quetzales(enlace.maximo.centavos, region) })"
              validation="required|monto|tope"
              :validation-rules="{ monto: montoValido, tope: montoBajoTope }"
              :validation-messages="{ monto: t('cobro.montoInvalido'), tope: t('cobro.montoMaximo', { maximo: quetzales(enlace.maximo.centavos, region) }) }"
              inputmode="decimal"
              placeholder="0.00"
              fluid
            />
            <FormKit type="InputText" name="concepto" :label="t('cobro.concepto')" :help="t('cobro.conceptoAyuda')" validation="required" maxlength="120" fluid />
          </div>
        </section>

        <section class="panel">
          <h2 class="m-0 mb-4 flex items-center gap-2 text-lg font-semibold"><icon name="users" class="text-marca-700" />{{ t('pago.datos') }}</h2>
          <div class="grid grid-cols-1 gap-x-4 md:grid-cols-2">
            <FormKit type="InputText" name="nombre" :label="t('pago.nombre')" validation="required" maxlength="100" fluid autocomplete="given-name" />
            <FormKit type="InputText" name="apellido" :label="t('pago.apellido')" maxlength="100" fluid autocomplete="family-name" />
            <FormKit type="InputText" name="correo" :label="t('pago.email')" :help="t('cobro.emailAyuda')" validation="required|email" fluid autocomplete="email" inputmode="email" />
            <FormKit type="InputText" name="telefono" :label="t('pago.telefono')" maxlength="30" fluid autocomplete="tel" inputmode="tel" />
          </div>
        </section>

        <section class="panel">
          <h2 class="m-0 mb-1 flex items-center gap-2 text-lg font-semibold"><icon name="credit-card" class="text-marca-700" />{{ t('pago.tarjeta') }}</h2>
          <p class="m-0 mb-4 text-sm text-muted-color">{{ t('pago.tarjetaAyuda') }}</p>
          <div class="grid grid-cols-2 gap-x-4">
            <FormKit type="InputText" name="titular" :label="t('pago.titular')" validation="required" fluid autocomplete="cc-name" outer-class="col-span-2 md:col-span-1" />
            <FormKit
              type="InputText"
              name="numero"
              :label="t('pago.numero')"
              validation="required|tarjeta"
              :validation-rules="{ tarjeta: tarjetaValida }"
              :validation-messages="{ tarjeta: t('pago.tarjetaInvalida') }"
              fluid
              autocomplete="cc-number"
              inputmode="numeric"
              outer-class="col-span-2 md:col-span-1"
            />
            <FormKit
              type="InputMask"
              name="expira"
              :label="t('pago.vence')"
              mask="99/99"
              placeholder="MM/AA"
              validation="required|vigente"
              :validation-rules="{ vigente }"
              :validation-messages="{ vigente: t('pago.venceInvalida') }"
              fluid
              autocomplete="cc-exp"
              inputmode="numeric"
              outer-class="col-span-2 sm:col-span-1"
            />
            <FormKit
              type="InputText"
              name="cvv"
              :label="t('pago.cvv')"
              validation="required|cvv"
              :validation-rules="{ cvv: cvvValido }"
              :validation-messages="{ cvv: t('pago.cvvInvalido') }"
              fluid
              autocomplete="cc-csc"
              inputmode="numeric"
              maxlength="4"
              outer-class="col-span-2 sm:col-span-1"
            />
          </div>
        </section>

        <section class="panel">
          <h2 class="m-0 mb-1 flex items-center gap-2 text-lg font-semibold"><icon name="map-pin" class="text-marca-700" />{{ t('pago.direccion') }}</h2>
          <p class="m-0 mb-4 text-sm text-muted-color">{{ t('pago.direccionAyuda') }}</p>
          <div class="grid grid-cols-1 gap-x-4 md:grid-cols-2">
            <FormKit type="Select" name="pais" :label="t('pago.pais')" :options="listaPaises" filter validation="required" fluid autocomplete="country" />
            <!-- Departamento y ciudad de una lista (sin faltas de ortografía que hagan fallar el pago); texto libre donde no hay datos. -->
            <FormKit v-if="regiones.length" type="Select" name="regionId" :label="t('pago.region')" :options="opcionesRegion" filter validation="required" fluid autocomplete="address-level1" />
            <FormKit
              v-else
              type="InputText"
              name="region"
              :label="usaCodigoPostal ? t('pago.regionCodigo') : t('pago.region')"
              :validation="usaCodigoPostal ? 'required|matches:/^[A-Za-z]{2}$/' : ''"
              :validation-messages="{ matches: t('pago.regionInvalida') }"
              fluid
              autocomplete="address-level1"
            />
            <FormKit v-if="ciudades.length" type="Select" name="ciudad" :label="t('pago.ciudad')" :options="ciudades" filter validation="required" fluid autocomplete="address-level2" />
            <FormKit v-else type="InputText" name="ciudad" :label="t('pago.ciudad')" validation="required" fluid autocomplete="address-level2" maxlength="50" />
            <FormKit type="InputText" name="direccion" :label="t('pago.calle')" validation="required" fluid autocomplete="address-line1" maxlength="60" />
            <FormKit v-if="usaCodigoPostal" type="InputText" name="codigoPostal" :label="t('pago.codigoPostal')" validation="required" fluid autocomplete="postal-code" maxlength="10" />
          </div>
        </section>

        <Message v-if="error" severity="error" :closable="false">
          <div class="font-semibold">{{ t('cobro.errorTitulo') }}</div>
          <div class="mt-1">{{ error.titulo }}</div>
          <div v-if="error.detalle" class="mt-1 text-sm opacity-90">{{ error.detalle }}</div>
        </Message>

        <p class="m-0 text-sm text-muted-color">
          <i18n-t keypath="pago.aceptaTerminos" tag="span" scope="global">
            <template #terminos>
              <RouterLink :to="{ name: 'politicas', params: { idioma: locale } }" target="_blank" class="font-semibold text-marca-700 underline">{{ t('pago.terminos') }}</RouterLink>
            </template>
          </i18n-t>
        </p>

        <div class="flex flex-col gap-2">
          <Button type="submit" class="boton-compra" size="large" fluid :loading="pagando">
            <icon name="lock" size="1.1rem" /><span>{{ pagando ? t('pago.pagando') : centavos !== null ? t('cobro.pagar', { monto: quetzales(centavos, region) }) : t('cobro.pagarSinMonto') }}</span>
          </Button>
          <p class="m-0 flex items-center justify-center gap-1.5 text-xs text-muted-color"><icon name="shield-check" size="1rem" />{{ t('pago.seguro') }}</p>
        </div>
      </FormKit>
    </template>

    <Dialog :visible="pagando && !desafio" modal :closable="false" :draggable="false" :show-header="false" class="w-[min(22rem,calc(100vw-2rem))]">
      <div class="flex flex-col items-center gap-3 pt-6 text-center">
        <span class="block size-12 animate-spin rounded-full border-4 border-marca-700 border-t-transparent" role="status" :aria-label="t('pago.pagando')" />
        <p class="m-0 font-semibold">{{ t('pago.pagando') }}</p>
        <p class="m-0 text-sm text-muted-color">{{ t('pago.noCierre') }}</p>
      </div>
    </Dialog>

    <DesafioBanco
      v-if="desafio"
      :url="desafio.url"
      :campos="desafio.campos"
      :ancho="desafio.ancho"
      :alto="desafio.alto"
      @completado="desafio.fin($event)"
      @cancelado="desafio.fin(null)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getNode } from '@formkit/core'
import * as api from '@/api'
import DesafioBanco from '@/componentes/DesafioBanco.vue'
import { mensajeDeError, type MensajeError } from '@/errores'
import { REGION, esIdioma } from '@/i18n'
import {
  centavosDeMonto,
  exigeCodigoPostal,
  expiraValida,
  fechaLarga,
  hora,
  luhn,
  marca,
  montoParaApi,
  paises,
  quetzales,
  regionParaBanco,
} from '@/modelo'
import { cargarHuella, datosNavegador, recolectarDispositivo } from '@/tresDs'
import type { DatosFacturacion, DatosTarjeta, EnlaceCobro, Region, ResultadoCobroEnlace, SolicitudCobroEnlace } from '@/tipos'

const props = defineProps<{ token: string }>()

const { t, te, locale } = useI18n()
const region = computed(() => (esIdioma(locale.value) ? REGION[locale.value] : 'es-GT'))
const enlace = ref<EnlaceCobro | null>(null)
const cargando = ref(true)
const errorCarga = ref<'no_existe' | 'red' | null>(null)
const datos = ref<Record<string, unknown>>({ pais: 'GT' })
const pagando = ref(false)
const error = ref<MensajeError | null>(null)

const fechaYHora = (iso: string) => `${fechaLarga(iso, region.value)}, ${hora(iso, region.value)}`

/** Lo que se muestra en vez del formulario: no existe, no se pudo cargar, venció o se anuló. */
const aviso = computed<{ icono: string; texto: string; reintentar?: boolean } | null>(() => {
  if (errorCarga.value === 'no_existe') return { icono: 'circle-x', texto: t('cobro.noExiste') }
  if (errorCarga.value === 'red') return { icono: 'alert', texto: t('errores.red'), reintentar: true }
  if (enlace.value?.estado === 'vencido') return { icono: 'clock', texto: t('cobro.vencido') }
  if (enlace.value?.estado === 'anulado') return { icono: 'circle-x', texto: t('cobro.anulado') }
  return null
})

// Monto: lo que el botón muestra ya leído, para que quien paga vea cuánto se cobrará.
const centavos = computed(() => centavosDeMonto(datos.value.monto))
const montoValido = (n: { value: unknown }) => (centavosDeMonto(n.value) ?? 0) >= 100
const montoBajoTope = (n: { value: unknown }) => (centavosDeMonto(n.value) ?? 0) <= (enlace.value?.maximo.centavos ?? 0)

const listaPaises = computed(() => paises(locale.value))
const usaCodigoPostal = computed(() => exigeCodigoPostal(datos.value.pais))

/** Pone o quita un valor del formulario (los campos con `v-if` pueden no existir). */
function poner(campo: string, valor: unknown) {
  getNode('cobro')?.at(campo)?.input(valor)
}

// Departamento → ciudad (ADR-041): vacías = el país o la región no tiene datos y se escribe a mano.
const regiones = ref<Region[]>([])
const ciudades = ref<Array<{ label: string; value: string }>>([])
const opcionesRegion = computed(() => regiones.value.map((r) => ({ label: r.nombre, value: r.id })))
let pedidoRegiones = 0
let pedidoCiudades = 0

watch(
  () => datos.value.pais,
  async (pais) => {
    const pedido = ++pedidoRegiones
    regiones.value = []
    ciudades.value = []
    poner('regionId', undefined)
    poner('region', undefined)
    poner('ciudad', undefined)
    if (typeof pais !== 'string' || !pais) return
    const lista = await api.regiones(pais).catch(() => [])
    if (pedido === pedidoRegiones) regiones.value = lista
  },
  { immediate: true },
)

watch(
  () => datos.value.regionId,
  async (id) => {
    const pedido = ++pedidoCiudades
    ciudades.value = []
    poner('ciudad', undefined)
    if (typeof id !== 'number') return
    const lista = await api.ciudades(id).catch(() => [])
    if (pedido === pedidoCiudades) ciudades.value = lista.map((c) => ({ label: c, value: c }))
  },
)

/** Desafío del banco en curso: `fin` recibe lo que envió el banco (o null si se canceló). */
const desafio = ref<{ url: string; campos: Record<string, string>; ancho: string; alto: string; fin: (d: Record<string, string> | null) => void } | null>(null)

const tarjetaValida = (n: { value: unknown }) => luhn(String(n.value ?? '')) && marca(String(n.value ?? '')) !== null
const vigente = (n: { value: unknown }) => expiraValida(String(n.value ?? ''))
const cvvValido = (n: { value: unknown }) => /^\d{3,4}$/.test(String(n.value ?? '').trim())

function avisarSalida(e: BeforeUnloadEvent) {
  if (pagando.value) e.preventDefault()
}

async function cargar() {
  cargando.value = true
  errorCarga.value = null
  try {
    enlace.value = await api.enlaceCobro(props.token)
  } catch (e) {
    errorCarga.value = e instanceof api.ErrorPublico && e.estado === 404 ? 'no_existe' : 'red'
  } finally {
    cargando.value = false
  }
  if (enlace.value?.estado === 'vigente') {
    const h = await api.huellaEnlace(props.token).catch(() => null)
    if (h?.script) cargarHuella(h.script)
  }
}

onMounted(() => {
  window.addEventListener('beforeunload', avisarSalida)
  void cargar()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', avisarSalida))

/** Región para el banco: la de la lista (código en EE. UU. y Canadá) o la escrita a mano. */
function regionElegida(v: Record<string, unknown>): string | undefined {
  const r = regiones.value.find((x) => x.id === v.regionId)
  if (r) return regionParaBanco(v.pais, r)
  return v.region ? String(v.region) : undefined
}

async function pagar(v: Record<string, unknown>) {
  const monto = centavosDeMonto(v.monto)
  if (monto === null) return
  pagando.value = true
  error.value = null
  const tarjeta: DatosTarjeta = { numero: String(v.numero ?? ''), expira: String(v.expira ?? ''), cvv: String(v.cvv ?? ''), titular: String(v.titular ?? '') }
  const facturacion: DatosFacturacion = {
    pais: String(v.pais ?? 'GT'),
    region: regionElegida(v),
    ciudad: String(v.ciudad ?? ''),
    direccion: String(v.direccion ?? ''),
    codigoPostal: exigeCodigoPostal(v.pais) && v.codigoPostal ? String(v.codigoPostal) : undefined,
  }
  const solicitud: SolicitudCobroEnlace = {
    cobro: {
      monto: montoParaApi(monto),
      concepto: String(v.concepto ?? ''),
      nombre: String(v.nombre ?? ''),
      apellido: v.apellido ? String(v.apellido) : undefined,
      correo: String(v.correo ?? ''),
      telefono: v.telefono ? String(v.telefono) : undefined,
    },
    tarjeta,
    facturacion,
    navegador: datosNavegador(),
  }
  try {
    let r: ResultadoCobroEnlace = await api.pagarEnlace(props.token, solicitud)
    // Pasos de 3-D Secure hasta que el banco apruebe (los rechazos llegan como error).
    for (let paso = 0; r.estado !== 'completado'; paso++) {
      if (paso > 4) throw new Error(t('pago.sinFin'))
      let continuar: Record<string, string> = {}
      if (r.estado === 'dispositivo') {
        await recolectarDispositivo(r.url, r.campos, r.origenes)
      } else {
        const respuesta = await desafiar(r.url, r.campos, r.ancho, r.alto)
        if (respuesta === null) throw new Error(t('pago.cancelado'))
        continuar = respuesta
      }
      r = await api.pagarEnlace(props.token, { ...solicitud, continuar })
    }
    if (enlace.value) enlace.value = { ...enlace.value, estado: 'pagado', pago: r.pago }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e) {
    error.value = e instanceof api.ErrorPublico ? mensajeDeError(e, t, te) : { titulo: e instanceof Error ? e.message : String(e), detalle: null }
    // Si el enlace cambió mientras tanto (ya pagado, vencido, anulado), se muestra cómo quedó.
    if (e instanceof api.ErrorPublico && ['enlace_pagado', 'cobro_duplicado', 'enlace_vencido', 'enlace_anulado'].includes(e.codigo)) {
      enlace.value = await api.enlaceCobro(props.token).catch(() => enlace.value)
    }
  } finally {
    desafio.value = null
    pagando.value = false
  }
}

/** Muestra el desafío del banco y espera su resultado (null si se cierra). */
function desafiar(url: string, campos: Record<string, string>, ancho: string, alto: string) {
  return new Promise<Record<string, string> | null>((resolve) => {
    desafio.value = {
      url,
      campos,
      ancho,
      alto,
      fin: (d) => {
        desafio.value = null
        resolve(d)
      },
    }
  })
}
</script>
