<!--
  Boletos (el "Boletos" del legado): arriba, los filtros (se aplican al
  cambiar; el id y el asiento, con retardo): el calendario de salidas sin la
  grilla y sin días: su fecha es el día de las salidas cuyos boletos se ven
  (sin fecha, cualquier día), y con ella su hora (en el mismo selector, de
  cinco en cinco minutos, que se aplica con «Aceptar») solo las de esa hora.
  La ruta fijada en la leyenda también acota los boletos, y sus horarios
  eligen una salida. Luego el id, el asiento y la clase; debajo, casillas: «Mis
  boletos» (los que vendió el usuario), «Reasignado», «Anulados», el canal
  y, en la misma fila, las empresas (casillas, «Todas» por defecto). Debajo,
  el panel de acciones y la lista paginada en el servidor. Se elige un boleto
  con un clic (o Enter); con «Seleccionar varios», casillas que se conservan
  al cambiar de página o de filtros. El panel (botones de ícono; el nombre,
  en el tooltip) ofrece Consultar, Cancelar, Revertir, Anular, Chequear,
  Reasignar, Correo, Imp. factura, PDF, Bitácora y Chat; cada acción explica
  por qué no se puede si no se puede y, con varios, se aplica a los que la
  admiten: Consultar y Bitácora los muestran de a uno («‹ 2 de 5 ›»),
  Cancelar, Revertir, Chequear y Correo los procesan en cola
  (`LoteBoletosDialog`), Anular, Imp. factura, PDF y Chat los toman juntos, y
  Reasignar, solo los de una misma venta. Columnas ordenables,
  redimensionables y ocultables (se recuerdan en el navegador). `?id=` abre
  ese boleto (enlaces del chat).
  Contenido angosto: tarjetas.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <!-- Limpiar cierra el conjunto de filtros: arriba, a la derecha. -->
    <div class="flex justify-end">
      <Button type="button" label="Limpiar" severity="secondary" text size="small" :disabled="!borradorModificado" @click="limpiar"
        ><template #icon><icon name="filter-alt-off-outline" class="mr-1" /></template
      ></Button>
    </div>
    <!-- Filtros: el calendario sin días (la fecha y la hora van en un solo selector, que se aplica con «Aceptar»; vacío al entrar, son los boletos de cualquier día; la ruta de la leyenda y sus horarios acotan las salidas y los boletos). -->
    <CalendarioSalidas v-model:sin-fecha="sinFecha" :grilla="false" :empresas="false" :dias="false" extra-en-linea vaciable fecha-y-hora :reestablecer="false">
      <!-- Id, asiento y clase, en el lugar del buscador de salida. -->
      <div class="flex flex-wrap items-center gap-x-4 gap-y-3" role="group" aria-label="Id, asiento y clase">
        <label class="filtro-campo">
          <span class="text-sm font-medium">Id</span>
          <InputText :model-value="String(borrador.id ?? '')" inputmode="numeric" size="small" class="w-24" aria-label="Id del boleto" @input="borrador.id = soloNumero($event)" />
        </label>
        <label class="filtro-campo">
          <span class="text-sm font-medium">Asiento</span>
          <InputText :model-value="String(borrador.asiento ?? '')" inputmode="numeric" size="small" class="w-20" aria-label="Número de asiento" @input="borrador.asiento = soloNumero($event)" />
        </label>
        <div class="chips" role="group" aria-label="Clase de asiento">
          <span class="text-sm font-medium">Clase</span>
          <button v-for="c in CLASES" :key="c" type="button" class="chip" :class="{ 'chip-on': borrador.clase === c }" :aria-pressed="borrador.clase === c" @click="borrador.clase = borrador.clase === c ? null : c">{{ c }}</button>
        </div>
      </div>
      <!-- Horarios de la ruta fijada en la leyenda: filtran por salida. -->
      <template #bajoLeyenda>
        <div v-if="horarios.length" class="chips" role="group" aria-label="Horarios de la ruta">
          <button v-for="s in horarios" :key="s.id" type="button" class="chip" :class="{ 'chip-on': borrador.salida === s.id }" :aria-pressed="borrador.salida === s.id" v-tooltip.top="`Salida #${s.id}`" @click="elegirHorario(s.id)">{{ etiquetaHorario(s) }}</button>
        </div>
      </template>
      <!-- Fila de abajo: los del usuario, los reasignados, los anulados, el canal y, tras un trazo, las empresas (casillas, «Todas» por defecto). -->
      <template #abajo>
        <div class="flex w-full flex-wrap items-center gap-x-5 gap-y-2" role="group" aria-label="Mis boletos, estado, canal de venta y empresas">
          <label class="inline-flex cursor-pointer items-center gap-1.5 text-sm" v-tooltip.top="'Solo los que vendió usted'"><Checkbox v-model="borrador.mios" binary /> Mis boletos</label>
          <label class="inline-flex cursor-pointer items-center gap-1.5 text-sm" v-tooltip.top="'Solo los reasignados'"><Checkbox :model-value="estadoMarcado('reasignado')" binary @update:model-value="alternarEstado('reasignado')" /> Reasignado</label>
          <label class="inline-flex cursor-pointer items-center gap-1.5 text-sm" v-tooltip.top="'Solo los anulados'"><Checkbox :model-value="estadoMarcado('anulado')" binary @update:model-value="alternarEstado('anulado')" /> Anulados</label>
          <label v-for="c in CANALES" :key="c.valor" class="inline-flex cursor-pointer items-center gap-1.5 text-sm"><Checkbox :model-value="borrador.canales.includes(c.valor)" binary @update:model-value="alternarCanal(c.valor)" /> {{ c.etiqueta }}</label>
          <template v-if="(calendario.opciones?.empresas.length ?? 0) > 1">
            <span class="filtros-separador" aria-hidden="true" />
            <EmpresasCasillas v-model="calendario.empresaIds" :empresas="empresasFiltro" />
          </template>
        </div>
      </template>
    </CalendarioSalidas>
    <!-- Selección de varios y acciones sobre lo elegido (izquierda), columnas (derecha) -->
    <div class="acciones" role="toolbar" aria-label="Acciones de los boletos elegidos">
      <!-- «Seleccionar varios»: casillas en la lista que se conservan al cambiar de página o de filtros; con ellas, el número de marcados y quitarlos todos (en el teléfono no cabe: la ✕ termina y los quita). -->
      <div class="varios" role="group" aria-label="Selección de varios boletos">
        <Button :severity="varios ? 'primary' : 'secondary'" :outlined="!varios" size="small" :aria-pressed="varios" :aria-label="varios ? 'Terminar la selección de varios' : 'Seleccionar varios'" v-tooltip.bottom="varios ? `Terminar la selección de varios\n${marcados.size === 1 ? '1 boleto marcado' : `${marcados.size} boletos marcados`}` : 'Seleccionar varios\nTambién de otras páginas: cada acción se aplica a los que la admiten'" @click="alternarVarios">
          <icon :name="varios ? 'close' : 'library-add-check-outline'" />
          <span v-if="varios" class="tabular-nums">{{ marcados.size }}</span>
        </Button>
        <Button v-if="varios && marcados.size" severity="secondary" text size="small" class="!hidden @xl:!inline-flex" aria-label="Quitar la selección" v-tooltip.bottom="'Quitar la selección'" @click="quitarMarcas"><template #icon><icon name="deselect" /></template></Button>
      </div>
      <div class="acciones-izq">
        <!-- Teléfono: las acciones en un desplegable; desde 36rem, botones. -->
        <AccionesSelect class="@xl:!hidden" :acciones="accionesMenu" @ejecutar="ejecutar($event as AccionBoleto)" />
        <div class="acciones-botones">
          <template v-for="(grupo, gi) in botones" :key="gi">
            <span v-if="gi > 0" class="acciones-separador" aria-hidden="true" />
            <template v-for="a in grupo" :key="a.accion">
            <!-- Solo el ícono: el nombre de la acción, y debajo su ayuda o por qué no se puede, en el tooltip. -->
            <span v-if="estadoAcciones[a.accion].visible" v-tooltip.bottom="ayudaDe(a)">
              <Button :severity="a.severidad ?? 'secondary'" :outlined="a.severidad === undefined" size="small" :disabled="!estadoAcciones[a.accion].habilitada || ocupado === a.accion" :loading="ocupado === a.accion" :aria-label="a.etiqueta" @click="ejecutar(a.accion)">
                <icon :name="a.icono" />
                <!-- Se intenta y, sin una autorización aprobada, se ofrece pedirla (ADR-040). -->
                <icon v-if="estadoAcciones[a.accion].conAutorizacion" name="lock-outline" size=".85rem" class="opacity-70" />
              </Button>
            </span>
            </template>
          </template>
        </div>
      </div>
      <MultiSelect v-model="visibles" :options="COLUMNAS" option-label="label" option-value="key" :max-selected-labels="0" selected-items-label="Columnas ({0})" placeholder="Columnas" size="small" class="w-36 shrink-0 @xl:w-44">
        <template #dropdownicon><icon name="view-column-outline" /></template>
      </MultiSelect>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <DataGrid :columns="columnasGrid" :rows="datos?.items ?? []" :row-key="(r) => String((r as BoletoFila).id)" :loading="cargando" :selected-keys="seleccion" density="compact" :card-fields="4" max-height="calc(100dvh - 14rem)" row-clickable :selectable="varios" resizable hideable :row-class="claseFila" @row-click="elegir($event as BoletoFila)" @toggle-row="(r, si) => marcar(r as BoletoFila, si)" @toggle-page="marcarPagina" @sort="ordenar" @resize="redimensionar" @hide="ocultar">
      <!-- El asiento se titula con su ícono solo (el nombre queda en el tooltip y en «Columnas»). -->
      <template #header="{ column }">
        <span v-if="column.key === 'asiento'" class="inline-flex" role="img" aria-label="Asiento" v-tooltip.top="'Asiento'"><icon name="airline-seat-recline-normal" /></span>
        <template v-else>{{ column.label }}</template>
      </template>
      <template #cell="{ row, column }">
        <span v-if="column.key === 'estado'" class="estado" :class="`estado--${f(row).estado}`" :title="etiquetaEstado(f(row).estado).etiqueta">{{ inicialEstado(f(row).estado) }}</span>
        <span v-else-if="column.key === 'documento'" class="estado" :class="`documento--${f(row).documento.tipo}`" :title="texto(f(row), 'documento')">{{ inicialDocumento(f(row).documento.tipo) }}</span>
        <span v-else-if="corta(f(row), column.key) !== null" class="block truncate" v-tooltip.top="texto(f(row), column.key)">{{ corta(f(row), column.key) }}</span>
        <GridText v-else :text="texto(f(row), column.key)" />
      </template>
      <template #card="{ row }">
        <div class="tarjeta">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-2 font-semibold"
              ><Checkbox v-if="varios" :model-value="marcados.has(f(row).id)" binary readonly :tabindex="-1" aria-hidden="true" class="pointer-events-none" />#{{ f(row).id }} · asiento {{ f(row).asiento }}</span
            >
            <span class="estado" :class="`estado--${f(row).estado}`" :title="etiquetaEstado(f(row).estado).etiqueta">{{ inicialEstado(f(row).estado) }}</span>
          </div>
          <div class="truncate text-sm">{{ f(row).sube }} → {{ f(row).baja }}</div>
          <div class="truncate text-xs text-muted-color">{{ texto(f(row), "fecha") }} · {{ documentoTexto(f(row).documento) }}</div>
          <div class="flex justify-between gap-2 text-xs">
            <span class="truncate">{{ f(row).clienteBoleto?.nombre ?? "—" }}</span>
            <span class="shrink-0 tabular-nums">{{ texto(f(row), "precio") }}</span>
          </div>
        </div>
      </template>
      <template #empty>
        <icon name="confirmation-number-outline" size="2rem" />
        <span>No hay boletos con estos filtros.</span>
      </template>
    </DataGrid>

    <div v-if="datos" class="flex justify-center">
      <PaginadorLista :rows="pagina.porPagina" :first="(pagina.pagina - 1) * pagina.porPagina" :total-records="datos.total" :mas-de="datos.totalExacto === false" :rows-per-page-options="opciones?.porPagina ?? [10, 15, 25, 50, 100]" @page="paginar" />
    </div>

    <!-- Con varios, Consultar y Bitácora pasan de uno a otro; Cancelar, Revertir, Chequear y Correo van en cola. -->
    <ConsultarBoletoDialog :visible="dialogo === 'consultar'" :id="consultarId" @update:visible="cerrar" @ver="(id) => (consultarId = id)" @bitacora="bitacoraId = consultarId">
      <template v-if="colaConsulta && colaConsulta.ids.length > 1" #pie><NavegadorCola :posicion="colaConsulta.i" :total="colaConsulta.ids.length" @mover="(d) => (consultarId = moverCola(colaConsulta!, d))" /></template>
    </ConsultarBoletoDialog>
    <CancelarBoletoDialog :visible="dialogo === 'cancelar'" :boleto="enDialogo" @update:visible="cerrar" @listo="alTerminar" />
    <RevertirBoletoDialog :visible="dialogo === 'revertir'" :boleto="enDialogo" @update:visible="cerrar" @listo="alTerminar" />
    <ChequearBoletoDialog :visible="dialogo === 'chequear'" :boleto="enDialogo" @update:visible="cerrar" @listo="alTerminar" />
    <CorreoBoletoDialog :visible="dialogo === 'correo'" :boleto="enDialogo" @update:visible="cerrar" />
    <LoteBoletosDialog :visible="dialogo === 'lote'" :accion="lote?.accion ?? 'cancelar'" :boletos="lote?.boletos ?? []" @update:visible="cerrar" @listo="alTerminar" />
    <AnularBoletosDialog :visible="dialogo === 'anular'" :ids="paraDialogo" @update:visible="cerrar" @listo="alTerminar" />
    <BitacoraDialog v-if="bitacoraId !== null" :visible="true" tipo="boleto" :id="bitacoraId" @update:visible="(v: boolean) => !v && cerrarBitacora()">
      <template v-if="colaBitacora && colaBitacora.ids.length > 1" #pie><NavegadorCola :posicion="colaBitacora.i" :total="colaBitacora.ids.length" @mover="(d) => (bitacoraId = moverCola(colaBitacora!, d))" /></template>
    </BitacoraDialog>
    <EnviarPorChatDialog :visible="dialogo === 'chat'" :referencias="paraDialogo.map((id) => ({ tipo: 'BoletoAsiento', id }))" @update:visible="cerrar" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, toRaw, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { claveDeUsuario } from "@/core/auth/alcanceSesion";
