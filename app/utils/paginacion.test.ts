import { describe, expect, it } from 'vitest'
import { leerTodasLasPaginas } from './paginacion'

// Simula una tabla que, como Supabase, solo devuelve el rango pedido.
function tabla(total: number) {
  const filas = Array.from({ length: total }, (_, i) => i)
  const rangos: [number, number][] = []
  const leerPagina = async (desde: number, hasta: number) => {
    rangos.push([desde, hasta])
    return { data: filas.slice(desde, hasta + 1), error: null }
  }
  return { filas, rangos, leerPagina }
}

describe('leerTodasLasPaginas', () => {
  it('lee todas las filas aunque pasen del tamaño de una página', async () => {
    const { filas, rangos, leerPagina } = tabla(2500)
    const { data, error } = await leerTodasLasPaginas(leerPagina)
    expect(error).toBeNull()
    expect(data).toEqual(filas)
    expect(rangos).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('con menos de una página hace una sola consulta', async () => {
    const { rangos, leerPagina } = tabla(10)
    const { data } = await leerTodasLasPaginas(leerPagina)
    expect(data).toHaveLength(10)
    expect(rangos).toHaveLength(1)
  })

  it('si la última página llega justa, pide una más y para al recibirla vacía', async () => {
    const { rangos, leerPagina } = tabla(4)
    const { data } = await leerTodasLasPaginas(leerPagina, 2)
    expect(data).toEqual([0, 1, 2, 3])
    expect(rangos).toEqual([[0, 1], [2, 3], [4, 5]])
  })

  it('sin filas devuelve una lista vacía', async () => {
    const { data, error } = await leerTodasLasPaginas(tabla(0).leerPagina)
    expect(data).toEqual([])
    expect(error).toBeNull()
  })

  it('si falla una página no devuelve una lista a medias', async () => {
    let llamadas = 0
    const { data, error } = await leerTodasLasPaginas(async () => {
      llamadas++
      if (llamadas === 2) return { data: null, error: new Error('caída') }
      return { data: [1, 2], error: null }
    }, 2)
    expect(data).toBeNull()
    expect(error).toBeInstanceOf(Error)
  })
})
