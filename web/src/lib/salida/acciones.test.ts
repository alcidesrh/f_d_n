import { describe, expect, it } from 'vitest'
import type { SalidaFila } from '#lib/dominio/salida/types.ts'
import { accionesDe } from './acciones.ts'

const fila = (o: Partial<SalidaFila> = {}): SalidaFila => ({
  id: 1,
  fecha: '2026-12-20T08:00:00-06:00',
  estado: 'programada',
  atrasada: false,
  ruta: { id: 1, nombre: 'Guatemala a Flores', origen: 'Guatemala', destino: 'Flores', paradas: 4, duracionMinutos: 480 },
  bus: { id: 3, codigo: 'B-12', matricula: null, empresaId: 1, croquisId: 2, claseId: null },
  empresa: null,
  vendidos: 0,
  capacidad: 40,
  ventaPausada: false,
  ...o,
})
const todo = { crear: true, editar: true, anular: true, eliminar: true }
const nombres = (g: ReturnType<typeof accionesDe>) => g.flat().map((a) => a.accion)

describe('accionesDe', () => {
  it('una programada con todos los permisos ofrece todo', () => {
    expect(nombres(accionesDe(fila(), todo))).toEqual(['ver', 'bitacora', 'chequear', 'pausar', 'cambiar-bus', 'pasar-pasajeros', 'manifiesto-interno', 'manifiesto-piloto', 'editar', 'anular', 'eliminar'])
  })
  it('con la venta pausada, la ofrece reanudar', () => {
    expect(nombres(accionesDe(fila({ ventaPausada: true }), todo))).toContain('reanudar')
  })
  it('una finalizada solo se mira', () => {
    expect(nombres(accionesDe(fila({ estado: 'finalizada' }), todo))).toEqual(['ver', 'bitacora', 'manifiesto-interno', 'manifiesto-piloto'])
  })
  it('una anulada se puede eliminar, no editar', () => {
    const n = nombres(accionesDe(fila({ estado: 'cancelada' }), todo))
    expect(n).toContain('eliminar')
    expect(n).not.toContain('editar')
  })
  it('sin bus no hay traslado ni pausa', () => {
    expect(nombres(accionesDe(fila({ bus: null }), todo))).not.toContain('pausar')
  })
  it('sin permisos, nada que cambie la salida', () => {
    expect(nombres(accionesDe(fila(), null, false))).toEqual(['bitacora', 'chequear', 'manifiesto-interno', 'manifiesto-piloto'])
  })
})