import { fetchBoletosListado, fetchOpcionesBoletos } from "@/core/boleto/api";
import { CANALES, aQuery, alternarOrden, disponibilidadVarios, documentoTexto, etiquetaEstado, filtroInicial, paginaInicial, type AccionBoleto, type FiltroBoletos, type Pagina } from "@/core/boleto/listado";
import type { AccionLote } from "@/core/boleto/lote";
import type { CanalVenta, EstadoBoleto, TipoDocumento } from "@/core/boleto/types";
import type { BoletoFila, OpcionesBoletos, OrdenBoletos, PaginaBoletos } from "@/core/boleto/types";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import { horaMinuto } from "@/core/salida/calendario";
import type { SalidaCalendario } from "@/core/salida/types";
import { fecha, hora } from "@/core/venta/modelo";
import BitacoraDialog from "@/shared/bitacora/BitacoraDialog.vue";
import AnularBoletosDialog from "@/shared/boleto/AnularBoletosDialog.vue";
import { descargarBoletoPdf } from "@/shared/boleto/pdf";
import EnviarPorChatDialog from "@/shared/chat/EnviarPorChatDialog.vue";
import { anunciarEnPantalla } from "@/shared/chat/integracion";
import DataGrid from "@/shared/data-grid/DataGrid.vue";
import EmpresasCasillas from "@/shared/empresa/EmpresasCasillas.vue";
import GridText from "@/shared/data-grid/GridText.vue";
import CalendarioSalidas from "@/shared/salida-calendario/CalendarioSalidas.vue";
import { useCalendarioSalidasStore } from "@/shared/salida-calendario/store";
import { ESTADOS_CALENDARIO } from "@/core/salida/calendario";
import type { GridColumn } from "@/shared/data-grid/types";
import CancelarBoletoDialog from "@/shared/boleto/CancelarBoletoDialog.vue";
import RevertirBoletoDialog from "./RevertirBoletoDialog.vue";
import ChequearBoletoDialog from "./ChequearBoletoDialog.vue";
import ConsultarBoletoDialog from "./ConsultarBoletoDialog.vue";
import CorreoBoletoDialog from "./CorreoBoletoDialog.vue";
import LoteBoletosDialog from "./LoteBoletosDialog.vue";
import NavegadorCola from "./NavegadorCola.vue";

