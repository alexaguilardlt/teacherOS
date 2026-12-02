import type { ElementoTemarioWizard, TemaWizard, TipoElementoSuelto } from '../stores/cursoWizard.types'

// Importar el temario de una asignatura desde una hoja de cálculo: una fila
// por punto del temario, con las columnas Tema, Punto del tema, Sesiones y
// Tipo (opcional). Las filas seguidas con el mismo tema forman ese tema; una
// fila sin punto es el tema entero. Los repasos, exámenes, etc. son
// elementos sueltos, fuera de los temas.
//
// Aquí solo se traduce la tabla (ya leída del .xlsx) a elementos del
// temario: no se guarda nada. Lo importado se añade al editor y la
// profesora lo revisa y guarda como siempre.

export type Celda = string | number | boolean | Date | null | undefined

export interface ErrorImportacion {
  // Número de fila tal y como se ve en la hoja de cálculo (la cabecera es la 1).
  fila: number
  mensaje: string
}

export interface ResultadoImportacion {
  elementos: ElementoTemarioWizard[]
  errores: ErrorImportacion[]
}

type Columna = 'tema' | 'punto' | 'sesiones' | 'tipo'

// Nombres de cabecera que se reconocen (sin tildes ni mayúsculas), de más
// a menos preferido: con "Bloque" y "Unidad didáctica", el tema es la unidad.
// "Duración" a secas no vale: suele ir en minutos o semanas.
const CABECERAS: Record<Columna, string[]> = {
  tema: ['tema', 'unidad didactica', 'unidad', 'bloque'],
  punto: ['punto del tema', 'punto', 'subtema', 'apartado', 'contenido', 'contenidos'],
  sesiones: ['sesiones', 'n sesiones', 'no sesiones', 'num sesiones', 'numero de sesiones', 'duracion sesiones', 'duracion en sesiones', 'clases', 'n clases'],
  tipo: ['tipo']
}

// Más que esto para un solo punto casi seguro que no son sesiones (minutos,
// horas...). Además la base de datos no admite 100 o más.
export const MAX_SESIONES_POR_PUNTO = 30

const TIPOS: Record<string, 'contenido' | TipoElementoSuelto> = {
  'contenido': 'contenido',
  'tema': 'contenido',
  'repaso': 'repaso',
  'examen': 'examen',
  'prueba': 'examen',
  'control': 'examen',
  'exposicion oral': 'exposicion_oral',
  'exposicion': 'exposicion_oral',
  'otro': 'otro'
}

export const ETIQUETA_TIPO_SUELTO: Record<TipoElementoSuelto, string> = {
  repaso: 'Repaso',
  examen: 'Examen',
  exposicion_oral: 'Exposición oral',
  otro: 'Otro'
}

function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[º°ª.:#()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function texto(celda: Celda) {
  if (celda === null || celda === undefined || celda instanceof Date) return ''
  return String(celda).trim()
}

// Sesiones en bloques de media sesión: acepta 1, "1,5", "2 sesiones",
// "1 sesión"... Cualquier otra unidad ("50 min", "2 semanas") es un error.
function leerSesiones(celda: Celda): number | null {
  let valor: number
  if (typeof celda === 'number') {
    valor = celda
  } else {
    const coincidencia = normalizar(texto(celda).replace(',', '.')).match(/^(\d+(?: \d+)?)(?: ?sesion(?:es)?)?$/)
    // normalizar() cambia el punto decimal por un espacio.
    valor = coincidencia ? Number(coincidencia[1]!.replace(' ', '.')) : Number.NaN
  }
  if (!Number.isFinite(valor) || valor <= 0 || !Number.isInteger(valor * 2)) return null
  return valor
}

function buscarColumnas(cabecera: Celda[]): Partial<Record<Columna, number>> {
  const nombres = cabecera.map(celda => normalizar(texto(celda)))
  const columnas: Partial<Record<Columna, number>> = {}
  for (const columna of Object.keys(CABECERAS) as Columna[]) {
    for (const sinonimo of CABECERAS[columna]) {
      const indice = nombres.findIndex((nombre, i) => nombre === sinonimo && !Object.values(columnas).includes(i))
      if (indice !== -1) {
        columnas[columna] = indice
        break
      }
    }
  }
  return columnas
}

