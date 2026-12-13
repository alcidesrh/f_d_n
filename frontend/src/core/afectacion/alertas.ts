/**
 * Alertas de afectaciones (ADR-085): las graves y urgentes de los tipos con
 * alerta (las que reportan los pilotos) interrumpen la sesión de quien las
 * atiende. El aviso sale al entrar y cada vez que llega una nueva; quien la
 * revisa no la vuelve a ver en esta sesión, pero sí en la siguiente mientras
 * siga sin resolver. La campana las cuenta todas.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { fetchAlertas } from './api'
import type { AlertaAfectacion } from './tipos'

/** Cada cuánto se vuelven a pedir mientras hay sesión. */
export const CADA_MS = 60_000

/** Las que el aviso muestra: las no revisadas, lo urgente primero (el backend ya las ordena). */
export function porMostrar(
  alertas: AlertaAfectacion[],
  revisadas: ReadonlySet<number>,
): AlertaAfectacion[] {
  return alertas.filter((a) => !revisadas.has(a.id))
}

export const useAlertasAfectacionStore = defineStore('alertas-afectacion', () => {
  const alertas = shallowRef<AlertaAfectacion[]>([])
  /** Revisadas en esta sesión: la store es del usuario, se descarta al salir. */
  const revisadas = ref(new Set<number>())
  const pendientes = computed(() => porMostrar(alertas.value, revisadas.value))
  /** Si se están pidiendo (quien atiende afectaciones). */
  const activa = ref(false)
  let timer: ReturnType<typeof setInterval> | null = null

  async function cargar() {
    try {
      alertas.value = (await fetchAlertas()).alertas
    } catch {
      // Sin respuesta se queda con las de antes; la próxima vuelta lo reintenta.
    }
  }

  function iniciar() {
    detener()
    activa.value = true
    void cargar()
    timer = setInterval(() => void cargar(), CADA_MS)
  }

  function detener() {
    if (timer) clearInterval(timer)
    timer = null
    activa.value = false
  }

  function revisar(ids: number[]) {
    const s = new Set(revisadas.value)
    for (const id of ids) s.add(id)
    revisadas.value = s
  }

  function limpiar() {
    detener()
    alertas.value = []
    revisadas.value = new Set()
  }

  return { alertas, pendientes, activa, cargar, iniciar, detener, revisar, limpiar }
})
