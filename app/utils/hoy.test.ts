import { describe, expect, it } from 'vitest'
import { resumenHoy } from './hoy'

const hoy = '2026-12-02'
const franjas = [
  { id: 'mates-1a', grupoAsignaturaId: 'mates-1a', horaInicio: '11:00:00', propia: true },
  { id: 'bio-2b', grupoAsignaturaId: 'bio-2b', horaInicio: '09:00:00', propia: true },
  { id: 'bio-2b-tarde', grupoAsignaturaId: 'bio-2b', horaInicio: '16:00:00', propia: true },
  { id: 'fisica-compartida', grupoAsignaturaId: 'fisica', horaInicio: '10:00:00', propia: false }
]
const sesion = (id: string, fecha: string, franjaId: string, extra: { estado?: string, notas?: string | null } = {}) =>
  ({ id, fecha, franjaId, estado: extra.estado ?? 'confirmada', notas: extra.notas ?? null })

describe('resumenHoy', () => {
  it('lista las clases de hoy por orden de hora', () => {
    const sesiones = [
      sesion('m', hoy, 'mates-1a'),
      sesion('b', hoy, 'bio-2b'),
      sesion('otro-dia', '2026-12-03', 'bio-2b')
    ]

    const resumen = resumenHoy(sesiones, franjas, hoy)

    expect(resumen.fecha).toBe(hoy)
    expect(resumen.esHoy).toBe(true)
    expect(resumen.clases.map(c => c.sesionId)).toEqual(['b', 'm'])
  })

  it('trae la última nota escrita en una clase anterior de la misma asignatura-grupo', () => {
    const sesiones = [
      sesion('hoy', hoy, 'bio-2b'),
      sesion('lunes', '2026-11-30', 'bio-2b-tarde', { notas: '  No han entendido los hongos  ' }),
      sesion('semana-pasada', '2026-11-23', 'bio-2b', { notas: 'Nota vieja' }),
      sesion('ayer-sin-nota', '2026-12-01', 'bio-2b'),
      sesion('de-otro-grupo', '2026-12-01', 'mates-1a', { notas: 'De matemáticas' })
    ]

    const [clase] = resumenHoy(sesiones, franjas, hoy).clases

    expect(clase!.notaAnterior).toEqual({ fecha: '2026-11-30', notas: 'No han entendido los hongos' })
  })

  it('sin nota anterior, notaAnterior es null', () => {
    const [clase] = resumenHoy([sesion('hoy', hoy, 'mates-1a')], franjas, hoy).clases
    expect(clase!.notaAnterior).toBeNull()
  })

  it('si hoy no hay clase, enseña el próximo día con clase', () => {
    const sesiones = [
      sesion('pasada', '2026-11-30', 'bio-2b'),
      sesion('jueves', '2026-12-03', 'mates-1a'),
      sesion('viernes', '2026-12-04', 'bio-2b')
    ]

    const resumen = resumenHoy(sesiones, franjas, hoy)

    expect(resumen).toMatchObject({ fecha: '2026-12-03', esHoy: false })
    expect(resumen.clases.map(c => c.sesionId)).toEqual(['jueves'])
  })

  it('una clase saltada no cuenta como clase del día', () => {
    const sesiones = [
      sesion('saltada', hoy, 'bio-2b', { estado: 'cancelada' }),
      sesion('manana', '2026-12-03', 'bio-2b')
    ]

    expect(resumenHoy(sesiones, franjas, hoy)).toMatchObject({ fecha: '2026-12-03', esHoy: false })
  })

  it('las clases impartidas hoy siguen apareciendo', () => {
    const resumen = resumenHoy([sesion('dada', hoy, 'bio-2b', { estado: 'impartida' })], franjas, hoy)
    expect(resumen.clases).toHaveLength(1)
  })

  it('la nota de esta mañana sale en la clase de la tarde del mismo grupo', () => {
    const sesiones = [
      sesion('manana', hoy, 'bio-2b', { notas: 'No acabamos el ejercicio 4' }),
      sesion('tarde', hoy, 'bio-2b-tarde'),
      sesion('semana-pasada', '2026-11-25', 'bio-2b', { notas: 'Nota vieja' })
    ]

    const clases = resumenHoy(sesiones, franjas, hoy).clases

    expect(clases.find(c => c.sesionId === 'tarde')!.notaAnterior).toEqual({ fecha: hoy, notas: 'No acabamos el ejercicio 4' })
    expect(clases.find(c => c.sesionId === 'manana')!.notaAnterior).toEqual({ fecha: '2026-11-25', notas: 'Nota vieja' })
  })

  it('la nota de una clase saltada no cuenta como última nota', () => {
    const sesiones = [
      sesion('hoy', hoy, 'bio-2b'),
      sesion('saltada', '2026-11-30', 'bio-2b', { estado: 'cancelada', notas: 'Excursión' }),
      sesion('antes', '2026-11-23', 'bio-2b', { notas: 'Repasar hongos' })
    ]

    expect(resumenHoy(sesiones, franjas, hoy).clases[0]!.notaAnterior).toEqual({ fecha: '2026-11-23', notas: 'Repasar hongos' })
  })

  it('las notas de solo espacios no cuentan', () => {
    const sesiones = [sesion('hoy', hoy, 'bio-2b'), sesion('antes', '2026-11-30', 'bio-2b', { notas: '   ' })]
    expect(resumenHoy(sesiones, franjas, hoy).clases[0]!.notaAnterior).toBeNull()
  })

  it('las clases de otra persona no cuentan para elegir el día ni se listan', () => {
    const sesiones = [
      sesion('ajena', hoy, 'fisica-compartida'),
      sesion('mia', '2026-12-03', 'mates-1a')
    ]

    const resumen = resumenHoy(sesiones, franjas, hoy)

    expect(resumen).toMatchObject({ fecha: '2026-12-03', esHoy: false })
    expect(resumen.clases.map(c => c.sesionId)).toEqual(['mia'])
  })

  it('descarta las sesiones de franjas que no conoce', () => {
    expect(resumenHoy([sesion('rara', hoy, 'otra-franja')], franjas, hoy).fecha).toBeNull()
  })

  it('sin clases por delante, no hay fecha', () => {
    expect(resumenHoy([sesion('pasada', '2026-11-30', 'bio-2b')], franjas, hoy)).toEqual({ fecha: null, esHoy: false, clases: [] })
  })
})