interface Columna extends GridColumn {
  /** Orden del backend al hacer clic en el título. */
  orden?: OrdenBoletos;
  /** Oculta hasta que se elija en «Columnas» (como en el legado). */
  oculta?: boolean;
}

/**
 * El orden de la pantalla: el id y la ruta, la salida, sube y baja, el asiento
 * (solo su ícono), cuándo se creó, dónde y quién lo vendió, el precio, el
 * cliente, y estado y documento al final. Las ocultas por defecto siguen
 * después. Estaciones con alias y usuario con su username (el nombre completo,
 * en el tooltip).
 */
const COLUMNAS: Columna[] = [
  { key: "id", label: "ID", width: "5.5rem", orden: "id", align: "end" },
  { key: "ruta", label: "Ruta", width: "2fr", minWidth: "10rem", orden: "ruta" },
  { key: "fecha", label: "Salida", width: "10rem", orden: "fecha" },
  { key: "sube", label: "Sube en", width: "6.5rem" },
  { key: "baja", label: "Baja en", width: "6.5rem" },
  { key: "asiento", label: "Asiento", width: "5.5rem", orden: "numero", align: "end" },
  { key: "creada", label: "Creado", width: "10rem", orden: "creada", oculta: true },
  { key: "estacion", label: "Estación", width: "6.5rem" },
  { key: "usuario", label: "User", width: "8rem" },
  { key: "precio", label: "Precio", width: "7rem", align: "end" },
  { key: "clienteBoleto", label: "Cliente", width: "14rem", orden: "clienteBoleto" },
  { key: "estado", label: "Estado", width: "5.5rem", align: "center" },
  { key: "documento", label: "Documento", width: "6.5rem", align: "center" },
  { key: "clase", label: "Clase", width: "4.5rem", align: "center", oculta: true },
  { key: "referenciaExterna", label: "Ref. externa", width: "9rem", oculta: true },
  { key: "autorizacion", label: "Autorización tarjeta", width: "9rem", oculta: true },
  { key: "clienteDocumento", label: "Cliente documento", width: "14rem", orden: "clienteDocumento", oculta: true },
  { key: "tipoPago", label: "Tipo pago", width: "7rem", oculta: true },
  { key: "reasignadoDe", label: "Reasignado de", width: "7rem", align: "end", oculta: true },
  { key: "empresa", label: "Empresa", width: "8rem", oculta: true },
];

