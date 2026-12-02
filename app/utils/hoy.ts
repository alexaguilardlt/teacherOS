// Vista "Hoy" del dashboard: qué clases le tocan hoy a la profesora (o, si
// hoy no tiene ninguna, el próximo día con clase), en orden de hora, y la
// última nota que se escribió en una clase anterior de cada
// asignatura-grupo, para saber por dónde se quedó.

export interface SesionParaHoy {
  id: string
  fecha: string
  estado: string
  notas: string | null
  franjaId: string
}

export interface FranjaParaHoy {
  id: string
  grupoAsignaturaId: string
  horaInicio: string
  // false si esa franja la imparte otra persona (asignatura compartida).
  propia: boolean
}

export interface ClaseDeHoy {
  sesionId: string
  horaInicio: string
  notaAnterior: { fecha: string, notas: string } | null
}

export interface ResumenHoy {
  // null si no queda ninguna clase propia en el curso.
  fecha: string | null
  esHoy: boolean
  clases: ClaseDeHoy[]
}

export function resumenHoy(sesiones: SesionParaHoy[], franjas: FranjaParaHoy[], hoy: string): ResumenHoy {
  const franjaPorId = new Map(franjas.map(f => [f.id, f]))
  // Solo las clases que se dan de verdad: ni las saltadas ni las de franjas
  // desconocidas (de otro curso).
  const dadas = sesiones.filter(s => s.estado !== 'cancelada' && franjaPorId.has(s.franjaId))
  // Para elegir el día y listar, solo las que da ella.
  const propias = dadas.filter(s => franjaPorId.get(s.franjaId)!.propia)

  const fecha = propias.some(s => s.fecha === hoy)
    ? hoy
    : propias.map(s => s.fecha).filter(f => f > hoy).sort()[0] ?? null
  if (!fecha) return { fecha: null, esHoy: false, clases: [] }

  const franjaDe = (s: SesionParaHoy) => franjaPorId.get(s.franjaId)!
  // Orden real de las clases: fecha y, dentro del día, hora.
  const momento = (s: SesionParaHoy) => `${s.fecha} ${franjaDe(s).horaInicio}`

  const clases = propias
    .filter(s => s.fecha === fecha)
    .map((sesion) => {
      // La última nota de una clase anterior (también de esta misma mañana)
      // de la misma asignatura-grupo, aunque la diese otra persona.
      const anterior = dadas
        .filter(s => s.id !== sesion.id
          && franjaDe(s).grupoAsignaturaId === franjaDe(sesion).grupoAsignaturaId
          && momento(s) < momento(sesion)
          && s.notas?.trim())
        .sort((a, b) => momento(b).localeCompare(momento(a)))[0]
      return {
        sesionId: sesion.id,
        horaInicio: franjaDe(sesion).horaInicio,
        notaAnterior: anterior ? { fecha: anterior.fecha, notas: anterior.notas!.trim() } : null
      }
    })
    .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio))

  return { fecha, esHoy: fecha === hoy, clases }
}
