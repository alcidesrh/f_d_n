<!--
  «Mis compras»: los viajes comprados en línea por el cliente, sin usuario
  ni contraseña. Entra con la llave que quedó en el navegador al comprar o
  con la del enlace del correo del boleto (`?llave=`); si no tiene ninguna
  (otro dispositivo), escribe su correo y el ID del boleto, o pide un enlace
  a su correo. Arriba de todo, con un pin, los asientos pospuestos («Agendar»);
  luego los viajes próximos (el que sale antes, arriba), que se pueden
  modificar o posponer; al final los pasados (el más reciente, arriba), con
  su factura para descargar. No se anula ni se cancela.
-->
<template>
  <div class="contenedor flex max-w-3xl flex-col gap-4 py-6 md:py-10">
    <h1 class="m-0 text-2xl font-bold text-marca-900">{{ t('misCompras.titulo') }}</h1>

    <Skeleton v-if="cargando" height="18rem" border-radius="1rem" />

    <!-- Sin llave: el correo y el ID del boleto, o pedir el enlace al correo. -->
    <section v-else-if="!datos" class="panel flex flex-col gap-4">
      <Message v-if="aviso" severity="warn" :closable="false">{{ aviso }}</Message>
      <template v-if="conId">
        <p class="m-0">{{ t('misCompras.accesoId') }}</p>
        <form class="flex flex-col gap-3" @submit.prevent="entrarConId">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium">{{ t('misCompras.correo') }}</span>
              <InputText v-model="correo" type="email" required autocomplete="email" inputmode="email" fluid />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium">{{ t('misCompras.idBoleto') }}</span>
              <InputText v-model="idBoleto" required inputmode="numeric" pattern="\s*(ID)?\s*\d{1,10}\s*" placeholder="00012345" fluid />
            </label>
          </div>
          <p class="m-0 text-xs text-muted-color">{{ t('misCompras.idAyuda') }}</p>
          <div><Button type="submit" class="w-full sm:w-auto" :label="t('misCompras.entrar')" :loading="enviando" /></div>
        </form>
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <button type="button" class="cursor-pointer self-start border-0 bg-transparent p-0 text-sm font-medium text-marca-700 underline" @click="cambiarAcceso(false)">{{ t('misCompras.sinId') }}</button>
      </template>
      <template v-else-if="!enviado">
        <p class="m-0">{{ t('misCompras.accesoTexto') }}</p>
        <form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="pedirEnlace">
          <label class="flex flex-1 flex-col gap-1.5">
            <span class="text-sm font-medium">{{ t('misCompras.correo') }}</span>
            <InputText v-model="correo" type="email" required autocomplete="email" inputmode="email" fluid />
          </label>
          <Button type="submit" :label="t('misCompras.pedirEnlace')" :loading="enviando" />
        </form>
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <p class="m-0 text-sm text-muted-color">{{ t('misCompras.accesoAyuda') }}</p>
        <button type="button" class="cursor-pointer self-start border-0 bg-transparent p-0 text-sm font-medium text-marca-700 underline" @click="cambiarAcceso(true)">{{ t('misCompras.conId') }}</button>
      </template>
      <div v-else class="flex items-start gap-3">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><icon name="mail" size="1.6rem" /></span>
        <div>
          <p class="m-0 font-semibold">{{ t('misCompras.enlaceEnviado') }}</p>
          <p class="m-0 mt-1 text-sm text-muted-color">{{ t('misCompras.enlaceEnviadoTexto', { correo }) }}</p>
        </div>
      </div>
    </section>

    <template v-else>
      <p class="m-0 flex flex-wrap items-center gap-x-2 text-sm text-muted-color">
        <span>{{ t('misCompras.de', { correo: datos.correo }) }}</span>
        <button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-sm font-medium text-marca-700 underline" @click="salir">{{ t('misCompras.salir') }}</button>
      </p>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

      <Message v-if="exito" severity="success" :closable="false">{{ exito }}</Message>

      <section v-if="!datos.pendientes.length && !datos.futuros.length && !datos.pasados.length" class="panel text-center">
        <p class="m-0 mb-3">{{ t('misCompras.vacio') }}</p>
        <RouterLink :to="{ name: 'inicio', params: { idioma: locale } }" class="no-underline"><Button :label="t('nav.comprar')" /></RouterLink>
      </section>

      <section v-for="grupo in grupos" :key="grupo.clave" class="flex flex-col gap-3">
        <h2 class="m-0 flex items-center gap-2 text-lg font-semibold">
          <icon :name="grupo.icono" class="text-marca-700" />{{ grupo.titulo }}
          <span class="text-sm font-normal text-muted-color">({{ grupo.viajes.length }})</span>
        </h2>
        <p v-if="grupo.clave === 'futuros'" class="m-0 text-sm text-muted-color">{{ textoPolitica }}</p>
        <p v-else-if="grupo.clave === 'pendientes'" class="m-0 text-sm text-muted-color">{{ t('misCompras.pendientesTexto') }}</p>

        <article
          v-for="v in grupo.viajes"
          :key="`${grupo.clave}-${v.id}`"
          class="panel relative flex flex-col gap-3"
          :class="{ 'opacity-80': !v.futuro && !v.pendiente, 'ring-2 ring-acento-500/40': v.pendiente }"
        >
          <!-- Pendiente: un pin en la esquina lo distingue de los demás viajes. -->
          <span v-if="v.pendiente" class="absolute -top-3 -left-2 grid size-8 -rotate-12 place-items-center rounded-full bg-acento-700 text-white shadow-md" aria-hidden="true">
            <icon name="pin" size="1.1rem" />
          </span>
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p v-if="v.sentido" class="m-0 mb-1 text-xs font-semibold uppercase tracking-wide" :class="v.sentido === 'ida' ? 'text-marca-700' : 'text-acento-700'">
                {{ t(v.sentido === 'ida' ? 'salidas.ida' : 'salidas.regreso') }}
              </p>
              <p class="m-0 text-lg font-semibold">{{ v.origen }} → {{ v.destino }}</p>
              <p v-if="v.pendiente" class="m-0 text-sm text-muted-color line-through">{{ t('misCompras.original', { fecha: fechaHora(v.fecha) }) }}</p>
              <p v-else class="m-0 text-sm"><HoraSubida v-if="v.boletos[0]" :s="v.boletos[0].salida" /></p>
            </div>
            <span v-if="v.pendiente" class="rounded-full bg-acento-100 px-2.5 py-1 text-xs font-semibold text-acento-700">{{ t('misCompras.pendiente') }}</span>
            <span v-else-if="v.anulado" class="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">{{ t('misCompras.anulado') }}</span>
            <span v-else-if="v.futuro" class="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{{ t('misCompras.proximo') }}</span>
          </div>

          <dl class="m-0 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt class="text-muted-color">{{ t('compra.asientos') }}</dt><dd class="m-0 font-medium">{{ v.boletos.map((b) => `${b.asiento}${b.clase === 'B' ? ' B' : ''}`).join(', ') }}</dd></div>
            <div><dt class="text-muted-color">{{ t('compra.total') }}</dt><dd class="m-0 font-medium">{{ v.total.texto }}</dd></div>
            <div><dt class="text-muted-color">{{ t('compra.numero') }}</dt><dd class="m-0 font-mono">{{ v.codigoBarras }}</dd></div>
            <div>
              <dt class="text-muted-color">{{ t('compra.factura') }}</dt>
              <dd class="m-0 font-medium">
                <template v-if="v.factura && !v.factura.anulada">{{ t('compra.facturaDte', { numero: v.factura.numero, serie: v.factura.serie }) }}</template>
                <template v-else>{{ t('misCompras.facturaEnProceso') }}</template>
              </dd>
            </div>
          </dl>

          <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <!-- Pendientes: agendar en otro asiento del mismo precio. -->
            <template v-if="v.pendiente">
              <RouterLink v-if="v.agendable" :to="{ name: 'agendarViaje', params: { idioma: locale, viaje: v.id } }" class="no-underline">
                <Button class="w-full sm:w-auto"><icon name="calendar" size="1.1rem" /><span>{{ t('misCompras.agendar') }}</span></Button>
              </RouterLink>
              <span v-else-if="v.motivo" class="text-xs text-muted-color">{{ v.motivo }}</span>
            </template>
            <!-- Próximos: editar o posponer. -->
            <template v-else-if="v.futuro">
              <RouterLink v-if="v.editable" :to="{ name: 'modificarViaje', params: { idioma: locale, viaje: v.id } }" class="no-underline">
                <Button class="w-full sm:w-auto"><icon name="edit" size="1.1rem" /><span>{{ t('misCompras.modificar') }}</span></Button>
              </RouterLink>
              <Button v-if="v.posponible" severity="secondary" outlined class="w-full sm:w-auto" @click="abrirPosponer(v)">
                <icon name="pausa" size="1.1rem" /><span>{{ t('misCompras.posponer') }}</span>
              </Button>
              <Button severity="secondary" outlined class="w-full sm:w-auto" :loading="bajando === v.id" @click="descargar(v)">
                <icon name="download" size="1.1rem" /><span>{{ t('misCompras.boleto') }}</span>
              </Button>
              <span v-if="v.editable && v.limiteModificacion" class="text-xs text-muted-color">{{ t('misCompras.hasta', { fecha: fechaHora(v.limiteModificacion) }) }}</span>
              <span v-else-if="!v.editable && v.motivo" class="text-xs text-muted-color">{{ v.motivo }}</span>
              <span v-if="v.posponible && v.limitePosponer" class="text-xs text-muted-color">{{ t('misCompras.posponerHasta', { fecha: fechaHora(v.limitePosponer) }) }}</span>
            </template>
            <!-- Pasados: descargar la factura. -->
            <template v-else-if="v.descargarFactura">
              <a v-if="v.factura?.urlPdf" :href="v.factura.urlPdf" target="_blank" rel="noopener" class="no-underline">
                <Button class="w-full sm:w-auto"><icon name="receipt" size="1.1rem" /><span>{{ t('misCompras.factura') }}</span></Button>
              </a>
              <Button :severity="v.factura?.urlPdf ? 'secondary' : undefined" :outlined="!!v.factura?.urlPdf" class="w-full sm:w-auto" :loading="bajando === v.id" @click="descargar(v)">
                <icon name="download" size="1.1rem" /><span>{{ t(v.factura?.urlPdf ? 'misCompras.boletoFactura' : 'misCompras.factura') }}</span>
              </Button>
            </template>
            <span v-else-if="!v.anulado" class="text-xs text-muted-color">{{ t('misCompras.sinFactura') }}</span>
          </div>
        </article>
      </section>

      <p class="m-0 text-xs text-muted-color">{{ t('misCompras.sinCancelar') }}</p>
    </template>

    <!-- Posponer: aviso y, con varios asientos, marcar explícitamente cuáles (al menos uno). -->
    <Dialog
      v-model:visible="posponerAbierto"
      modal
      :header="t('misCompras.posponerTitulo')"
      :draggable="false"
      :closable="!posponiendo"
      class="w-[min(30rem,calc(100vw-2rem))]"
    >
      <div v-if="aPosponer" class="flex flex-col gap-4">
        <Message severity="warn" :closable="false">
          <span class="flex items-start gap-2"><icon name="alert" size="1.2rem" class="mt-px shrink-0" />{{ t('misCompras.posponerAviso') }}</span>
        </Message>
        <p class="m-0 font-medium">{{ aPosponer.origen }} → {{ aPosponer.destino }} · <HoraSubida v-if="aPosponer.boletos[0]" :s="aPosponer.boletos[0].salida" /></p>
        <fieldset v-if="posponibles.length > 1" class="m-0 flex flex-col gap-2 border-0 p-0">
          <legend class="mb-2 p-0 text-sm">{{ t('misCompras.posponerElija') }}</legend>
          <label v-for="b in posponibles" :key="b.id" class="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ring-1 ring-surface-200 has-[:checked]:bg-acento-50 has-[:checked]:ring-acento-500">
            <Checkbox v-model="marcados" :value="b.id" :input-id="`posponer-${b.id}`" />
            <span class="font-medium">{{ t('pago.asiento', { numero: b.asiento }) }} · {{ t('modificar.clase', { clase: b.clase }) }}</span>
            <span class="ml-auto text-sm text-muted-color">{{ b.trayecto.origen.nombre }} → {{ b.trayecto.destino.nombre }}</span>
          </label>
        </fieldset>
        <p v-else-if="posponibles[0]" class="m-0 text-sm">{{ t('pago.asiento', { numero: posponibles[0].asiento }) }} · {{ t('modificar.clase', { clase: posponibles[0].clase }) }}</p>
        <Message v-if="errorPosponer" severity="error" :closable="false">{{ errorPosponer }}</Message>
      </div>
      <template #footer>
        <Button :label="t('misCompras.cancelar')" severity="secondary" text :disabled="posponiendo" @click="posponerAbierto = false" />
        <Button :label="t('misCompras.confirmar')" severity="danger" :loading="posponiendo" :disabled="!marcados.length" @click="confirmarPosponer" />
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import * as api from '@/api'
import HoraSubida from '@/componentes/HoraSubida.vue'
import { mensajeDeError } from '@/errores'
import { REGION, type Idioma } from '@/i18n'
import { guardarLlave, leerLlave } from '@/llave'
import { fechaCorta, hora } from '@/modelo'
import type { MisCompras, ViajeComprado } from '@/tipos'

