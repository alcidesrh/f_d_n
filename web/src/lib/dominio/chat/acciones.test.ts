import { describe, expect, it } from 'vitest'
import { accionesMensaje, avisoEliminar, subtituloCanal } from './acciones.ts'
import type { Canal, Mensaje, Perfil } from './tipos.ts'

const ana: Perfil = { id: 1, nombre: 'Ana', ambito: 'administracion', lugar: null }
const beto: Perfil = { id: 2, nombre: 'Beto', ambito: 'estacion', lugar: 'Flores' }
const msg = (autor: Perfil | null, extra: Partial<Mensaje> = {}): Mensaje => ({ id: 5, canal: 9, autor, texto: 'hola', fecha: '2026-12-15T10:00:00Z', adjuntos: [], archivos: [], respuesta: null, via: null, editado: false, reenviado: false, eliminado: false, ...extra })
const grupo = { tipo: 'grupo' as const, puedeEscribir: true, administro: false }
const acciones = (...a: Parameters<typeof accionesMensaje>) => accionesMensaje(...a).map((o) => o.accion)

describe('accionesMensaje', () => {
  it('a lo propio se le puede editar y eliminar', () => {
    expect(acciones(msg(ana), grupo, 1, false)).toEqual(['responder', 'reenviar', 'editar', 'copiar', 'eliminar'])
  })

  it('a lo ajeno de un grupo se le responde en privado y solo lo elimina quien administra', () => {
    expect(acciones(msg(beto), grupo, 1, false)).toEqual(['responder', 'privado', 'reenviar', 'copiar'])
    expect(acciones(msg(beto), { ...grupo, administro: true }, 1, false)).toContain('eliminar')
    expect(acciones(msg(beto), grupo, 1, true)).toContain('eliminar')
  })

  it('los avisos del sistema no se responden ni se reenvían', () => {
    expect(acciones(msg(null), { tipo: 'sistema', puedeEscribir: false, administro: false }, 1, false)).toEqual(['copiar'])
  })

  it('un mensaje eliminado no tiene acciones y el editado lleva al original', () => {
    expect(acciones(msg(ana, { eliminado: true }), grupo, 1, true)).toEqual([])
    const editado = accionesMensaje(msg(ana, { editado: true, respuesta: { id: 3, autor: 'Ana', extracto: 'hla' } }), grupo, 1, false)
    expect(editado.find((o) => o.accion === 'citado')?.etiqueta).toBe('Ver el original')
  })
})

describe('avisoEliminar', () => {
  it('dice a quién se le borra', () => {
    expect(avisoEliminar(msg(ana), { tipo: 'grupo' }, 1)).toBe('Se eliminará para todos los de la conversación.')
    expect(avisoEliminar(msg(beto), { tipo: 'grupo' }, 1)).toBe('Se eliminará el mensaje de Beto para todos los del grupo.')
  })
})

describe('subtituloCanal', () => {
  const base = { miembros: [ana, beto].map((p) => ({ ...p, via: null, emisor: false })), modo: 'abierto', contacto: beto } as unknown as Canal
  it('dice la presencia en un directo y los miembros en un grupo', () => {
    expect(subtituloCanal({ ...base, tipo: 'directo' }, (id) => id === 2)).toBe('En línea, Flores')
    expect(subtituloCanal({ ...base, tipo: 'grupo', modo: 'dirigido' }, (id) => id === 2)).toBe('2 miembros, 1 en línea, solo algunos escriben')
  })
})
