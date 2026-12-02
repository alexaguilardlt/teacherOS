import { describe, expect, it } from 'vitest'
import { importarTemario, resumenImportacion } from './importarTemario'

function ids() {
  let n = 0
  return () => `id-${++n}`
}

const cabecera = ['Tema', 'Punto del tema', 'Sesiones', 'Tipo']

describe('importarTemario', () => {
  it('agrupa las filas seguidas del mismo tema y deja los exámenes sueltos', () => {
    const { elementos, errores } = importarTemario([
      cabecera,
      ['1. Los seres vivos', 'Características', 2, ''],
      ['1. Los seres vivos', 'La célula', 1.5, null],
      [null, 'Examen tema 1', 1, 'Examen'],
      ['2. Los hongos', 'Hongos y levaduras', '1,5', 'contenido']
    ], ids())

    expect(errores).toEqual([])
    expect(elementos).toEqual([
      {
        clienteId: 'id-1',
        clase: 'tema',
        nombre: '1. Los seres vivos',
        duracionSesiones: 1,
        subtemas: [
          { clienteId: 'id-2', nombre: 'Características', duracionSesiones: 2 },
          { clienteId: 'id-3', nombre: 'La célula', duracionSesiones: 1.5 }
        ]
      },
      { clienteId: 'id-4', clase: 'suelto', tipo: 'examen', nombre: 'Examen tema 1', duracionSesiones: 1 },
      {
        clienteId: 'id-5',
        clase: 'tema',
        nombre: '2. Los hongos',
        duracionSesiones: 1,
        subtemas: [{ clienteId: 'id-6', nombre: 'Hongos y levaduras', duracionSesiones: 1.5 }]
      }
    ])
  })

  it('un tema con una sola fila sin punto es el tema entero', () => {
    const { elementos } = importarTemario([cabecera, ['Ecuaciones', '', 4]], ids())
    expect(elementos).toEqual([{ clienteId: 'id-1', clase: 'tema', nombre: 'Ecuaciones', duracionSesiones: 4, subtemas: [] }])
  })

  it('si un tema mezcla filas con y sin punto, la fila sin punto queda como punto en su sitio', () => {
    const { elementos } = importarTemario([
      cabecera,
      ['Ecuaciones', '', 1],
      ['Ecuaciones', 'Sistemas', 2]
    ], ids())

    expect(elementos[0]).toMatchObject({
      subtemas: [{ nombre: 'Ecuaciones', duracionSesiones: 1 }, { nombre: 'Sistemas', duracionSesiones: 2 }]
    })
  })

  it('reconoce cabeceras con otros nombres, tildes y en otro orden, y la cabecera no tiene por qué ir en la primera fila', () => {
    const { elementos, errores } = importarTemario([
      ['Planificación Biología 1º ESO'],
      [],
      ['Nº sesiones', 'Unidad didáctica', 'Subtema'],
      [3, 'La Tierra', 'Las capas']
    ], ids())

    expect(errores).toEqual([])
    expect(elementos[0]).toMatchObject({ nombre: 'La Tierra', subtemas: [{ nombre: 'Las capas', duracionSesiones: 3 }] })
  })

  it('el tipo admite mayúsculas, tildes y sinónimos', () => {
    const { elementos } = importarTemario([
      cabecera,
      ['', 'Repaso general', 1, 'REPASO'],
      ['', 'Presentaciones', 2, 'Exposición oral'],
      ['', 'Control', 1, 'control'],
      ['', '', 1, 'Otro']
    ], ids())

    expect(elementos.map(e => e.clase === 'suelto' ? [e.tipo, e.nombre] : null)).toEqual([
      ['repaso', 'Repaso general'],
      ['exposicion_oral', 'Presentaciones'],
      ['examen', 'Control'],
      ['otro', 'Otro']
    ])
  })

  it('salta las filas vacías', () => {
    const { elementos } = importarTemario([cabecera, ['A', 'a1', 1], [null, '', undefined], ['A', 'a2', 1]], ids())
    expect(elementos).toHaveLength(1)
    expect(elementos[0]).toMatchObject({ subtemas: [{ nombre: 'a1' }, { nombre: 'a2' }] })
  })

  it('avisa de cada fila mala con su número de fila de la hoja', () => {
    const { errores } = importarTemario([
      cabecera,
      ['A', 'a1', ''],
      ['A', 'a2', 'dos'],
      ['A', 'a3', 1.25],
      ['A', 'a4', 0],
      ['A', 'a5', 1, 'Excursión'],
      ['A', '', '']
    ], ids())

    expect(errores.map(e => e.fila)).toEqual([2, 3, 4, 5, 6, 7])
    expect(errores[0]!.mensaje).toBe('Falta el número de sesiones.')
    expect(errores[1]!.mensaje).toContain('"dos" no es un número de sesiones válido')
    expect(errores[4]!.mensaje).toContain('Tipo "Excursión" desconocido')
    expect(errores[5]!.mensaje).toBe('Falta el número de sesiones.')
  })

  it('acepta "2 sesiones", "1 sesión" y "1,5 sesiones" como número', () => {
    const { elementos, errores } = importarTemario([cabecera, ['A', 'a1', '2 sesiones'], ['A', 'a2', '1 sesión'], ['A', 'a3', '1,5 sesiones']], ids())
    expect(errores).toEqual([])
    expect(elementos[0]).toMatchObject({ subtemas: [{ duracionSesiones: 2 }, { duracionSesiones: 1 }, { duracionSesiones: 1.5 }] })
  })

  it('otras unidades no se leen como sesiones', () => {
    const { errores } = importarTemario([cabecera, ['A', 'a1', '2 semanas'], ['A', 'a2', '50 min']], ids())
    expect(errores.map(e => e.fila)).toEqual([2, 3])
    expect(errores[0]!.mensaje).toContain('"2 semanas" no es un número de sesiones válido')
  })

  it('más de 30 sesiones para un punto es un error (seguramente son minutos)', () => {
    const { errores } = importarTemario([cabecera, ['A', 'a1', 55], ['A', 'a2', 30]], ids())
    expect(errores).toEqual([{ fila: 2, mensaje: expect.stringContaining('¿son minutos u horas?') }])
  })

  it('"Duración" a secas no se toma como columna de sesiones', () => {
    const { elementos, errores } = importarTemario([['Tema', 'Punto', 'Duración'], ['A', 'a1', 50]], ids())
    expect(elementos).toEqual([])
    expect(errores[0]!.mensaje).toContain('"Sesiones"')
  })

  it('una fila sin tema sigue el tema de arriba (celdas combinadas)', () => {
    const { elementos, errores } = importarTemario([
      cabecera,
      ['A', 'a1', 1],
      [null, 'a2', 1],
      ['', 'a3', 2]
    ], ids())

    expect(errores).toEqual([])
    expect(elementos).toHaveLength(1)
    expect(elementos[0]).toMatchObject({ nombre: 'A', subtemas: [{ nombre: 'a1' }, { nombre: 'a2' }, { nombre: 'a3' }] })
  })

  it('después de un examen, una fila sin tema necesita su tema', () => {
    const { errores } = importarTemario([cabecera, ['A', 'a1', 1], ['', 'Examen', 1, 'examen'], ['', 'b1', 1]], ids())
    expect(errores).toEqual([{ fila: 4, mensaje: 'Falta el tema de "b1".' }])
  })

  it('una celda que Excel ha convertido en fecha es un error, no se vacía sin avisar', () => {
    const { errores } = importarTemario([cabecera, ['A', new Date(Date.UTC(2026, 1, 1)), 1]], ids())
    expect(errores).toEqual([{ fila: 2, mensaje: expect.stringContaining('Excel ha convertido la celda de punto del tema en una fecha') }])
  })

  it('con "Bloque" y "Unidad didáctica", el tema es la unidad', () => {
    const { elementos } = importarTemario([
      ['Bloque', 'Unidad didáctica', 'Contenidos', 'Sesiones'],
      ['Bloque 1', 'U1', 'c1', 1],
      ['Bloque 1', 'U2', 'c2', 1]
    ], ids())

    expect(elementos.map(e => e.nombre)).toEqual(['U1', 'U2'])
  })

  it('sin la columna de sesiones o de tema no importa nada y explica qué falta', () => {
    const sinSesiones = importarTemario([['Tema', 'Punto'], ['A', 'a1']], ids())
    expect(sinSesiones.elementos).toEqual([])
    expect(sinSesiones.errores).toEqual([{ fila: 1, mensaje: expect.stringContaining('"Sesiones"') }])

    const sinTema = importarTemario([['Punto', 'Sesiones'], ['a1', 1]], ids())
    expect(sinTema.errores).toEqual([{ fila: 1, mensaje: expect.stringContaining('"Tema"') }])
  })

  it('una hoja vacía o solo con cabecera es un error', () => {
    expect(importarTemario([], ids()).errores[0]!.mensaje).toBe('La hoja está vacía.')
    expect(importarTemario([cabecera], ids()).errores[0]!.mensaje).toContain('No hay ninguna fila')
  })
})

describe('resumenImportacion', () => {
  it('cuenta temas, puntos, elementos sueltos y sesiones', () => {
    const { elementos } = importarTemario([
      cabecera,
      ['A', 'a1', 2],
      ['A', 'a2', 1.5],
      ['B', '', 3],
      ['', 'Examen', 1, 'examen']
    ], ids())

    expect(resumenImportacion(elementos)).toEqual({ temas: 2, puntos: 2, sueltos: 1, sesiones: 7.5 })
  })
})