/**
 * Las empresas del filtro en este orden (por el nombre que se muestra); las que
 * no estén van al final, en el orden del servidor.
 */
const EMPRESAS_ORDEN = ["PIONERA", "MAYA DE ORO", "ROSITA", "STARBUS-TRPACIF", "CORP PIONERA", "MITOCHA"];

const BOTONES: Array<{ accion: AccionBoleto; etiqueta: string; icono: string; ayuda: string; severidad?: "warn" | "danger" }> = [
  { accion: "consultar", etiqueta: "Consultar", icono: "visibility-outline", ayuda: "Ver todos los datos del boleto" },
  { accion: "cancelar", etiqueta: "Cancelar", icono: "person-off-outline", ayuda: "El pasajero no viaja: libera el asiento, conserva la venta y la factura" },
  { accion: "revertir", etiqueta: "Revertir", icono: "undo", ayuda: "El pasajero sí viaja: el cancelado vuelve a emitido si su asiento sigue libre" },
  { accion: "anular", etiqueta: "Anular", icono: "cancel-outline", ayuda: "Anula el boleto y su factura" },
  { accion: "chequear", etiqueta: "Chequear", icono: "how-to-reg-outline", ayuda: "El pasajero se presentó a abordar" },
  { accion: "reasignar", etiqueta: "Reasignar", icono: "swap-horiz", ayuda: "Cambiar de asiento o de salida" },
  { accion: "correo", etiqueta: "Correo", icono: "mail-outline", ayuda: "Enviar el boleto por correo" },
  { accion: "factura", etiqueta: "Imp. factura", icono: "print-outline", ayuda: "Reimprimir el ticket con la factura" },
  { accion: "pdf", etiqueta: "PDF", icono: "picture-as-pdf-outline", ayuda: "Descargar el boleto en PDF" },
  { accion: "bitacora", etiqueta: "Bitácora", icono: "history", ayuda: "Historial del boleto" },
  { accion: "chat", etiqueta: "Chat", icono: "forum-outline", ayuda: "Enviar el boleto por el chat" },
];
/** Tres grupos de acciones, en este orden; cada grupo se separa del siguiente. */
const GRUPOS_BOTONES: AccionBoleto[][] = [
  ["consultar", "factura", "pdf", "bitacora"],
  ["chat", "correo", "chequear"],
  ["reasignar", "anular", "cancelar", "revertir"],
];
const botones = GRUPOS_BOTONES.map((grupo) => grupo.map((accion) => BOTONES.find((b) => b.accion === accion)!));
/** El tooltip de cada botón: el nombre de la acción y, debajo, por qué no se puede (o a cuántos se aplica) o su ayuda. */
const ayudaDe = (a: (typeof BOTONES)[number]) => `${a.etiqueta}\n${estadoAcciones.value[a.accion].motivo ?? a.ayuda}`;
/** Las mismas acciones para el desplegable del teléfono. */
const accionesMenu = computed(() =>
  botones.flat().filter((a) => estadoAcciones.value[a.accion].visible).map((a) => ({
    valor: a.accion,
    etiqueta: a.etiqueta,
    icono: a.icono,
    deshabilitada: !estadoAcciones.value[a.accion].habilitada || ocupado.value === a.accion,
    motivo: estadoAcciones.value[a.accion].motivo,
    bloqueada: estadoAcciones.value[a.accion].conAutorizacion,
    peligro: a.severidad === "danger",
  })),
);