const { t, te, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const cargando = ref(true)
const datos = ref<MisCompras | null>(null)
const error = ref('')
const aviso = ref('')
const correo = ref('')
const enviando = ref(false)
const enviado = ref(false)
const bajando = ref<number | null>(null)
const exito = ref('')
/** Entrar con el correo y el ID del boleto (otro dispositivo) o pedir el enlace al correo. */
const conId = ref(true)
const idBoleto = ref('')

const region = computed(() => REGION[locale.value as Idioma])
const fechaHora = (iso: string) => `${fechaCorta(iso, region.value)}, ${hora(iso, region.value)}`

const grupos = computed(() =>
  [
    // Los pendientes de agendar, siempre primero.
    { clave: 'pendientes', titulo: t('misCompras.pendientes'), icono: 'pin', viajes: datos.value?.pendientes ?? [] },
    { clave: 'futuros', titulo: t('misCompras.futuros'), icono: 'calendar', viajes: datos.value?.futuros ?? [] },
    { clave: 'pasados', titulo: t('misCompras.pasados'), icono: 'clock', viajes: datos.value?.pasados ?? [] },
  ].filter((g) => g.viajes.length),
)

const textoPolitica = computed(() => {
  const p = datos.value?.politica
  if (!p) return ''
  const posponer = t('misCompras.politicaPosponer', { minutos: p.posponerMinutos })
  if (p.modificacionesPorAsiento === 0) return `${t('misCompras.politicaCerrada')} ${posponer}`
  const base = `${t('misCompras.politica', { minutos: p.minutosAntes, veces: p.modificacionesPorAsiento })} ${posponer}`
  if (!p.penalizacion || p.penalizacion.centavos === 0) return base
  return `${base} ${t(p.penalizacionPorAsiento ? 'misCompras.penalizacionPorAsiento' : 'misCompras.penalizacion', { monto: p.penalizacion.texto })}`
})

// Posponer: con un solo asiento posponible va marcado; con varios, el cliente marca al menos uno.
const posponerAbierto = ref(false)
const aPosponer = ref<ViajeComprado | null>(null)
const marcados = ref<number[]>([])
const posponiendo = ref(false)
const errorPosponer = ref('')
const posponibles = computed(() => aPosponer.value?.boletos.filter((b) => b.posponible) ?? [])

function abrirPosponer(v: ViajeComprado) {
  aPosponer.value = v
  const lista = v.boletos.filter((b) => b.posponible)
  marcados.value = lista.length === 1 ? [lista[0]!.id] : []
  errorPosponer.value = ''
  posponerAbierto.value = true
}

async function confirmarPosponer() {
  const llave = leerLlave()
  const v = aPosponer.value
  if (!llave || !v) return
  if (!marcados.value.length) {
    errorPosponer.value = t('misCompras.posponerNinguno')
    return
  }
  posponiendo.value = true
  errorPosponer.value = ''
  try {
    await api.posponer(llave, v.id, marcados.value)
    posponerAbierto.value = false
    await cargar(llave)
    exito.value = t('misCompras.pospuesto')
  } catch (e) {
    errorPosponer.value = mensajeDeError(e, t, te).titulo
  } finally {
    posponiendo.value = false
  }
}

onMounted(async () => {
  // Enlace del correo: la llave pasa al navegador y sale de la URL.
  const deEnlace = typeof route.query.llave === 'string' ? route.query.llave : null
  if (deEnlace) {
    guardarLlave(deEnlace)
    await router.replace({ name: 'misCompras', params: { idioma: locale.value } })
  }
  await cargar(deEnlace ?? leerLlave())
})

async function cargar(llave: string | null) {
  cargando.value = true
  error.value = ''
  try {
    if (!llave) return
    const r = await api.misCompras(llave)
    guardarLlave(r.llave)
    datos.value = r
  } catch (e) {
    if (e instanceof api.ErrorPublico && e.estado === 401) {
      guardarLlave(null)
      aviso.value = mensajeDeError(e, t, te).titulo
    } else {
      // Se conserva la llave: fue un fallo de red o del servidor.
      aviso.value = mensajeDeError(e, t, te).titulo
    }
  } finally {
    cargando.value = false
  }
}

function cambiarAcceso(id: boolean) {
  conId.value = id
  error.value = ''
}

/** Otro dispositivo: el correo de la compra y el ID del boleto dan la llave al instante. */
async function entrarConId() {
  enviando.value = true
  error.value = ''
  try {
    const id = idBoleto.value.replace(/\D/g, '')
    const r = await api.accesoConBoleto(correo.value.trim(), id)
    guardarLlave(r.llave)
    aviso.value = ''
    await cargar(r.llave)
  } catch (e) {
    error.value = mensajeDeError(e, t, te).titulo
  } finally {
    enviando.value = false
  }
}

async function pedirEnlace() {
  enviando.value = true
  error.value = ''
  try {
    await api.pedirAcceso(correo.value.trim(), locale.value)
    enviado.value = true
  } catch (e) {
    error.value = mensajeDeError(e, t, te).titulo
  } finally {
    enviando.value = false
  }
}

function salir() {
  guardarLlave(null)
  datos.value = null
  aviso.value = ''
  exito.value = ''
}

/** PDF del viaje (boletos con los datos de la factura electrónica). */
async function descargar(v: ViajeComprado) {
  const llave = leerLlave()
  if (!llave) return
  bajando.value = v.id
  error.value = ''
  try {
    const url = URL.createObjectURL(await api.pdfViaje(llave, v.id))
    const a = document.createElement('a')
    a.href = url
    a.download = `boleto_${v.codigoBarras}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    error.value = mensajeDeError(e, t, te).titulo
  } finally {
    bajando.value = null
  }
}
</script>
