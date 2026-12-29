/** Supabase entrega como máximo 1000 filas por consulta, sin avisar que faltan. */
const TAMANO = 1000;

/**
 * Lee todas las filas de una consulta, de 1000 en 1000.
 * La consulta debe llevar un orden fijo (que termine en un campo único): sin él, entre páginas se repiten o se pierden filas.
 */
export async function todasLasFilas<T, E = { message: string }>(
  consulta: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: E | null }>,
): Promise<{ data: T[]; error: E | null }> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += TAMANO) {
    const { data, error } = await consulta(desde, desde + TAMANO - 1);
    if (error) return { data: filas, error };
    const parte = (data ?? []) as T[];
    filas.push(...parte);
    if (parte.length < TAMANO) return { data: filas, error: null };
  }
}
