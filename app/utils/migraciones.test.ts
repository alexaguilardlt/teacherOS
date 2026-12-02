import { describe, expect, it } from 'vitest'

// Postgres no avisa al borrar una tabla que alguna función todavía usa: la
// función solo falla cuando se ejecuta. Así se rompió el registro (la 010
// borró reglas_dificultad y handle_new_user siguió insertando en ella).
// Este test recorre las migraciones en orden y comprueba que la última
// versión de cada función no nombra ninguna tabla que ya no existe.
// Solo vigila tablas: no columnas ni tipos borrados.

// Vite (y por tanto Vitest) carga los .sql como texto al leer el test.
const ficheros = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true
})

function leerMigraciones() {
  return Object.entries(ficheros)
    .map(([ruta, sql]) => ({ nombre: ruta.split('/').pop()!, sql: sql.toLowerCase() }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
}

function quitarComentarios(sql: string) {
  return sql.replace(/--.*$/gm, '')
}

type Evento = { pos: number, tipo: 'funcion' | 'drop_funcion' | 'drop' | 'create', nombres: string[] }

describe('migraciones', () => {
  it('ninguna función usa una tabla borrada', () => {
    const funciones = new Map<string, { cuerpo: string, migracion: string }>()
    const tablasBorradas = new Set<string>()

    for (const { nombre, sql: conComentarios } of leerMigraciones()) {
      const sql = quitarComentarios(conComentarios)

      // Lo que pasa en una migración se procesa en el orden del fichero.
      const eventos: Evento[] = [
        ...[...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?(\w+)\s*\(/g)]
          .map(m => ({ pos: m.index, tipo: 'funcion' as const, nombres: [m[1]!] })),
        ...[...sql.matchAll(/drop\s+function\s+(?:if\s+exists\s+)?(?:public\.)?(\w+)/g)]
          .map(m => ({ pos: m.index, tipo: 'drop_funcion' as const, nombres: [m[1]!] })),
        ...[...sql.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?([\w.,\s]+?)(?:\s+cascade|\s+restrict)?\s*;/g)]
          .map(m => ({
            pos: m.index,
            tipo: 'drop' as const,
            nombres: m[1]!.split(',').map(t => t.trim().replace(/^public\./, ''))
          })),
        ...[...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?(\w+)/g)]
          .map(m => ({ pos: m.index, tipo: 'create' as const, nombres: [m[1]!] }))
      ].sort((a, b) => a.pos - b.pos)

      // Lo que va dentro del cuerpo de una función no lo hace la migración.
      let finCuerpoActual = -1
      for (const evento of eventos) {
        if (evento.pos < finCuerpoActual) continue

        if (evento.tipo === 'drop') evento.nombres.forEach(t => tablasBorradas.add(t))
        else if (evento.tipo === 'create') tablasBorradas.delete(evento.nombres[0]!)
        else if (evento.tipo === 'drop_funcion') funciones.delete(evento.nombres[0]!)
        else {
          // El cuerpo va entre una etiqueta $...$ (normalmente $$) y su cierre.
          const resto = sql.slice(evento.pos)
          const apertura = resto.match(/\bas\s+(\$\w*\$)/)
          expect(apertura, `no se encuentra el cuerpo de ${evento.nombres[0]} en ${nombre}`).toBeTruthy()
          const etiqueta = apertura![1]!
          const inicio = evento.pos + apertura!.index! + apertura![0].length
          const fin = sql.indexOf(etiqueta, inicio)
          expect(fin, `el cuerpo de ${evento.nombres[0]} en ${nombre} no se cierra`).toBeGreaterThan(-1)
          funciones.set(evento.nombres[0]!, { cuerpo: sql.slice(inicio, fin), migracion: nombre })
          finCuerpoActual = fin
        }
      }
    }

    // Si el parseo dejase de encontrar cosas, el test pasaría sin comprobar nada.
    expect(funciones.has('handle_new_user')).toBe(true)
    expect(funciones.has('aplicar_recolocacion')).toBe(true)
    expect(tablasBorradas.has('reglas_dificultad')).toBe(true)

    const fallos: string[] = []
    for (const [funcion, { cuerpo, migracion }] of funciones) {
      for (const tabla of tablasBorradas) {
        if (new RegExp(`\\b${tabla}\\b`).test(cuerpo)) {
          fallos.push(`${funcion} (definida en ${migracion}) usa la tabla borrada ${tabla}`)
        }
      }
    }

    expect(fallos).toEqual([])
  })
})
