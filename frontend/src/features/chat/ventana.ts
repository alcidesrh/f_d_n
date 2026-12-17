/**
 * Estado de la ventana del chat (persistido): modo, abierta, minimizada,
 * maximizada, la caja de la flotante y la última conversación. El ícono del
 * encabezado la vuelve a mostrar tal como estaba. Geometría pura en
 * `core/chat/ventana.ts`.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { LocationQuery, RouteParams } from 'vue-router'
import type { Referencia } from '@/core/chat/types'
import { MOVIL, type Caja, type ModoVentana } from '@/core/chat/ventana'
import { esAppAgencia } from '@/core/agencia/app'
import { esAppPiloto } from '@/core/piloto/app'

export type Seccion = 'chat' | 'correo'

/**
 * Pantalla de teléfono (más angosta que `MOVIL`): el chat es siempre su
 * página, a pantalla completa, como una app de mensajería; el modo elegido
 * (esquina, flotante) vuelve al ensanchar. Del navegador, no del usuario: va
 * fuera de la store, que se rehace al cambiar de usuario.
 */
const consultaMovil = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(`(width < ${MOVIL}px)`) : null
const movil = ref(consultaMovil?.matches ?? false)
const appPiloto = esAppPiloto() || esAppAgencia()
consultaMovil?.addEventListener('change', (e) => (movil.value = e.matches))

export const useVentanaChat = defineStore(
  'chat-ventana',
  () => {
    const modo = ref<ModoVentana>('centro')
    /** Solo esquina y flotante: cerrada no se ve (en centro es una página). */
    const abierta = ref(false)
    const minimizada = ref(false)
    const maximizada = ref(false)
    const flotante = ref<Caja | null>(null)
    /** Última conversación en pantalla (la ventana y la página la recuerdan). */
    const canal = ref<number | null>(null)
    /** Registro por adjuntar al abrir (p. ej. "Reportar por chat"); no se persiste. */
    const adjuntar = ref<Referencia | null>(null)
    /** Última página fuera del chat: a ella se vuelve al pasar de centro a ventana. */
    const pagina = ref<string | null>(null)
    /** Directo recién abierto por «Responder en privado»: su conversación cita el reenvío al montarse. No se persiste. */
    const citarAlAbrir = ref<number | null>(null)
    /** Sube con cada `invocar()` estando ya a la vista: la ventana llama la atención. */
    const llamado = ref(0)
    /** Lo que muestra: los mensajes del chat o el correo (ADR-048), que cohabitan en la misma ventana. */
    const seccion = ref<Seccion>('chat')
    /** Último correo en pantalla. */
    const correo = ref<number | null>(null)
    /** Borrador en el redactor (sigue abierto al recargar o navegar). */
    const borrador = ref<number | null>(null)
    /** El redactor está abierto (con o sin borrador creado: nace al escribir). */
    const redactando = ref(false)

    // En los APK de pilotos y de agencias (ADR-085, ADR-086) el chat es siempre su página: no hay shell que lleve la ventana.
    const esVentana = computed(() => !movil.value && !appPiloto && modo.value !== 'centro')
    /** La conversación se está leyendo (marca leído lo que llega). */
    const aLaVista = computed(() => !esVentana.value || (abierta.value && !minimizada.value))

    function abrir(id: number | null = canal.value, registro: Referencia | null = null) {
      seccion.value = 'chat'
      canal.value = id
      adjuntar.value = registro
      abierta.value = true
      minimizada.value = false
    }

    function abrirCorreo(id: number | null = correo.value) {
      seccion.value = 'correo'
      correo.value = id
      abierta.value = true
      minimizada.value = false
    }

    /**
     * El ícono del encabezado. Cerrada: reaparece tal como estaba (modo,
     * minimizada o maximizada). Minimizada a la vista: se restaura. Ya a la
     * vista: se señala.
     */
    function invocar() {
      if (!abierta.value) abierta.value = true
      else if (minimizada.value) minimizada.value = false
      else llamado.value++
    }

    function cambiarModo(nuevo: ModoVentana) {
      if (nuevo === modo.value) return
      modo.value = nuevo
      minimizada.value = false
      abierta.value = nuevo !== 'centro'
    }

    const minimizar = () => esVentana.value && (minimizada.value = true)
    const restaurar = () => (minimizada.value = false)
    const alternarMaximizada = () => {
      maximizada.value = !maximizada.value
      minimizada.value = false
    }
    const cerrar = () => esVentana.value && (abierta.value = false)

    return { modo, abierta, pagina, minimizada, maximizada, flotante, canal, adjuntar, citarAlAbrir, llamado, seccion, correo, borrador, redactando, movil, esVentana, aLaVista, abrir, abrirCorreo, invocar, cambiarModo, minimizar, restaurar, alternarMaximizada, cerrar }
  },
  { persist: { pick: ['modo', 'abierta', 'minimizada', 'maximizada', 'flotante', 'canal', 'seccion', 'correo', 'borrador', 'redactando'] } },
)

/** El correo de una ruta `/correo/:correo?`. */
export function correoDeRuta(params: RouteParams): number | null {
  const id = Number(params.correo)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Conversación y registro por adjuntar de una ruta `/chat/:canal?adjuntar=Tipo:id`. */
export function destinoDeRuta(params: RouteParams, query: LocationQuery): { canal: number | null; adjuntar: Referencia | null } {
  const id = Number(params.canal)
  const [tipo, ref] = String(query.adjuntar ?? '').split(':')
  return {
    canal: Number.isInteger(id) && id > 0 ? id : null,
    adjuntar: tipo && Number(ref) > 0 ? { tipo, id: Number(ref) } : null,
  }
}
