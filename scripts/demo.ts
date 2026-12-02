// pnpm demo: deja la cuenta de demostración con un curso completo y al día
// (ver app/utils/demo.ts). Borra todo lo que tenga esa cuenta y lo vuelve a
// crear desde cero, así que se puede lanzar cada vez que se estropee al
// enseñarla.
//
// Hace falta .env (SUPABASE_URL, SUPABASE_KEY) y .env.demo.local, sin
// versionar, con DEMO_EMAIL y DEMO_PASSWORD de una cuenta creada antes desde
// la app. Todo va con la sesión de esa cuenta (sin clave de servicio): las
// políticas de RLS impiden tocar datos de nadie más.
//
// Se lanza con el runner de Playwright solo porque ya entiende TypeScript y
// los imports de app/utils; no abre ningún navegador.
import { test } from '@playwright/test'
import { construirCursoNuevo } from '../app/utils/cursoNuevo'
import { datosDemo, MARCA_DEMO, sesionesDemo } from '../app/utils/demo'
import { fechaLocalISO } from '../app/utils/fechas'

const NOMBRES_ASIGNATURAS_DEMO = new Set(datosDemo(fechaLocalISO()).asignaturas.map(a => a.nombre))

async function entrar() {
  const url = process.env.SUPABASE_URL
  const apikey = process.env.SUPABASE_KEY
  const email = process.env.DEMO_EMAIL
  const password = process.env.DEMO_PASSWORD
  if (!url || !apikey) throw new Error('Faltan SUPABASE_URL / SUPABASE_KEY (se cargan desde .env).')
  if (!email || !password) throw new Error('Faltan DEMO_EMAIL / DEMO_PASSWORD: crea .env.demo.local con los datos de la cuenta demo.')
  // Barreras para no borrar nunca una cuenta de verdad por error.
  // La barrera de verdad es la de abajo (no se borra nada si la cuenta tiene
  // cursos o asignaturas que no son de la demo); esta solo evita apuntar a
  // una cuenta cualquiera por despiste.
  if (!email.toLowerCase().includes('demo')) throw new Error(`El email de la cuenta demo tiene que contener "demo" (es ${email}).`)
  if (email === process.env.E2E_TEST_EMAIL) throw new Error('La cuenta demo no puede ser la misma que la de los tests e2e.')

  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  })
  const datos = await res.json()
  if (!datos.access_token) throw new Error(`No se ha podido entrar con la cuenta demo: ${datos.msg ?? datos.error_description ?? res.status}`)

  return async function api(ruta: string, init: RequestInit = {}) {
    const respuesta = await fetch(`${url}/rest/v1/${ruta}`, {
      ...init,
      headers: { apikey, 'Authorization': `Bearer ${datos.access_token}`, 'Content-Type': 'application/json', ...init.headers }
    })
    if (!respuesta.ok) throw new Error(`${init.method ?? 'GET'} ${ruta}: ${respuesta.status} ${await respuesta.text()}`)
    const texto = await respuesta.text()
    return texto ? JSON.parse(texto) : null
  }
}

test('recrear la cuenta demo', async () => {
  test.setTimeout(120_000)
  const api = await entrar()
  const hoy = fechaLocalISO()

  // Solo se borra si todo lo que hay en la cuenta es de la demo.
  const cursos = await api('cursos?select=nombre') as { nombre: string }[]
  const asignaturas = await api('asignaturas?select=nombre') as { nombre: string }[]
  const ajenos = [
    ...cursos.filter(c => !c.nombre.includes(MARCA_DEMO)).map(c => `curso "${c.nombre}"`),
    ...asignaturas.filter(a => !NOMBRES_ASIGNATURAS_DEMO.has(a.nombre)).map(a => `asignatura "${a.nombre}"`)
  ]
  if (ajenos.length) {
    throw new Error(`La cuenta demo tiene datos que no son de la demo (${ajenos.join(', ')}). No se borra nada: revísalo a mano.`)
  }

  // Igual que el asistente de curso y "Generar reparto". Se calcula antes de
  // borrar: si algo no cuadra, la cuenta se queda como estaba.
  const curso = construirCursoNuevo(datosDemo(hoy))
  const { recolocaciones, subtemasNoAsignados } = sesionesDemo(curso, hoy)
  if (subtemasNoAsignados.length) throw new Error(`El temario de la demo no cabe: ${subtemasNoAsignados.join(', ')}`)

  // Borrar el curso borra en cascada grupos, horarios, festivos y sesiones;
  // la asignatura, su temario.
  await api('cursos?id=not.is.null', { method: 'DELETE' })
  await api('asignaturas?id=not.is.null', { method: 'DELETE' })

  let creadas: number
  try {
    await api('rpc/crear_curso', { method: 'POST', body: JSON.stringify({ p_datos: curso }) })
    creadas = await api('rpc/aplicar_recolocacion', { method: 'POST', body: JSON.stringify({ recolocaciones }) })
  } catch (e) {
    throw new Error(`La cuenta demo se ha quedado vacía o a medias: vuelve a lanzar pnpm demo. (${(e as Error).message})`, { cause: e })
  }

  const sesiones = recolocaciones.flatMap(r => r.sesiones_nuevas)
  console.log([
    `Cuenta demo lista: "${curso.curso.nombre}" (${curso.curso.fecha_inicio} → ${curso.curso.fecha_fin}).`,
    `${curso.grupos.length} grupos, ${curso.asignaturas.length} asignaturas, ${creadas} sesiones:`,
    `${sesiones.filter(s => s.estado === 'impartida').length} impartidas, ${sesiones.filter(s => s.estado === 'cancelada').length} saltada, ${sesiones.filter(s => s.notas).length} con nota.`
  ].join('\n'))
})