/** `.v2`: columnas renombradas y otras ocultas por defecto; lo guardado antes no aplica. */
const PREFERENCIAS = "boletos.columnas.v2";
type Dialogo = "consultar" | "cancelar" | "revertir" | "chequear" | "correo" | "anular" | "chat" | "lote";
/** Los boletos que un diálogo muestra de a uno (Consultar, Bitácora), y cuál se ve. */
interface Cola {
  ids: number[];
  i: number;
}

const route = useRoute();
const router = useRouter();

const opciones = shallowRef<OpcionesBoletos | null>(null);
const datos = shallowRef<PaginaBoletos | null>(null);
const cargando = ref(false);
const error = ref("");
const borrador = reactive<FiltroBoletos>(filtroInicial());
const aplicado = ref<FiltroBoletos>(filtroInicial());
const pagina = ref<Pagina>(paginaInicial());
const elegido = ref<BoletoFila | null>(null);
/** «Seleccionar varios»: casillas en la lista; los marcados (con sus datos) se conservan al cambiar de página o de filtros. */
const varios = ref(false);
const marcados = shallowRef<ReadonlyMap<number, BoletoFila>>(new Map());
const dialogo = ref<Dialogo | null>(null);
/** El boleto del diálogo de una acción sobre uno solo (Cancelar, Revertir, Chequear, Correo). */
const enDialogo = shallowRef<BoletoFila | null>(null);
/** Los ids que toman juntos Anular y Chat. */
const paraDialogo = ref<number[]>([]);
/** Cancelar, Revertir, Chequear o Correo sobre varios: la cola. */
const lote = shallowRef<{ accion: AccionLote; boletos: BoletoFila[] } | null>(null);
const colaConsulta = ref<Cola | null>(null);
const colaBitacora = ref<Cola | null>(null);
const consultarId = ref<number | null>(null);
const bitacoraId = ref<number | null>(null);
const ocupado = ref<AccionBoleto | null>(null);

// —— Columnas: visibles y anchos, recordados por usuario ——
function leerPreferencias(): { visibles?: string[]; anchos?: Record<string, string> } {
  try {
    return JSON.parse(localStorage.getItem(claveDeUsuario(PREFERENCIAS)) ?? "{}");
  } catch {
    return {};
  }
}
const preferencias = leerPreferencias();
const visibles = ref<string[]>(preferencias.visibles?.filter((k) => COLUMNAS.some((c) => c.key === k)) ?? COLUMNAS.filter((c) => !c.oculta).map((c) => c.key));
const anchos = ref<Record<string, string>>(preferencias.anchos ?? {});
watch(
  [visibles, anchos],
  () => {
    try {
      localStorage.setItem(claveDeUsuario(PREFERENCIAS), JSON.stringify({ visibles: visibles.value, anchos: anchos.value }));
    } catch {
      // Sin almacenamiento: solo dura la visita.
    }
  },
  { deep: true },
);

const columnasGrid = computed<GridColumn[]>(() =>
  COLUMNAS.filter((c) => visibles.value.includes(c.key)).map((c) => ({
    ...c,
    width: anchos.value[c.key] ?? c.width,
    sortable: !!c.orden,
    sort: c.orden && c.orden === pagina.value.orden ? pagina.value.dir : null,
  })),
);

function ordenar(key: string) {
  const orden = COLUMNAS.find((c) => c.key === key)?.orden;
  if (orden) pagina.value = alternarOrden(pagina.value, orden);
}
function redimensionar(key: string, ancho: string | null) {
  const resto = Object.fromEntries(Object.entries(anchos.value).filter(([k]) => k !== key));
  anchos.value = ancho ? { ...resto, [key]: ancho } : resto;
}
function ocultar(key: string) {
  if (visibles.value.length > 1) visibles.value = visibles.value.filter((k) => k !== key);
}

// —— Filtros ——
const borradorModificado = computed(() => borrador.id !== null || borrador.asiento !== null || borrador.clase !== null || borrador.salida !== null || borrador.ruta !== null || borrador.canales.length > 0 || borrador.mios || borrador.estados.length > 0);
/** Los estados son casillas: cada uno suma o quita del filtro (vacío = todos). */
const estadoMarcado = (e: EstadoBoleto) => borrador.estados.includes(e);
function alternarEstado(e: EstadoBoleto) {
  borrador.estados = estadoMarcado(e) ? borrador.estados.filter((x) => x !== e) : [...borrador.estados, e];
}

