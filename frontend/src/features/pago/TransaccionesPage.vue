<!--
  Transacciones con tarjeta (ADR-075), ruta `/pagos/transacciones`
  (`pago.ver`): búsqueda en la pasarela con el comercio de una empresa, un
  rango de hasta 180 días y, si se quiere, la referencia o el id, el correo
  del cliente, los últimos 4 dígitos y el monto. Cada fila dice si es de una compra del sistema; el
  detalle (y la devolución, con `pago.reembolsar`) se abre en un diálogo.
  No se guarda copia: cada búsqueda va a la pasarela.
-->
<template>
  <div class="@container mx-auto flex w-full max-w-6xl flex-col gap-4">
    <header class="flex flex-col gap-1">
      <h1 class="m-0 flex items-center gap-2 text-xl font-semibold"><icon name="credit-card-outline" />Transacciones con tarjeta</h1>
      <p class="m-0 text-sm text-muted-color">Lo que registró la pasarela de pago para cada empresa: cobros, anulaciones y reembolsos. Una transacción de hace unos minutos puede no aparecer todavía.</p>
    </header>

    <Message v-if="errorEmpresas" severity="error" :closable="false">{{ errorEmpresas }}</Message>
    <Skeleton v-else-if="!empresas" height="6rem" />
    <p v-else-if="!empresas.length" class="m-0 py-10 text-center text-sm text-muted-color">Ninguna empresa de su alcance tiene comercio en la pasarela.</p>
    <template v-else>
      <Message v-if="simulada" severity="secondary" size="small" :closable="false">Pasarela simulada: se muestran los cobros del sistema, no los de Cybersource.</Message>

      <form class="grid grid-cols-1 gap-3 @lg:grid-cols-2 @4xl:grid-cols-[minmax(10rem,1.2fr)_9rem_9rem_minmax(12rem,1.4fr)]" @submit.prevent="buscar(1)">
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Empresa</span>
          <Select v-model="filtro.empresa" :options="empresas" option-label="nombre" option-value="id" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Desde</span>
          <DatePicker v-model="desde" date-format="dd/mm/yy" :max-date="hoy" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Hasta</span>
          <DatePicker v-model="hasta" date-format="dd/mm/yy" :max-date="hoy" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Referencia o id</span>
          <InputText v-model="filtro.referencia" placeholder="Token de la compra o id de la transacción" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Correo del cliente</span>
          <InputText v-model="filtro.correo" type="email" inputmode="email" autocomplete="off" placeholder="Completo, como lo escribió al pagar" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Tarjeta</span>
          <InputText v-model="filtro.tarjeta" maxlength="4" inputmode="numeric" placeholder="1111" fluid />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs font-medium">Monto (Q)</span>
          <InputNumber v-model="filtro.monto" :min="0" :max-fraction-digits="2" fluid />
        </label>
        <div class="flex items-end">
          <Button type="submit" label="Buscar" :loading="buscando" :disabled="!!problema" class="w-full">
            <template #icon><icon name="search" class="mr-1" /></template>
          </Button>
        </div>
      </form>
      <p v-if="problema" class="m-0 text-xs text-muted-color">{{ problema }}</p>
      <p v-else-if="rangoLargo" class="m-0 text-xs text-muted-color">En un rango largo la pasarela tarda más: unos 10 segundos por página en 180 días.</p>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <DataTable
        v-else-if="pagina"
        :value="pagina.items"
        :loading="buscando"
        data-key="id"
        size="small"
        striped-rows
        lazy
        paginator
        :rows="pagina.porPagina"
        :total-records="pagina.total"
        :first="(pagina.pagina - 1) * pagina.porPagina"
        class="text-sm"
        @page="(e: { page: number }) => buscar(e.page + 1)"
        @row-click="(e: { data: TransaccionListada }) => abrir(e.data)"
      >
        <template #empty><p class="m-0 py-6 text-center text-sm text-muted-color">No hay transacciones con esos datos en ese rango.</p></template>
        <Column header="Fecha">
          <template #body="{ data }"><span class="whitespace-nowrap">{{ data.fecha ? fechaHora(data.fecha) : '—' }}</span></template>
        </Column>
        <Column header="Estado">
          <template #body="{ data }"><Tag :value="etiquetaEstado(data.estado).etiqueta" :severity="etiquetaEstado(data.estado).severidad" /></template>
        </Column>
        <Column header="Monto" class="text-right tabular-nums">
          <template #body="{ data }">{{ data.monto?.texto ?? '—' }}</template>
        </Column>
        <Column header="Tarjeta">
          <template #body="{ data }"><span class="whitespace-nowrap">{{ data.tarjeta.marca ?? '' }}<template v-if="data.tarjeta.ultimos4"> ···· {{ data.tarjeta.ultimos4 }}</template></span></template>
        </Column>
        <Column header="En el sistema">
          <template #body="{ data }">
            <template v-if="data.compra">
              <div>{{ data.compra.comprador ?? '—' }}</div>
              <div class="text-xs text-muted-color">{{ data.compra.tipo === 'compra' ? 'Compra' : 'Modificación' }} #{{ data.compra.modificacion ?? data.compra.id }}</div>
            </template>
            <span v-else class="text-xs text-muted-color">No es del sistema</span>
          </template>
        </Column>
        <Column header="Id">
          <template #body="{ data }"><span class="break-all font-mono text-xs text-muted-color">{{ data.id }}</span></template>
        </Column>
        <Column class="w-0">
          <template #body="{ data }">
            <Button v-tooltip.left="'Ver'" severity="secondary" text rounded size="small" aria-label="Ver" @click.stop="abrir(data)">
              <template #icon><icon name="chevron-right" /></template>
            </Button>
          </template>
        </Column>
      </DataTable>
    </template>

    <TransaccionDialog v-if="buscada !== null" v-model:visible="viendo" :empresa="buscada" :id="elegida" @devuelto="buscar(pagina?.pagina ?? 1, true)" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { HttpError } from '@/core/http'
