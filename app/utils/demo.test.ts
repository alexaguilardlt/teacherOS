import { describe, expect, it } from 'vitest'
import { construirCursoNuevo } from './cursoNuevo'
import { anioInicioCurso, datosDemo, domingoDePascua, fechasDelCurso, festivosDelCurso, sesionesDemo } from './demo'

function ids() {
  let n = 0
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
}

function demo(hoy: string) {
  const curso = construirCursoNuevo(datosDemo(hoy), ids())
  return { curso, ...sesionesDemo(curso, hoy) }
}

describe('fechas de la demo', () => {
  it('el Domingo de Pascua es el de cada año', () => {
    expect(domingoDePascua(2027)).toBe('2027-03-28')
    expect(domingoDePascua(2028)).toBe('2028-04-16')
    expect(domingoDePascua(2030)).toBe('2030-04-21')
  })

  it('el curso es el que está en marcha, o el siguiente en julio y agosto', () => {
    expect(anioInicioCurso('2026-12-02')).toBe(2026)
    expect(anioInicioCurso('2027-03-15')).toBe(2026)
    expect(anioInicioCurso('2027-07-01')).toBe(2027)
  })

  it('el curso empieza en día lectivo', () => {
    expect(fechasDelCurso(2026)).toEqual({ inicio: '2026-09-08', fin: '2027-06-22' })
    // 8 de septiembre de 2029 es sábado.
    expect(fechasDelCurso(2029).inicio).toBe('2029-09-10')
  })

  it('Semana Santa va del viernes antes de Ramos al Lunes de Pascua', () => {
    expect(festivosDelCurso(2026).find(f => f.nombre === 'Semana Santa')).toMatchObject({ fechaInicio: '2027-03-19', fechaFin: '2027-03-29' })
  })
})

describe('sesionesDemo', () => {
  const hoy = '2026-12-02'

  it('el temario cabe entero en el curso, en todos los cursos', () => {
    for (const dia of ['2026-12-02', '2027-09-15', '2028-11-20', '2030-02-10']) {
      expect(demo(dia).subtemasNoAsignados).toEqual([])
    }
  })

  it('lo anterior a hoy está impartido y lo demás, propuesto', () => {
    const sesiones = demo(hoy).recolocaciones.flatMap(r => r.sesiones_nuevas).filter(s => s.estado !== 'cancelada')
    expect(sesiones.filter(s => s.fecha < hoy).every(s => s.estado === 'impartida')).toBe(true)
    expect(sesiones.filter(s => s.fecha >= hoy).every(s => s.estado === 'propuesta')).toBe(true)
  })

  it('en 1º ESO A hay una clase saltada hace menos de dos semanas, sin contenido y sin clase ese día', () => {
    const { curso, recolocaciones } = demo(hoy)
    const canceladas = recolocaciones.flatMap(r => r.sesiones_nuevas).filter(s => s.estado === 'cancelada')

    expect(canceladas).toHaveLength(1)
    const [saltada] = canceladas
    expect(saltada!.subtemas).toEqual([])
    expect(saltada!.notas).toContain('Excursión')
    expect(saltada!.fecha >= '2026-11-18' && saltada!.fecha < hoy).toBe(true)

    const grupo1A = curso.grupos.find(g => g.nombre === '1º ESO A')!
    const ga = curso.grupo_asignaturas.find(g => g.grupo_id === grupo1A.id)!
    const franjaIds = new Set(curso.franjas.filter(f => f.grupo_asignatura_id === ga.id).map(f => f.id))
    expect(franjaIds.has(saltada!.franja_horaria_id)).toBe(true)
    const mismaClase = recolocaciones.flatMap(r => r.sesiones_nuevas)
      .filter(s => s.franja_horaria_id === saltada!.franja_horaria_id && s.fecha === saltada!.fecha)
    expect(mismaClase).toHaveLength(1)
  })

  it('pone notas en clases ya dadas y una para la próxima clase de 1º ESO A', () => {
    const sesiones = demo(hoy).recolocaciones.flatMap(r => r.sesiones_nuevas)
    const conNota = sesiones.filter(s => s.notas && s.estado !== 'cancelada')

    expect(conNota.filter(s => s.fecha < hoy).length).toBeGreaterThanOrEqual(5)
    expect(conNota.filter(s => s.fecha >= hoy).map(s => s.notas)).toEqual(['Llevar las lupas y las muestras para la práctica.'])
    expect(sesiones.find(s => s.notas?.includes('hongos'))).toBeUndefined()
  })

  it('a principio de curso no hay clases dadas, ni saltadas, ni notas pasadas', () => {
    const sesiones = demo('2027-08-20').recolocaciones.flatMap(r => r.sesiones_nuevas)
    expect(sesiones.every(s => s.estado === 'propuesta')).toBe(true)
    expect(sesiones.filter(s => s.notas)).toHaveLength(1)
  })

  it('aprovecha la mayor parte del curso', () => {
    const { recolocaciones } = demo(hoy)
    for (const r of recolocaciones) {
      const ultima = r.sesiones_nuevas.map(s => s.fecha).sort().at(-1)!
      expect(ultima >= '2027-05-15').toBe(true)
    }
  })
})
