import { describe, expect, it } from 'vitest'
import { ESTADOS_CALENDARIO, aQueryCalendario, ahoraEn, diasQueCaben, diaConHora, enRango, filasPorHora, horaElegida, horaMinuto, indicesDeRango, leyenda, muescaCercana, muescasDe, nivel, rangoEntre, textoOcupacion, tonoRuta, totales, ventana, ventanaCentrada } from './calendario.ts'
import type { RutaCalendario, SalidaCalendario } from './types.ts'

const salida = (id: number, fecha: string, extra: Partial<SalidaCalendario> = {}): SalidaCalendario => ({
  id,
  fecha,
  estado: 'programada',
  atrasada: false,
  rutaId: 1,
  busId: 1,
  empresaId: 1,
  vendidos: 0,
  capacidad: 40,
  ...extra,
})

const ruta = (id: number, nombre: string): RutaCalendario => ({ id, nombre, origen: 'Guatemala', destino: 'Flores', origenAlias: 'GUA', destinoAlias: 'FLO' })

describe('calendario de salidas', () => {
  it('la hora del selector cuenta solo si el usuario la cambió; un día sin hora es 00:00', () => {
    expect(horaElegida(new Date(2026, 9, 22, 14, 30), '14:30')).toBeNull()
    expect(horaElegida(new Date(2026, 9, 22, 0, 0), null)).toBeNull()
    expect(horaElegida(new Date(2026, 9, 22, 15, 5), '14:30')).toBe('15:05')
    expect(horaElegida(new Date(2026, 9, 22, 0, 0), '14:30')).toBe('00:00')
    expect(diaConHora('2026-10-22', '06:45')).toEqual(new Date(2026, 9, 22, 6, 45))
    expect(diaConHora('2026-10-22', null)).toEqual(new Date(2026, 9, 22))
  })

  it('los minutos de la hora elegida van de cinco en cinco', () => {
    expect(horaElegida(new Date(2026, 9, 22, 15, 7), '14:30')).toBe('15:05')
    expect(horaElegida(new Date(2026, 9, 22, 15, 8), '14:30')).toBe('15:10')
    expect(horaElegida(new Date(2026, 9, 22, 14, 58), '14:30')).toBe('15:00')
    expect(horaElegida(new Date(2026, 9, 22, 0, 2), null)).toBeNull()
  })

  it('la ventana empieza en la fecha elegida', () => {
    expect(ventana('2026-10-22', 1)).toEqual(['2026-10-22'])
    expect(ventana('2026-10-22', 7)).toEqual(['2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28'])
    const quince = ventana('2026-10-31', 15)
    expect(quince).toHaveLength(15)
    expect(quince[0]).toBe('2026-10-31')
    expect(quince[14]).toBe('2026-11-14')
  })

  it('en la grilla la fecha elegida queda en medio; con un número par, sobra un día después', () => {
    expect(ventanaCentrada('2026-10-22', 1)).toEqual(['2026-10-22'])
    expect(ventanaCentrada('2026-11-01', 5)).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03'])
    expect(ventanaCentrada('2026-10-22', 4)).toEqual(['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24'])
  })

  it('caben tantas columnas como entren a lo ancho, en número impar y al menos una', () => {
    expect(diasQueCaben(1000, 136)).toBe(7)
    expect(diasQueCaben(1100, 136)).toBe(7)
    expect(diasQueCaben(1240, 136)).toBe(9)
    expect(diasQueCaben(50, 136)).toBe(1)
  })

  it('arma la query con el rango de la ventana; sin estados pide todos', () => {
    const f = { dias: ventana('2026-10-22', 7), estados: [...ESTADOS_CALENDARIO], empresas: [2, 5], ruta: null, bus: null }
    const q = new URLSearchParams(aQueryCalendario(f))
    expect(q.get('desde')).toBe('2026-10-22')
    expect(q.get('hasta')).toBe('2026-10-28')
    expect(q.get('empresa')).toBe('2,5')
    expect(new URLSearchParams(aQueryCalendario({ ...f, empresas: [] })).has('empresa')).toBe(false)
    expect(q.get('estado')).toBe('programada,abordando,iniciada,finalizada')
    expect(new URLSearchParams(aQueryCalendario({ ...f, estados: [] })).get('estado')).toBe('')
  })

  it('por defecto deja fuera las anuladas', () => {
    expect(ESTADOS_CALENDARIO).not.toContain('cancelada')
  })

  it('muestra asientos o porciento; sin capacidad, los asientos', () => {
    expect(textoOcupacion({ vendidos: 23, capacidad: 46 }, 'asientos')).toBe('23')
    expect(textoOcupacion({ vendidos: 23, capacidad: 46 }, 'porciento')).toBe('50%')
    expect(textoOcupacion({ vendidos: 5, capacidad: null }, 'porciento')).toBe('5')
    expect(nivel({ vendidos: 46, capacidad: 46 })).toBe('llena')
    expect(nivel({ vendidos: 40, capacidad: 46 })).toBe('alta')
    expect(nivel({ vendidos: 5, capacidad: 46 })).toBe('vacia')
    expect(nivel({ vendidos: 5, capacidad: null })).toBeNull()
  })

  it('una fila por cada hora y minuto con salidas en los días a la vista; en cada celda, por ruta', () => {
    const local = (d: number, h: number, min: number) => new Date(2026, 9, d, h, min).toISOString()
    const filas = filasPorHora(
      [salida(3, local(22, 6, 30), { rutaId: 2 }), salida(1, local(22, 6, 30), { rutaId: 1 }), salida(2, local(22, 6, 5)), salida(5, local(23, 0, 15)), salida(6, local(23, 6, 30)), salida(4, local(30, 7, 0))],
      ['2026-10-22', '2026-10-23'],
    )
    expect(filas.map((f) => f.hora)).toEqual(['00:15', '06:05', '06:30'])
    const seisYMedia = filas[2]!.celdas
    expect(seisYMedia.get('2026-10-22')!.map((s) => s.id)).toEqual([1, 3])
    expect(seisYMedia.get('2026-10-23')!.map((s) => s.id)).toEqual([6])
    // Un día sin salidas a esa hora no tiene celda.
    expect(filas[0]!.celdas.has('2026-10-22')).toBe(false)
    // Fuera de la ventana no aparece ni abre fila (las 07:00 del 30).
    expect(filas.some((f) => f.hora === '07:00')).toBe(false)
  })

  it('totaliza sin contar la capacidad de las anuladas', () => {
    expect(totales([salida(1, '2026-10-22T06:00:00-06:00', { vendidos: 10 }), salida(2, '2026-10-22T07:00:00-06:00', { vendidos: 0, estado: 'cancelada' })])).toEqual({
      salidas: 2,
      vendidos: 10,
      capacidad: 40,
    })
  })

  it('la leyenda trae solo las rutas con salidas, de más a menos', () => {
    const l = leyenda([salida(1, 'x', { rutaId: 2 }), salida(2, 'x', { rutaId: 2 }), salida(3, 'x', { rutaId: 1 })], [ruta(1, 'A'), ruta(2, 'B'), ruta(3, 'C')])
    expect(l.map((e) => [e.ruta.id, e.salidas])).toEqual([
      [2, 2],
      [1, 1],
    ])
  })

  it('la leyenda agrupa las rutas por origen: Guatemala, Aguilar Batres y Santa Elena primero; los demás después', () => {
    const rutas = [
      { ...ruta(1, 'Flores - Guate'), origen: 'Flores' },
      { ...ruta(2, 'Santa Elena - Guate'), origen: 'Santa Elena, Flores' },
      { ...ruta(3, 'Guate - Flores'), origen: 'Guatemala' },
      { ...ruta(4, 'Aguilar - Flores'), origen: 'Aguilar Batres' },
      { ...ruta(5, 'Guate - Peten'), origen: 'Guatemala' },
      { ...ruta(6, 'Flores - Peten'), origen: 'Flores' },
    ];
    const cuantas = { 1: 3, 2: 1, 3: 1, 4: 2, 5: 1, 6: 3 } as const;
    const items = Object.entries(cuantas).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => salida(Number(id) * 10 + i, 'x', { rutaId: Number(id) })));
    expect(leyenda(items, rutas).map((e) => e.ruta.id)).toEqual([3, 5, 4, 2, 1, 6]);
  });

  it('el tono de una ruta es estable y separa ids vecinos', () => {
    expect(tonoRuta(5)).toBe(tonoRuta(5))
    expect(Math.abs(tonoRuta(1) - tonoRuta(2))).toBeGreaterThan(90)
  })

  it('lee la hora local de una salida como HH:MM', () => {
    expect(horaMinuto(new Date(2026, 9, 22, 6, 30).toISOString())).toBe('06:30')
    expect(horaMinuto(new Date(2026, 9, 22, 23, 5).toISOString())).toBe('23:05')
  })

  it('ubica el ahora', () => {
    expect(ahoraEn(new Date(2026, 9, 22, 14, 30, 40))).toEqual({ dia: '2026-10-22', hora: '14:30' })
  })

  describe('rango de horas', () => {
    const local = (d: number, h: number, min: number) => new Date(2026, 9, d, h, min).toISOString()
    const muescas = ['05:45', '06:00', '06:30', '10:15', '22:00']

    it('las muescas son las horas distintas de los días a la vista, en orden', () => {
      const items = [salida(1, local(22, 10, 15)), salida(2, local(22, 6, 0)), salida(3, local(23, 6, 0)), salida(4, local(30, 4, 0))]
      expect(muescasDe(items, ['2026-10-22', '2026-10-23'])).toEqual(['06:00', '10:15'])
    })

    it('incluye los dos extremos; sin rango, todo cae', () => {
      const r = { desde: '06:00', hasta: '10:15' }
      expect(['05:45', '06:00', '08:00', '10:15', '10:16'].map((h) => enRango(h, r))).toEqual([false, true, true, true, false])
      expect(enRango('23:59', null)).toBe(true)
    })

    it('ubica las palancas en las muescas que caen en el rango', () => {
      expect(indicesDeRango(muescas, null)).toEqual([0, 4])
      expect(indicesDeRango(muescas, { desde: '06:00', hasta: '10:15' })).toEqual([1, 3])
      // Con otras muescas (otros días), la primera desde y la última hasta.
      expect(indicesDeRango(muescas, { desde: '06:10', hasta: '21:00' })).toEqual([2, 3])
      // Las dos en la misma muesca: un solo horario.
      expect(indicesDeRango(muescas, { desde: '06:30', hasta: '06:30' })).toEqual([2, 2])
      // Ninguna muesca en el rango.
      expect(indicesDeRango(muescas, { desde: '07:00', hasta: '09:00' })).toBeNull()
      expect(indicesDeRango([], null)).toBeNull()
    })

    it('de la primera a la última muesca no filtra', () => {
      expect(rangoEntre(muescas, 0, 4)).toBeNull()
      expect(rangoEntre(muescas, 1, 4)).toEqual({ desde: '06:00', hasta: '22:00' })
      expect(rangoEntre(muescas, 2, 2)).toEqual({ desde: '06:30', hasta: '06:30' })
    })

    it('al soltar, la muesca más cercana sin pasar de la otra palanca', () => {
      expect(muescaCercana(0, 25, 0, 4)).toBe(0)
      expect(muescaCercana(37, 25, 0, 4)).toBe(1)
      expect(muescaCercana(38, 25, 0, 4)).toBe(2)
      // La de la izquierda no cruza a la de la derecha (en la 2).
      expect(muescaCercana(90, 25, 0, 2)).toBe(2)
      // La de la derecha no cruza a la de la izquierda (en la 3).
      expect(muescaCercana(10, 25, 3, 4)).toBe(3)
    })
  })
})