import { buscarTransacciones, fetchEmpresasPagos } from '@/core/pago/api'
import { aQuery, dia, diasDelRango, etiquetaEstado, filtroInicial, problemaDelFiltro } from '@/core/pago/transacciones'
import type { EmpresaPagos, PaginaTransacciones, TransaccionListada } from '@/core/pago/types'
import TransaccionDialog from '@/shared/pago/TransaccionDialog.vue'

const hoy = new Date()
const empresas = ref<EmpresaPagos[] | null>(null)
const simulada = ref(false)
const errorEmpresas = ref<string | null>(null)
const filtro = ref(filtroInicial())
const pagina = ref<PaginaTransacciones | null>(null)
const buscando = ref(false)
const error = ref<string | null>(null)
/** La empresa de la última búsqueda: la del comercio de las filas que se ven. */
const buscada = ref<number | null>(null)
const elegida = ref<string | null>(null)
const viendo = ref(false)

/** Fechas del filtro como `Date` para el DatePicker; un año a medio escribir no cambia el filtro. */
const comoFecha = (clave: 'desde' | 'hasta') =>
  computed<Date>({
    get: () => {
      const [a, m, d] = filtro.value[clave].split('-').map(Number)
      return new Date(a!, m! - 1, d)
    },
    set: (d) => {
      if (d instanceof Date && !Number.isNaN(d.getTime()) && d.getFullYear() >= 2000) filtro.value[clave] = dia(d)
    },
  })
const desde = comoFecha('desde')
const hasta = comoFecha('hasta')
const problema = computed(() => problemaDelFiltro(filtro.value))
const rangoLargo = computed(() => diasDelRango(filtro.value.desde, filtro.value.hasta) > 31)

async function buscar(numero: number, silencio = false) {
  if (problema.value) return
  filtro.value.pagina = numero
  buscando.value = true
  if (!silencio) error.value = null
  try {
    pagina.value = await buscarTransacciones(aQuery(filtro.value))
    buscada.value = filtro.value.empresa
  } catch (e) {
    if (!silencio) error.value = e instanceof HttpError ? e.message : 'No se pudo buscar en la pasarela.'
  } finally {
    buscando.value = false
  }
}

function abrir(t: TransaccionListada) {
  elegida.value = t.id
  viendo.value = true
}

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

onMounted(async () => {
  try {
    const r = await fetchEmpresasPagos()
    empresas.value = r.empresas
    simulada.value = r.simulada
    filtro.value = filtroInicial(r.empresas[0]?.id ?? null)
    if (r.empresas.length) await buscar(1)
  } catch (e) {
    errorEmpresas.value = e instanceof HttpError ? e.message : 'No se pudieron cargar las empresas.'
  }
})
</script>