export function importarTemario(
  filas: Celda[][],
  nuevoId: () => string = () => crypto.randomUUID()
): ResultadoImportacion {
  const primeraConTexto = filas.findIndex(fila => fila.some(c => texto(c)))
  if (primeraConTexto === -1) {
    return { elementos: [], errores: [{ fila: 1, mensaje: 'La hoja está vacía.' }] }
  }

  // La cabecera es la primera fila con las columnas que hacen falta: encima
  // puede haber un título o filas vacías.
  const valida = (c: Partial<Record<Columna, number>>) => c.tema !== undefined && c.sesiones !== undefined
  const indiceCabecera = filas.findIndex(fila => valida(buscarColumnas(fila)))
  if (indiceCabecera === -1) {
    const columnas = buscarColumnas(filas[primeraConTexto]!)
    const faltan = [
      columnas.tema === undefined ? '"Tema"' : null,
      columnas.sesiones === undefined ? '"Sesiones"' : null
    ].filter(Boolean)
    return {
      elementos: [],
      errores: [{
        fila: primeraConTexto + 1,
        mensaje: `No encuentro la columna ${faltan.join(' ni la columna ')} en la cabecera. Usa la plantilla o pon esos títulos en la primera fila.`
      }]
    }
  }
  const columnas = buscarColumnas(filas[indiceCabecera]!)

  const elementos: ElementoTemarioWizard[] = []
  const errores: ErrorImportacion[] = []
  let temaActual: TemaWizard | null = null
  // Puntos del tema actual que salen de una fila sin punto (el tema entero).
  let puntosSinNombre = new Set<string>()

  const cerrarTema = () => {
    // Un tema con una sola fila y sin punto es el tema entero, repartido en
    // sus sesiones. Si mezcla filas con y sin punto, las de sin punto se
    // quedan como puntos con el nombre del tema, en su sitio.
    const unico = temaActual?.subtemas[0]
    if (temaActual && temaActual.subtemas.length === 1 && puntosSinNombre.has(unico!.clienteId)) {
      temaActual.duracionSesiones = unico!.duracionSesiones
      temaActual.subtemas = []
    }
    temaActual = null
    puntosSinNombre = new Set()
  }

  filas.slice(indiceCabecera + 1).forEach((fila, i) => {
    const numeroFila = indiceCabecera + 2 + i
    const celda = (columna: Columna) => columnas[columna] === undefined ? undefined : fila[columnas[columna]!]
    const tema = texto(celda('tema'))
    const punto = texto(celda('punto'))
    const tipoTexto = texto(celda('tipo'))
    if (!tema && !punto && !texto(celda('sesiones')) && !tipoTexto) return

    const tipo = tipoTexto ? TIPOS[normalizar(tipoTexto)] : 'contenido'
    if (!tipo) {
      errores.push({ fila: numeroFila, mensaje: `Tipo "${tipoTexto}" desconocido: usa contenido, repaso, examen, exposición oral u otro.` })
      return
    }
    const fecha = (['tema', 'punto', 'sesiones', 'tipo'] as Columna[]).find(c => celda(c) instanceof Date)
    if (fecha) {
      errores.push({
        fila: numeroFila,
        mensaje: `Excel ha convertido la celda de ${fecha === 'punto' ? 'punto del tema' : fecha} en una fecha: ponle formato de texto y vuelve a escribirla.`
      })
      return
    }
    const sesiones = leerSesiones(celda('sesiones'))
    if (sesiones !== null && sesiones > MAX_SESIONES_POR_PUNTO) {
      errores.push({
        fila: numeroFila,
        mensaje: `${String(sesiones).replace('.', ',')} sesiones para un solo punto son demasiadas (máximo ${MAX_SESIONES_POR_PUNTO}): ¿son minutos u horas? Pon el número de sesiones.`
      })
      return
    }
    if (sesiones === null) {
      const valor = texto(celda('sesiones'))
      errores.push({
        fila: numeroFila,
        mensaje: valor
          ? `"${valor}" no es un número de sesiones válido (en bloques de media sesión: 0,5, 1, 1,5...).`
          : 'Falta el número de sesiones.'
      })
      return
    }

    if (tipo !== 'contenido') {
      cerrarTema()
      elementos.push({
        clienteId: nuevoId(),
        clase: 'suelto',
        tipo,
        nombre: punto || tema || ETIQUETA_TIPO_SUELTO[tipo],
        duracionSesiones: sesiones
      })
      return
    }

    // Sin tema (celdas combinadas o tema escrito solo en su primera fila):
    // sigue el tema de la fila de arriba.
    if (!tema && !punto) {
      errores.push({ fila: numeroFila, mensaje: 'Falta el tema y el punto del tema.' })
      return
    }
    if (!tema && !temaActual) {
      errores.push({ fila: numeroFila, mensaje: `Falta el tema de "${punto}".` })
      return
    }

    if (tema && (!temaActual || temaActual.nombre !== tema)) {
      cerrarTema()
      temaActual = { clienteId: nuevoId(), clase: 'tema', nombre: tema, subtemas: [], duracionSesiones: 1 }
      elementos.push(temaActual)
    }
    const subtema = { clienteId: nuevoId(), nombre: punto || tema, duracionSesiones: sesiones }
    temaActual!.subtemas.push(subtema)
    if (!punto) puntosSinNombre.add(subtema.clienteId)
  })
  cerrarTema()

  if (!elementos.length && !errores.length) {
    errores.push({ fila: indiceCabecera + 1, mensaje: 'No hay ninguna fila con temario debajo de la cabecera.' })
  }

  return { elementos, errores }
}

// Para el resumen antes de añadir: cuántos temas, puntos y sesiones.
export function resumenImportacion(elementos: ElementoTemarioWizard[]) {
  let temas = 0
  let puntos = 0
  let sueltos = 0
  let sesiones = 0
  for (const elemento of elementos) {
    if (elemento.clase === 'tema') {
      temas++
      puntos += elemento.subtemas.length
      sesiones += elemento.subtemas.length
        ? elemento.subtemas.reduce((suma, s) => suma + s.duracionSesiones, 0)
        : elemento.duracionSesiones
    } else {
      sueltos++
      sesiones += elemento.duracionSesiones
    }
  }
  return { temas, puntos, sueltos, sesiones }
}