// La empresa sale de los controles del calendario (también acota las salidas del buscador).
const calendario = useCalendarioSalidasStore();
// El filtro de estados es de «Salidas» (comparte el store): aquí, el buscador de salidas vuelve a los de siempre.
calendario.estados = [...ESTADOS_CALENDARIO];
/** Al entrar, sin fecha: los boletos de cualquier día, los últimos creados primero. */
const sinFecha = ref(true);
watch(
  () => calendario.empresaIds,
  (e) => (borrador.empresas = [...e]),
  { immediate: true },
);
// La ruta fijada en la leyenda filtra los boletos; sus horarios (los chips de abajo) filtran por salida.
watch(
  () => calendario.fijada,
  (r) => {
    borrador.ruta = r;
    borrador.salida = null;
    aplicar();
  },
  { immediate: true },
);
/** Las salidas de la ruta fijada que se ven, por hora. */
const horarios = computed<SalidaCalendario[]>(() => (calendario.fijada === null || sinFecha.value ? [] : calendario.visibles.filter((s) => s.rutaId === calendario.fijada).sort((a, b) => a.fecha.localeCompare(b.fecha))));
const etiquetaHorario = (s: SalidaCalendario) => {
  const bus = s.busId !== null ? calendario.busPorId.get(s.busId)?.codigo : null;
  return [horaMinuto(s.fecha), bus ? `bus ${bus}` : null].filter(Boolean).join(" · ");
};
/** Pulsar un horario lo elige como salida (otra vez lo quita). */
function elegirHorario(id: number) {
  borrador.salida = borrador.salida === id ? null : id;
}
/** Las empresas del filtro, en `EMPRESAS_ORDEN`. */
const empresasFiltro = computed(() => {
  const rango = (nombre: string) => {
    const i = EMPRESAS_ORDEN.indexOf(nombre.toUpperCase());
    return i === -1 ? EMPRESAS_ORDEN.length : i;
  };
  return [...(calendario.opciones?.empresas ?? [])].sort((a, b) => rango(a.nombre) - rango(b.nombre));
});

/** Pasa el borrador a filtro aplicado (si cambió algo) y vuelve a la primera página. */
function aplicar() {
  const nuevo = structuredClone(toRaw(borrador));
  if (JSON.stringify(nuevo) === JSON.stringify(aplicado.value)) return;
  aplicado.value = nuevo;
  pagina.value = { ...pagina.value, pagina: 1 };
}
/** Valor numérico de lo escrito (null si está vacío o no hay dígitos): así cada tecla actualiza el filtro. */
function soloNumero(e: Event): number | null {
  const t = (e.target as HTMLInputElement).value.replace(/\D/g, "");
  return t ? Number(t) : null;
}
const CLASES = ["A", "B"] as const;
/** Pulsar un canal lo suma o lo quita (ninguno = todos), siempre en el orden de `CANALES`. */
function alternarCanal(c: CanalVenta) {
  const elegidos = borrador.canales.includes(c) ? borrador.canales.filter((x) => x !== c) : [...borrador.canales, c];
  borrador.canales = CANALES.map((x) => x.valor).filter((v) => elegidos.includes(v));
}

/** La columna Estado muestra solo esta inicial (como el estado de las salidas en la venta). */
const INICIAL_ESTADO: Record<EstadoBoleto, string> = { emitido: "E", chequeado: "Ch", transito: "T", finalizado: "F", cancelado: "Ca", anulado: "A", reasignado: "R", pospuesto: "P" };
const inicialEstado = (e: string) => INICIAL_ESTADO[e as EstadoBoleto] ?? e.charAt(0).toUpperCase();
/** Igual para el tipo de documento (dos letras donde la inicial se repite). */
const INICIAL_DOCUMENTO: Record<TipoDocumento, string> = { factura: "F", pendiente: "FP", sin_factura: "SF", agencia: "A", cortesia: "C", voucher: "V" };
const inicialDocumento = (d: TipoDocumento) => INICIAL_DOCUMENTO[d] ?? d.charAt(0).toUpperCase();

function limpiar() {
  calendario.fijada = null;
  Object.assign(borrador, { id: null, asiento: null, clase: null, salida: null, ruta: null, canales: [], mios: false, estados: [] });
}

// Los filtros se aplican al cambiar; el id y el asiento esperan a que se deje de escribir.
const ESPERA_TEXTO = 500;
let espera: ReturnType<typeof setTimeout> | undefined;
watch(
  () => [borrador.salida, borrador.clase, borrador.empresas.join(","), borrador.canales.join(","), borrador.mios, borrador.estados.join(",")],
  () => {
    clearTimeout(espera);
    aplicar();
  },
);
watch(
  () => [borrador.id, borrador.asiento],
  () => {
    clearTimeout(espera);
    espera = setTimeout(aplicar, ESPERA_TEXTO);
  },
);
// Otro día u otra hora: la lista vuelve a la primera página y la salida elegida se suelta (los horarios son del día y la hora vistos).
watch(
  () => [calendario.fecha, calendario.hora, sinFecha.value],
  () => {
    pagina.value = { ...pagina.value, pagina: 1 };
    borrador.salida = null;
  },
);
onBeforeUnmount(() => clearTimeout(espera));

function paginar(e: { page: number; rows: number }) {
  pagina.value = { ...pagina.value, pagina: e.rows === pagina.value.porPagina ? e.page + 1 : 1, porPagina: e.rows };
}

// —— Datos ——
/** La fecha del calendario es el día de las salidas (sus boletos en cualquier fecha de venta), y con su hora, solo esa; sin fecha, cualquier día. */
const consulta = computed(() => aQuery({ ...aplicado.value, fecha: sinFecha.value ? null : calendario.fecha, hora: sinFecha.value ? null : calendario.hora }, pagina.value));
let pedido = 0;
async function cargar() {
  const n = ++pedido;
  cargando.value = true;
  error.value = "";
  try {
    const r = await fetchBoletosListado(consulta.value);
    if (n !== pedido) return;
    datos.value = r;
    // El elegido se refresca con sus datos nuevos (o se suelta si ya no está); los marcados que vienen en la página, también (los demás siguen marcados).
    elegido.value = elegido.value ? (r.items.find((b) => b.id === elegido.value!.id) ?? null) : null;
    if (r.items.some((b) => marcados.value.has(b.id))) marcados.value = new Map([...marcados.value].map(([id, b]) => [id, r.items.find((x) => x.id === id) ?? b]));
  } catch (e) {
    if (n === pedido) error.value = e instanceof HttpError && e.status === 403 ? "No tiene permiso para ver los boletos (boleto.ver)." : e instanceof Error ? e.message : String(e);
  } finally {
    if (n === pedido) cargando.value = false;
  }
}
watch(consulta, cargar);

