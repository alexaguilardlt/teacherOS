// Supabase (PostgREST) devuelve como mucho 1000 filas por consulta y corta
// el resto sin dar ningún error. Para listas que pueden pasar de ahí (las
// sesiones de un curso de una profesora con muchas horas), se piden por
// páginas hasta que una llega incompleta. La consulta tiene que ir
// ordenada de forma estable, o las páginas se solaparían.

// Tiene que ser igual o menor que el "Max rows" de la API de Supabase
// (1000 por defecto): si Supabase devolviese menos filas que esto, la
// primera página parecería la última y se volvería a cortar la lista.
export const TAMANO_PAGINA = 1000

type Pagina<T> = { data: T[] | null, error: unknown }

export async function leerTodasLasPaginas<T>(
  leerPagina: (desde: number, hasta: number) => PromiseLike<Pagina<T>>,
  tamano = TAMANO_PAGINA
): Promise<Pagina<T>> {
  const filas: T[] = []
  for (let desde = 0; ; desde += tamano) {
    const { data, error } = await leerPagina(desde, desde + tamano - 1)
    // Si falla una página, no se devuelve una lista a medias que parezca completa.
    if (error) return { data: null, error }
    filas.push(...(data ?? []))
    if ((data?.length ?? 0) < tamano) return { data: filas, error: null }
  }
}
