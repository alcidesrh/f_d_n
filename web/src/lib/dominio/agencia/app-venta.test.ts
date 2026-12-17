import { describe, expect, it } from 'vitest'
import type { SalidaResumen } from '#lib/dominio/venta/types.ts'
import { esAppAgencia, rutaDeLaAppAgencia } from '#lib/dominio/apps.ts'
import { correoValido, estadoFila, libres, precioDesde, salidasDeLaAgencia, salidasDeRegreso, nombreRuta, sigla, siglasRuta } from './app-venta.ts'

const GUA = { id: 1, nombre: 'Guatemala', alias: 'gua' }
const FLO = { id: 2, nombre: 'Flores', alias: null }
const Q = (centavos: number) => ({ centavos, moneda: 'GTQ', texto: `Q ${centavos / 100}` })

function salida(id: number, hora: string, extra: Partial<SalidaResumen> = {}): SalidaResumen {
  return {
    id,
    salida: hora,
    salidaEstacion: null,
    estado: 'programada',
    empresa: null,
    bus: null,
    ruta: { id: 10, nombre: 'Guatemala - Flores', origen: GUA, destino: FLO },
    vendidos: 10,
    capacidad: 40,
    precios: [{ clase: 'A', precio: Q(15000) }, { clase: 'B', precio: Q(12000) }],
    ...extra,
  } as SalidaResumen
}

const regreso = { id: 11, nombre: 'Flores - Guatemala', origen: FLO, destino: GUA }

describe('app de agencias', () => {
  it('se reconoce por la marca del User-Agent', () => {
    expect(esAppAgencia('Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0 Mobile FDN-Agencia/1')).toBe(true)
    expect(esAppAgencia('Mozilla/5.0 Chrome/131.0 Mobile FDN-Piloto/1')).toBe(false)
    expect(esAppAgencia('')).toBe(false)
  })

  it('deja abrir las pantallas de la agencia y el chat', () => {
    expect(rutaDeLaAppAgencia('/agencia')).toBe(true)
    expect(rutaDeLaAppAgencia('/agencia/ventas')).toBe(true)
    expect(rutaDeLaAppAgencia('/chat/3')).toBe(true)
    expect(rutaDeLaAppAgencia('/agencias/depositos')).toBe(false)
    expect(rutaDeLaAppAgencia('/')).toBe(false)
  })
})

describe('salidas de la agencia', () => {
  it('muestra solo sus rutas, sin canceladas ni pausadas, por hora', () => {
    const lista = [
      salida(1, '2026-12-13T18:00:00-06:00'),
      salida(2, '2026-12-13T06:00:00-06:00'),
      salida(3, '2026-12-13T07:00:00-06:00', { estado: 'cancelada' }),
      salida(4, '2026-12-13T08:00:00-06:00', { ventaPausada: true }),
      salida(5, '2026-12-13T09:00:00-06:00', { ruta: regreso }),
    ]
    expect(salidasDeLaAgencia(lista, [10]).map((s) => s.id)).toEqual([2, 1])
    expect(salidasDeLaAgencia(lista, [10, 11]).map((s) => s.id)).toEqual([2, 5, 1])
    expect(salidasDeLaAgencia(lista, [10, 11], 11).map((s) => s.id)).toEqual([5])
  })

  it('el regreso es la ruta inversa', () => {
    const lista = [salida(1, '2026-12-14T10:00:00-06:00'), salida(2, '2026-12-14T08:00:00-06:00', { ruta: regreso })]
    expect(salidasDeRegreso(lista, { origen: GUA, destino: FLO }).map((s) => s.id)).toEqual([2])
  })

  it('estado de la fila', () => {
    const ahora = Date.parse('2026-12-13T12:00:00-06:00')
    expect(estadoFila(salida(1, '2026-12-13T18:00:00-06:00'), ahora)).toBe('disponible')
    expect(estadoFila(salida(1, '2026-12-13T08:00:00-06:00'), ahora)).toBe('salio')
    expect(estadoFila(salida(1, '2026-12-13T18:00:00-06:00', { vendidos: 40 }), ahora)).toBe('llena')
    expect(estadoFila(salida(1, '2026-12-13T18:00:00-06:00', { precios: [{ clase: 'A', precio: null }] }), ahora)).toBe('sin-tarifa')
  })

  it('libres y precio desde', () => {
    expect(libres({ vendidos: 10, capacidad: 40 })).toBe(30)
    expect(libres({ vendidos: null, capacidad: null })).toBeNull()
    expect(precioDesde(salida(1, '2026-12-13T18:00:00-06:00'))?.centavos).toBe(12000)
    expect(precioDesde({ precios: [] })).toBeNull()
  })

  it('siglas', () => {
    expect(sigla(GUA)).toBe('GUA')
    expect(sigla(FLO)).toBe('FLO')
    expect(sigla(null)).toBe('?')
    expect(siglasRuta(regreso)).toBe('FLO → GUA')
  })

  it('nombre de la ruta con las estaciones, sin siglas', () => {
    expect(nombreRuta(regreso)).toBe('Flores → Guatemala')
    expect(nombreRuta({ origen: { ...GUA, nombre: ' ' }, destino: FLO })).toBe('GUA → Flores')
  })

  it('correo opcional', () => {
    expect(correoValido('')).toBe(true)
    expect(correoValido(' ana@correo.com ')).toBe(true)
    expect(correoValido('ana@')).toBe(false)
  })
})