// —— Selección y acciones ——
/** A lo que se aplican las acciones: los marcados (con «Seleccionar varios») o el elegido. */
const objetivo = computed<BoletoFila[]>(() => (varios.value ? [...marcados.value.values()] : elegido.value ? [elegido.value] : []));
const seleccion = computed(() => new Set(objetivo.value.map((b) => String(b.id))));
const claseFila = (r: unknown) => ({ "fila-liberada": ["anulado", "reasignado", "cancelado", "pospuesto"].includes((r as BoletoFila).estado) });
const estadoAcciones = computed(() => disponibilidadVarios(objetivo.value, opciones.value?.puede ?? { cancelar: false, anular: false, reasignar: false, chequear: false }));

/** Un clic elige el boleto (otra vez, lo suelta); con «Seleccionar varios», lo marca o lo desmarca. */
function elegir(b: BoletoFila) {
  if (varios.value) marcar(b, !marcados.value.has(b.id));
  else elegido.value = elegido.value?.id === b.id ? null : b;
}
function marcar(b: BoletoFila, si: boolean) {
  const m = new Map(marcados.value);
  if (si) m.set(b.id, b);
  else m.delete(b.id);
  marcados.value = m;
}
/** La casilla de la cabecera: marca o desmarca los de esta página (los de otras siguen como estaban). */
function marcarPagina(si: boolean) {
  const m = new Map(marcados.value);
  for (const b of datos.value?.items ?? []) {
    if (si) m.set(b.id, b);
    else m.delete(b.id);
  }
  marcados.value = m;
}
const quitarMarcas = () => (marcados.value = new Map());
/** Al entrar, el elegido queda marcado; al salir, si quedó uno solo, ese es el elegido. */
function alternarVarios() {
  if (varios.value) {
    elegido.value = marcados.value.size === 1 ? [...marcados.value.values()][0]! : null;
    quitarMarcas();
  } else {
    marcados.value = new Map(elegido.value ? [[elegido.value.id, elegido.value]] : []);
    elegido.value = null;
  }
  varios.value = !varios.value;
}

/** Tras operar: la lista otra vez y los marcados de otras páginas, cada uno por su id (los de esta llegan con la lista). */
async function alTerminar() {
  await cargar();
  const fuera = [...marcados.value.keys()].filter((id) => !datos.value?.items.some((b) => b.id === id));
  if (!fuera.length) return;
  const filas = await Promise.all(fuera.map((id) => fetchBoletosListado(aQuery({ ...filtroInicial(), id }, paginaInicial())).then((r) => r.items.find((b) => b.id === id) ?? null, () => null)));
  marcados.value = new Map([...marcados.value].map(([id, b]) => [id, filas.find((x) => x?.id === id) ?? b]));
}

/** Pasa al anterior o al siguiente de una cola y devuelve su id. */
function moverCola(cola: Cola, delta: number): number {
  cola.i = Math.min(cola.ids.length - 1, Math.max(0, cola.i + delta));
  return cola.ids[cola.i]!;
}

/** Cada acción va sobre los elegidos que la admiten (los demás se omiten, y se avisa). */
async function ejecutar(accion: AccionBoleto) {
  const estado = estadoAcciones.value[accion];
  if (!estado.habilitada) return;
  const boletos = objetivo.value.filter((b) => estado.admiten.includes(b.id));
  const ids = boletos.map((b) => b.id);
  if (!ids.length) return;
  const omitidos = objetivo.value.length - ids.length;
  if (omitidos) notify.info(omitidos === 1 ? "Un boleto no lo admite y se omite." : `${omitidos} boletos no lo admiten y se omiten.`);
  switch (accion) {
    case "consultar":
      colaConsulta.value = { ids, i: 0 };
      consultarId.value = ids[0]!;
      dialogo.value = "consultar";
      break;
    case "bitacora":
      colaBitacora.value = { ids, i: 0 };
      bitacoraId.value = ids[0]!;
      break;
    case "reasignar":
      await router.push({ name: "venta", query: { reasignar: ids.join(",") } });
      break;
    case "factura":
      ocupado.value = "factura";
      try {
        const { reimprimirBoletos } = await import("@/shared/boleto/reimprimir");
        await reimprimirBoletos(ids);
      } catch (e) {
        notify.error(e instanceof Error ? e.message : "No se pudo reimprimir.");
      } finally {
        ocupado.value = null;
      }
      break;
    case "pdf":
      // Uno tras otro: cada PDF es un archivo (cada fallo se avisa solo).
      ocupado.value = "pdf";
      for (const id of ids) await descargarBoletoPdf(id);
      ocupado.value = null;
      break;
    case "anular":
    case "chat":
      paraDialogo.value = ids;
      dialogo.value = accion;
      break;
    default:
      if (boletos.length > 1) {
        lote.value = { accion, boletos };
        dialogo.value = "lote";
      } else {
        enDialogo.value = boletos[0]!;
        dialogo.value = accion;
      }
  }
}

function cerrar(visible: boolean) {
  if (visible) return;
  dialogo.value = null;
  colaConsulta.value = null;
  if (route.query.id) void router.replace({ query: { ...route.query, id: undefined } });
}
function cerrarBitacora() {
  bitacoraId.value = null;
  colaBitacora.value = null;
}

