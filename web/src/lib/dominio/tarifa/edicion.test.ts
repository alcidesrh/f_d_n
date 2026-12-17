import { describe, expect, it } from 'vitest'
import {
  altaDeTarifa,
  cambioDeTarifa,
  erroresNuevaTarifa,
  fechaHoraLocal,
  horaDe,
  nuevaTarifa,
  type NuevaTarifa,
} from './edicion.ts'

describe('horaDe', () => {
  it('deja HH:mm y quita los segundos', () => {
    expect(horaDe('08:30')).toBe('08:30')
    expect(horaDe('08:30:15')).toBe('08:30')
  })

  it('vacía o inválida, null', () => {
    expect(horaDe('')).toBeNull()
    expect(horaDe('25:00')).toBeNull()
    expect(horaDe(null)).toBeNull()
  })
})

describe('cambioDeTarifa', () => {
  it('las relaciones van como IRI (o null para "cualquiera")', () => {
    expect(cambioDeTarifa('busClaseId', 2)).toEqual({ busClase: '/api/bus_clases/2' })
    expect(cambioDeTarifa('busId', null)).toEqual({ bus: null })
  })

  it('el precio va como precioMonto y no admite negativos', () => {
    expect(cambioDeTarifa('precio', 125.5)).toEqual({ precioMonto: 125.5 })
    expect(cambioDeTarifa('precio', -1)).toBeNull()
    expect(cambioDeTarifa('precio', null)).toBeNull()
  })

  it('la clase de asiento es A o B; vacía no se guarda', () => {
    expect(cambioDeTarifa('clase', 'B')).toEqual({ clase: 'B' })
    expect(cambioDeTarifa('clase', null)).toBeNull()
  })

  it('una hora vacía abre ese extremo; una inválida no se guarda', () => {
    expect(cambioDeTarifa('horaDesde', '')).toEqual({ horaDesde: null })
    expect(cambioDeTarifa('horaHasta', '22:15:00')).toEqual({ horaHasta: '22:15' })
    expect(cambioDeTarifa('horaHasta', '99:00')).toBeNull()
  })
})

describe('alta', () => {
  const ahora = new Date(2026, 10, 29, 9, 5)
  const lista = (over: Partial<NuevaTarifa> = {}): NuevaTarifa => ({
    ...nuevaTarifa({ origen: 'Guatemala', destino: 'Flores' }, ahora),
    precio: 150,
    ...over,
  })

  it('arranca con el nombre del trayecto, clase A y vigente desde ahora', () => {
    const f = nuevaTarifa({ origen: 'Guatemala', destino: 'Flores' }, ahora, 7)
    expect(f).toMatchObject({ nombre: 'Guatemala → Flores', clase: 'A', empresaId: 7, precio: null })
    expect(f.vigenteDesde).toBe(ahora)
  })

  it('pide nombre, clase, precio y vigencia; la empresa solo sin alcance sobre todas', () => {
    const vacia = lista({ nombre: ' ', clase: null, precio: null, vigenteDesde: null })
    expect(Object.keys(erroresNuevaTarifa(vacia, true)).sort()).toEqual(['clase', 'nombre', 'precio', 'vigenteDesde'])
    expect(erroresNuevaTarifa(lista(), false)).toEqual({ empresaId: 'Elija la empresa.' })
    expect(erroresNuevaTarifa(lista(), true)).toEqual({})
  })

  it('rechaza un precio negativo y una hora que no es hora', () => {
    expect(erroresNuevaTarifa(lista({ precio: -5, horaDesde: '7' }), true)).toEqual({
      precio: 'El precio no puede ser negativo.',
      horaDesde: 'Hora no válida.',
    })
  })

  it('el cuerpo lleva el trayecto fijo, IRIs, horas HH:mm y la vigencia en hora local', () => {
    const cuerpo = altaDeTarifa(lista({ empresaId: 1, busClaseId: 2, horaDesde: '06:00:00' }), 3)
    expect(cuerpo).toEqual({
      nombre: 'Guatemala → Flores',
      trayecto: '/api/trayectos/3',
      empresa: '/api/empresas/1',
      clase: 'A',
      busClase: '/api/bus_clases/2',
      bus: null,
      horaDesde: '06:00',
      horaHasta: null,
      precioMonto: 150,
      vigenteDesde: '2026-11-29T09:05',
    })
  })

  it('fechaHoraLocal rellena con ceros', () => {
    expect(fechaHoraLocal(new Date(2027, 0, 3, 4, 7))).toBe('2027-01-03T04:07')
  })
})
