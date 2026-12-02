import { tokenTest } from './cleanup'

// Lecturas y escrituras directas contra la API de Supabase (sin pasar por
// la UI) para preparar o comprobar datos concretos de un test, con la
// cuenta de pruebas (se aplican sus políticas de RLS).
async function api(ruta: string, init: RequestInit = {}) {
  const { url, apikey, token } = await tokenTest()
  const res = await fetch(`${url}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey, 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }
  })
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${ruta}: ${res.status} ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}

// La primera sesión con clase de un grupo entre dos fechas (incluidas).
export async function primeraSesionDelGrupo(nombreGrupo: string, desde: string, hasta: string) {
  const filtro = new URLSearchParams({
    'select': 'id,fecha,franjas_horarias!inner(grupo_asignaturas!inner(grupos!inner(nombre)))',
    'franjas_horarias.grupo_asignaturas.grupos.nombre': `eq.${nombreGrupo}`,
    'estado': 'neq.cancelada',
    'order': 'fecha.asc',
    'limit': '1'
  })
  filtro.append('fecha', `gte.${desde}`)
  filtro.append('fecha', `lte.${hasta}`)
  const filas = await api(`sesiones?${filtro}`) as { id: string, fecha: string }[]
  return filas[0]
}

export async function anotarSesion(sesionId: string, notas: string) {
  await api(`sesiones?id=eq.${sesionId}`, { method: 'PATCH', body: JSON.stringify({ notas }) })
}

// Nombre, tipo y duración de los puntos del temario de una asignatura, en orden.
export async function subtemasDeAsignatura(nombreAsignatura: string) {
  const filtro = new URLSearchParams({
    'select': 'nombre,tipo,duracion_sesiones,asignaturas!inner(nombre)',
    'asignaturas.nombre': `eq.${nombreAsignatura}`,
    'order': 'orden.asc'
  })
  const filas = await api(`subtemas?${filtro}`) as { nombre: string, tipo: string, duracion_sesiones: number }[]
  return filas.map(f => [f.nombre, f.tipo, Number(f.duracion_sesiones)])
}

export async function sesionesConNota(notas: string) {
  return await api(`sesiones?select=id,fecha&notas=eq.${encodeURIComponent(notas)}`) as { id: string, fecha: string }[]
}