// Con el chat encima, los boletos elegidos se ofrecen para adjuntar.
anunciarEnPantalla(() => objetivo.value.map((b) => ({ tipo: "BoletoAsiento", id: b.id, etiqueta: `Boleto ${b.id} · asiento ${b.asiento} · ${b.sube} → ${b.baja}` })));

// —— Celdas ——
/** Columnas con valor corto (alias, username) y el completo en el tooltip; null = se muestra `texto`. */
function corta(b: BoletoFila, key: string): string | null {
  switch (key) {
    case "usuario":
      return b.username ?? null;
    case "estacion":
      return b.estacionAlias ?? null;
    case "sube":
      return b.subeAlias ?? null;
    case "baja":
      return b.bajaAlias ?? null;
    case "ruta":
      return b.rutaCorta ?? null;
    default:
      return null;
  }
}
const f = (r: unknown) => r as BoletoFila;
const cuando = (iso: string | null) => (iso ? `${fecha(iso)} ${hora(iso)}` : "—");
function texto(b: BoletoFila, key: string): string {
  switch (key) {
    case "fecha":
    case "creada":
      return cuando(b[key]);
    case "documento":
      return documentoTexto(b.documento);
    case "clienteDocumento":
      return b.clienteDocumento ? `${b.clienteDocumento.nombre} (${b.clienteDocumento.documento})` : "—";
    case "clienteBoleto":
      return b.clienteBoleto?.nombre ?? "—";
    case "precio":
      return b.precio ? `${b.precio.texto}${b.sinCobro ? " *" : ""}` : "—";
    default: {
      const v = (b as unknown as Record<string, unknown>)[key];
      return v === null || v === undefined || v === "" ? "" : String(v);
    }
  }
}

// `?id=`: filtra por ese boleto y lo abre.
function desdeRuta() {
  const id = Number(route.query.id);
  if (!Number.isInteger(id) || id <= 0) return false;
  Object.assign(borrador, { ...filtroInicial(), empresas: [...calendario.empresaIds], id });
  calendario.fijada = null;
  aplicado.value = structuredClone(toRaw(borrador));
  consultarId.value = id;
  dialogo.value = "consultar";
  return true;
}
watch(() => route.query.id, desdeRuta);

onMounted(async () => {
  if (!desdeRuta()) void cargar();
  opciones.value = await fetchOpcionesBoletos().catch(() => null);
});
</script>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.chip {
  border: 1px solid var(--p-surface-300);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-color);
  padding: 0.125rem 0.625rem;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
}
/* Con el dedo, el área táctil mínima (docs/frontend/responsive.md). */
@media (pointer: coarse) {
  .chip {
    min-height: var(--tap-min);
  }
}
.chip-on {
  border-color: var(--p-primary-color);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
/* Teléfono: acciones y columnas en la misma línea, al pie del bloque. */
.acciones {
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 5px;
}
.acciones-izq {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 0;
  flex: 1 1 0;
}
/* Antes del @container: con la misma especificidad gana la regla posterior. */
.acciones-botones {
  display: none;
  flex-wrap: wrap;
  gap: 0.375rem;
}
@container (width >= 36rem) {
  .acciones {
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .acciones-izq {
    flex-basis: 18rem;
  }
  .acciones-botones {
    display: flex;
  }
}
/* Separa los grupos de acciones: un trazo vertical con aire a cada lado. */
.acciones-separador {
  align-self: stretch;
  width: 1px;
  margin: 0.25rem 1rem;
  background: var(--p-surface-300);
}
.acciones-botones :deep(.p-button) {
  gap: 0.375rem;
}
.varios {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.25rem;
}
.varios :deep(.p-button) {
  gap: 0.375rem;
}
/* Antes de las empresas, el mismo trazo que separa los grupos de acciones. */
.filtros-separador {
  align-self: stretch;
  width: 1px;
  background: var(--p-surface-300);
}
/* Los títulos de las columnas, más marcados (el ordenado o filtrado conserva su color). */
:deep(.dg-head .dg-cell:not(.is-sorted, .is-filtered)) {
  color: var(--p-surface-700);
  font-weight: 600;
}
/* Estado: inicial en un círculo del color del estado (fondo 100, letra 700), igual que en la venta. */
.estado {
  display: inline-flex;
  width: 1.75rem;
  height: 1.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: var(--p-surface-200);
  color: var(--p-surface-700);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: default;
}
.estado--emitido {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--chequeado {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--transito {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--finalizado {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--cancelado {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--reasignado {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--pospuesto {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.estado--anulado {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
/* Tipo de documento: mismo círculo, un color por tipo. */
.documento--factura {
  background: var(--p-surface-200);
  color: var(--p-surface-700);
}
.documento--pendiente {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.documento--sin_factura {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.documento--agencia {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.documento--cortesia {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.documento--voucher {
  background: var(--p-surface-100);
  color: var(--p-surface-700);
}
.chips {
  align-items: center;
}
.filtro-campo {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
/* La leyenda de rutas con el tamaño de los chips de empresas (sin la sombra ni el margen de la grilla). */
:deep(.leyenda) {
  gap: 0.375rem;
}
:deep(.leyenda > *) {
  margin-bottom: 0;
}
:deep(.leyenda__item) {
  padding: 0.125rem 0.625rem;
  font-size: 0.75rem;
  font-weight: 500;
  gap: 0.3rem;
  box-shadow: none;
  max-width: none;
}
:deep(.leyenda__mas) {
  padding: 0.125rem 0.625rem;
}
.tarjeta {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  width: 100%;
}
:deep(.fila-liberada) {
  color: var(--p-text-muted-color);
}
</style>
