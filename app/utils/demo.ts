// Curso de demostración para enseñar TeacherOS: una profesora de Biología
// y Geología con tres grupos, horario de jornada reducida en septiembre y
// junio, los festivos del curso, el reparto generado con el algoritmo de la
// app y, hasta hoy, las clases dadas, una saltada y algunas notas.
//
// Todo es puro y depende solo de `hoy`: el curso es siempre el curso
// escolar en marcha (o el siguiente, en julio y agosto), así la demo nunca
// se queda vieja. Lo usa scripts/demo.ts, que lo guarda en la cuenta demo
// con las mismas funciones de Postgres que la app.

import type { AsignaturaWizard, DiaSemana, ElementoTemarioWizard, FestivoWizard, GrupoWizard, HorarioTipoWizard, TipoElementoSuelto } from '../stores/cursoWizard.types'
import type { DatosWizard, construirCursoNuevo } from './cursoNuevo'
import type { RecolocacionJson } from './recolocacion'
import { repartoInicial, type FranjaParaSlots } from './repartoAlgoritmo'

export const MARCA_DEMO = 'Demo'

function iso(fecha: Date) {
  return fecha.toISOString().slice(0, 10)
}

function sumarDias(fechaISO: string, dias: number) {
  const fecha = new Date(`${fechaISO}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + dias)
  return iso(fecha)
}

// Domingo de Pascua (algoritmo de Butcher/Meeus, calendario gregoriano).
export function domingoDePascua(anio: number) {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return iso(new Date(Date.UTC(anio, mes - 1, dia)))
}

// Año en que empieza el curso escolar de `hoy`: de septiembre a junio es el
// curso en marcha; en julio y agosto, el que viene.
export function anioInicioCurso(hoy: string) {
  const [anio, mes] = hoy.split('-').map(Number)
  return mes! >= 7 ? anio! : anio! - 1
}

// Del 8 de septiembre (o el lunes siguiente si cae en fin de semana) al 22
// de junio.
export function fechasDelCurso(anioInicio: number) {
  let inicio = `${anioInicio}-09-08`
  const dia = new Date(`${inicio}T00:00:00Z`).getUTCDay()
  if (dia === 6) inicio = sumarDias(inicio, 2)
  if (dia === 0) inicio = sumarDias(inicio, 1)
  return { inicio, fin: `${anioInicio + 1}-06-22` }
}

export function festivosDelCurso(anioInicio: number): FestivoWizard[] {
  const siguiente = anioInicio + 1
  const pascua = domingoDePascua(siguiente)
  return [
    { clienteId: 'f-pilar', nombre: 'Fiesta Nacional', fechaInicio: `${anioInicio}-10-12`, fechaFin: `${anioInicio}-10-12` },
    { clienteId: 'f-santos', nombre: 'Todos los Santos', fechaInicio: `${anioInicio}-11-01`, fechaFin: `${anioInicio}-11-01` },
    { clienteId: 'f-constitucion', nombre: 'Constitución', fechaInicio: `${anioInicio}-12-06`, fechaFin: `${anioInicio}-12-08` },
    { clienteId: 'f-navidad', nombre: 'Navidad', fechaInicio: `${anioInicio}-12-23`, fechaFin: `${siguiente}-01-07` },
    // Del viernes antes del Domingo de Ramos al Lunes de Pascua.
    { clienteId: 'f-semana-santa', nombre: 'Semana Santa', fechaInicio: sumarDias(pascua, -9), fechaFin: sumarDias(pascua, 1) },
    { clienteId: 'f-trabajo', nombre: 'Día del Trabajo', fechaInicio: `${siguiente}-05-01`, fechaFin: `${siguiente}-05-01` }
  ]
}

function horariosTipo(anioInicio: number, curso: { inicio: string, fin: string }): HorarioTipoWizard[] {
  const periodos = (prefijo: string, horas: [string, string][]) =>
    horas.map(([horaInicio, horaFin], i) => ({ clienteId: `${prefijo}${i + 1}`, horaInicio, horaFin }))
  return [
    {
      clienteId: 'ht-reducida',
      nombre: 'Jornada reducida',
      vigencias: [
        { clienteId: 'v-septiembre', fechaInicio: curso.inicio, fechaFin: `${anioInicio}-09-30` },
        { clienteId: 'v-junio', fechaInicio: `${anioInicio + 1}-06-01`, fechaFin: curso.fin }
      ],
      periodos: periodos('r', [['09:00', '09:45'], ['09:45', '10:30'], ['10:30', '11:15'], ['11:45', '12:30'], ['12:30', '13:15']])
    },
    {
      clienteId: 'ht-normal',
      nombre: 'Horario normal',
      vigencias: [{ clienteId: 'v-curso', fechaInicio: `${anioInicio}-10-01`, fechaFin: `${anioInicio + 1}-05-31` }],
      periodos: periodos('n', [['08:30', '09:25'], ['09:25', '10:20'], ['10:20', '11:15'], ['11:45', '12:40'], ['12:40', '13:35'], ['13:35', '14:30']])
    }
  ]
}

// Temario: [tema, [[punto, sesiones], ...]] o [tipo, nombre, sesiones].
type FilaTemario = [string, [string, number][]] | [TipoElementoSuelto, string, number]

function temario(prefijo: string, filas: FilaTemario[]): ElementoTemarioWizard[] {
  return filas.map((fila, i) => {
    if (Array.isArray(fila[1])) {
      const [nombre, puntos] = fila as [string, [string, number][]]
      return {
        clienteId: `${prefijo}-t${i}`,
        clase: 'tema',
        nombre,
        duracionSesiones: 1,
        subtemas: puntos.map(([nombrePunto, sesiones], j) => ({ clienteId: `${prefijo}-t${i}-${j}`, nombre: nombrePunto, duracionSesiones: sesiones }))
      }
    }
    const [tipo, nombre, sesiones] = fila as [TipoElementoSuelto, string, number]
    return { clienteId: `${prefijo}-s${i}`, clase: 'suelto', tipo, nombre, duracionSesiones: sesiones }
  })
}

const TEMARIO_1ESO: FilaTemario[] = [
  ['otro', 'Presentación y evaluación inicial', 2],
  ['1. El universo y el sistema solar', [['El universo y las galaxias', 2], ['El sistema solar', 3], ['La Tierra y la Luna: movimientos', 3]]],
  ['2. La geosfera: minerales y rocas', [['Las capas de la Tierra', 2], ['Los minerales', 3], ['Las rocas', 3], ['Usos de minerales y rocas', 2]]],
  ['repaso', 'Repaso de los temas 1 y 2', 1],
  ['examen', 'Examen de los temas 1 y 2', 1],
  ['3. La atmósfera', [['Composición y capas de la atmósfera', 2], ['El aire y la salud', 2], ['Contaminación y cambio climático', 3]]],
  ['4. La hidrosfera', [['El agua en la Tierra', 2], ['El ciclo del agua', 2], ['Aguas subterráneas y contaminación', 2], ['Uso responsable del agua', 2]]],
  ['examen', 'Examen de los temas 3 y 4', 1],
  ['5. Los seres vivos', [['Características de los seres vivos', 2], ['La célula', 3], ['Práctica: el microscopio', 2]]],
  ['6. Clasificación de los seres vivos', [['Los cinco reinos', 2], ['Moneras y protoctistas', 2], ['Los hongos', 3]]],
  ['repaso', 'Repaso de los temas 5 y 6', 1],
  ['examen', 'Examen de los temas 5 y 6', 1],
  ['7. Las plantas', [['Partes de la planta', 2], ['Nutrición y fotosíntesis', 3], ['Reproducción de las plantas', 3], ['Práctica: germinación de semillas', 2]]],
  ['8. Los animales invertebrados', [['Poríferos, cnidarios y gusanos', 2], ['Moluscos y equinodermos', 2], ['Artrópodos', 3]]],
  ['9. Los animales vertebrados', [['Peces y anfibios', 2], ['Reptiles y aves', 2], ['Mamíferos', 3], ['Claves dicotómicas', 2]]],
  ['examen', 'Examen de los temas 7, 8 y 9', 1],
  ['10. Los ecosistemas', [['Componentes del ecosistema', 2], ['Relaciones entre seres vivos', 3], ['Ecosistemas de España', 2]]],
  ['otro', 'Salida al entorno: estudio de un ecosistema', 2],
  ['exposicion_oral', 'Exposiciones: un ecosistema cercano', 4],
  ['repaso', 'Repaso final', 2],
  ['examen', 'Examen final', 1]
]

const TEMARIO_3ESO: FilaTemario[] = [
  ['otro', 'Presentación y evaluación inicial', 1],
  ['1. La organización del cuerpo humano', [['Niveles de organización', 2], ['Células, tejidos y órganos', 3]]],
  ['2. Alimentación y nutrición', [['Los nutrientes', 2], ['La dieta equilibrada', 3], ['El etiquetado de los alimentos', 2], ['Trastornos de la conducta alimentaria', 1]]],
  ['3. Aparatos digestivo y respiratorio', [['El aparato digestivo', 3], ['El aparato respiratorio', 3]]],
  ['examen', 'Examen de los temas 1, 2 y 3', 1],
  ['4. Aparatos circulatorio y excretor', [['La sangre y la circulación', 3], ['Enfermedades cardiovasculares', 2], ['El aparato excretor', 2]]],
  ['5. Sistema nervioso y endocrino', [['El sistema nervioso', 3], ['El sistema endocrino', 2], ['Drogas y salud', 2]]],
  ['6. Receptores y aparato locomotor', [['Los órganos de los sentidos', 2], ['Huesos y músculos', 3]]],
  ['examen', 'Examen de los temas 4, 5 y 6', 1],
  ['7. La reproducción', [['Los aparatos reproductores', 2], ['Fecundación, embarazo y parto', 2], ['Salud sexual', 2]]],
  ['8. Salud y enfermedad', [['Enfermedades infecciosas', 2], ['Sistema inmunitario y vacunas', 2], ['Hábitos saludables', 2]]],
  ['exposicion_oral', 'Exposiciones: campaña de hábitos saludables', 3],
  ['9. El relieve y los procesos geológicos externos', [['Meteorización y erosión', 2], ['Agentes geológicos externos', 3], ['El modelado del relieve', 2]]],
  ['examen', 'Examen de los temas 7, 8 y 9', 1],
  ['repaso', 'Repaso final', 2]
]

const ASIGNATURAS: AsignaturaWizard[] = [
  { clienteId: 'a-bio1', nombre: 'Biología y Geología 1º ESO', elementos: temario('bio1', TEMARIO_1ESO) },
  { clienteId: 'a-bio3', nombre: 'Biología y Geología 3º ESO', elementos: temario('bio3', TEMARIO_3ESO) }
]

// Franjas de cada grupo: [día, periodo] en el horario normal y en el reducido.
type Franjas = { normal: [DiaSemana, number][], reducida: [DiaSemana, number][] }

function grupo(clienteId: string, nombre: string, color: string, asignaturaClienteId: string, franjas: Franjas): GrupoWizard {
  return {
    clienteId,
    nombre,
    color,
    asignaturas: [{
      asignaturaClienteId,
      franjas: [
        ...franjas.normal.map(([dia, periodo]) => ({ clienteId: `${clienteId}-n-${dia}`, diaSemana: dia, periodoClienteId: `n${periodo}`, propia: true })),
        ...franjas.reducida.map(([dia, periodo]) => ({ clienteId: `${clienteId}-r-${dia}`, diaSemana: dia, periodoClienteId: `r${periodo}`, propia: true }))
      ]
    }]
  }
}

const GRUPOS: GrupoWizard[] = [
  grupo('g-1a', '1º ESO A', '#22c55e', 'a-bio1', {
    normal: [['lunes', 2], ['miercoles', 4], ['viernes', 1]],
    reducida: [['lunes', 2], ['miercoles', 3], ['viernes', 1]]
  }),
  grupo('g-1b', '1º ESO B', '#3b82f6', 'a-bio1', {
    normal: [['martes', 1], ['jueves', 3], ['viernes', 5]],
    reducida: [['martes', 1], ['jueves', 3], ['viernes', 4]]
  }),
  grupo('g-3a', '3º ESO A', '#a855f7', 'a-bio3', {
    normal: [['lunes', 5], ['jueves', 2]],
    reducida: [['lunes', 4], ['jueves', 2]]
  })
]

export function datosDemo(hoy: string): DatosWizard {
  const anioInicio = anioInicioCurso(hoy)
  const curso = fechasDelCurso(anioInicio)
  return {
    curso: {
      nombre: `Curso ${anioInicio}/${String(anioInicio + 1).slice(2)} · ${MARCA_DEMO}`,
      fechaInicio: curso.inicio,
      fechaFin: curso.fin
    },
    festivos: festivosDelCurso(anioInicio),
    horariosTipo: horariosTipo(anioInicio, curso),
    asignaturas: ASIGNATURAS,
    grupos: GRUPOS
  }
}

// Notas de clases ya dadas: se ponen en la última sesión de ese punto del
// temario en ese grupo, solo si ya ha pasado.
const NOTAS_PASADAS: { grupo: string, punto: string, nota: string }[] = [
  { grupo: '1º ESO A', punto: 'El universo y las galaxias', nota: 'Les ha encantado el vídeo de las galaxias: repetirlo el año que viene.' },
  { grupo: '1º ESO A', punto: 'Los minerales', nota: 'Faltaron muestras de cuarzo y pirita: pedirlas al laboratorio.' },
  { grupo: '1º ESO A', punto: 'Contaminación y cambio climático', nota: 'Debate muy participativo. Dejar más tiempo la próxima vez.' },
  { grupo: '1º ESO A', punto: 'La célula', nota: 'Les cuesta diferenciar la célula animal de la vegetal: repasar con el esquema.' },
  { grupo: '1º ESO A', punto: 'Los hongos', nota: 'El tema de los hongos no lo han entendido muy bien: retomarlo con imágenes.' },
  { grupo: '1º ESO B', punto: 'La Tierra y la Luna: movimientos', nota: 'No dio tiempo a la maqueta de las fases de la Luna: terminarla el próximo día.' },
  { grupo: '1º ESO B', punto: 'Las rocas', nota: 'Varios alumnos sin el cuaderno: recordarlo.' },
  { grupo: '1º ESO B', punto: 'El ciclo del agua', nota: 'Bien entendido. Se puede ir más rápido en el siguiente.' },
  { grupo: '3º ESO A', punto: 'Células, tejidos y órganos', nota: 'Práctica de microscopio pendiente: reservar el laboratorio.' },
  { grupo: '3º ESO A', punto: 'La dieta equilibrada', nota: 'Traerán su menú de una semana para analizarlo en clase.' },
  { grupo: '3º ESO A', punto: 'El aparato respiratorio', nota: 'Muy bien con la maqueta de los pulmones.' }
]

const NOTA_PROXIMA_CLASE = 'Llevar las lupas y las muestras para la práctica.'
const NOTA_CLASE_SALTADA = 'Excursión al Museo de Ciencias Naturales.'

type CursoNuevo = ReturnType<typeof construirCursoNuevo>

// Las sesiones de cada asignatura-grupo del curso demo, listas para
// aplicar_recolocacion:
// - el reparto, con el mismo algoritmo que "Generar reparto";
// - lo anterior a hoy, impartido;
// - en 1º ESO A, una clase saltada hace unas dos semanas (y el reparto se
//   corre, como en la app) y una nota para la próxima clase;
// - las notas de NOTAS_PASADAS que ya hayan pasado.
export function sesionesDemo(curso: CursoNuevo, hoy: string): { recolocaciones: RecolocacionJson[], subtemasNoAsignados: string[] } {
  const grupoPorId = new Map(curso.grupos.map(g => [g.id, g.nombre]))
  const periodoPorId = new Map(curso.periodos.map(p => [p.id, p]))
  const vigenciasPorHorario = new Map<string, { inicio: string, fin: string }[]>()
  for (const v of curso.vigencias) {
    const lista = vigenciasPorHorario.get(v.horario_tipo_id) ?? []
    lista.push({ inicio: v.fecha_inicio, fin: v.fecha_fin })
    vigenciasPorHorario.set(v.horario_tipo_id, lista)
  }
  const festivos = curso.festivos.map(f => ({ inicio: f.fecha_inicio, fin: f.fecha_fin }))

  const recolocaciones: RecolocacionJson[] = []
  const subtemasNoAsignados: string[] = []

  for (const ga of curso.grupo_asignaturas) {
    const nombreGrupo = grupoPorId.get(ga.grupo_id)!
    const franjas: FranjaParaSlots[] = curso.franjas
      .filter(f => f.grupo_asignatura_id === ga.id)
      .map((f) => {
        const periodo = periodoPorId.get(f.periodo_id)!
        return {
          franjaId: f.id,
          diaSemana: f.dia_semana as FranjaParaSlots['diaSemana'],
          horaInicio: `${periodo.hora_inicio}:00`,
          vigencias: vigenciasPorHorario.get(periodo.horario_tipo_id)
        }
      })
    const subtemas = curso.subtemas
      .filter(s => s.asignatura_id === ga.asignatura_id)
      .sort((a, b) => a.orden - b.orden)
    const parametros = {
      franjas,
      fechaInicio: curso.curso.fecha_inicio,
      fechaFin: curso.curso.fecha_fin,
      festivos,
      subtemas: subtemas.map(s => ({ id: s.id, duracionSesiones: s.duracion_sesiones }))
    }

    // La clase saltada: la primera de 1º ESO A desde hace dos semanas.
    const saltada = nombreGrupo === '1º ESO A'
      ? repartoInicial(parametros).slots.find(s => s.fecha >= sumarDias(hoy, -14) && s.fecha < hoy)
      : undefined
    const canceladas = new Set(saltada ? [`${saltada.franjaId}__${saltada.fecha}`] : [])
    const { sesiones, subtemasNoAsignadosIds } = repartoInicial({ ...parametros, canceladas })
    const nombrePorSubtemaId = new Map(subtemas.map(s => [s.id, s.nombre]))
    subtemasNoAsignados.push(...subtemasNoAsignadosIds.map(id => `${nombreGrupo}: ${nombrePorSubtemaId.get(id)}`))

    const notaPorIndice = new Map<number, string>()
    for (const { punto, nota } of NOTAS_PASADAS.filter(n => n.grupo === nombreGrupo)) {
      const indice = sesiones.findLastIndex(s => s.fecha < hoy && s.subtemas.some(st => nombrePorSubtemaId.get(st.subtemaId) === punto))
      const siguiente = sesiones[indice + 1]
      // Solo si ese punto ya se terminó de dar (no está a medias hoy).
      if (indice !== -1 && (!siguiente || siguiente.fecha < hoy || !siguiente.subtemas.some(st => nombrePorSubtemaId.get(st.subtemaId) === punto))) {
        notaPorIndice.set(indice, nota)
      }
    }
    if (nombreGrupo === '1º ESO A') {
      const proxima = sesiones.findIndex(s => s.fecha >= hoy)
      if (proxima !== -1) notaPorIndice.set(proxima, NOTA_PROXIMA_CLASE)
    }

    recolocaciones.push({
      sesiones_a_cancelar: [],
      sesiones_a_eliminar: [],
      sesiones_nuevas: [
        ...(saltada ? [{ franja_horaria_id: saltada.franjaId, fecha: saltada.fecha, estado: 'cancelada' as const, notas: NOTA_CLASE_SALTADA, subtemas: [] }] : []),
        ...sesiones.map((sesion, i) => ({
          franja_horaria_id: sesion.franjaId,
          fecha: sesion.fecha,
          estado: sesion.fecha < hoy ? 'impartida' as const : 'propuesta' as const,
          notas: notaPorIndice.get(i) ?? null,
          subtemas: sesion.subtemas.map(s => ({ subtema_id: s.subtemaId, fraccion: s.fraccion }))
        }))
      ]
    })
  }

  return { recolocaciones, subtemasNoAsignados }
}
