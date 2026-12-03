/**
 * ¿El error es porque aún no se ejecutó supabase/academia-ampliada.sql en Supabase
 * (tabla, columna o función que todavía no existe)? Así la web sigue funcionando mientras tanto.
 */
export function faltaMigracion(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return ['42P01', '42703', '42883', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code ?? '')
    || /does not exist|could not find|schema cache/i.test(error.message ?? '');
}

export const AVISO_MIGRACION = 'Falta ejecutar el archivo supabase/academia-ampliada.sql en Supabase (SQL Editor → pegar → Run). Hasta entonces esta sección no puede guardar datos.';

/** Mensaje claro para un error de la base de datos. */
export const errorBd = (error: { code?: string; message?: string }) => (faltaMigracion(error) ? AVISO_MIGRACION : `No se pudo guardar: ${error.message ?? 'error desconocido'}`);

/** «a1b2…» con formato de identificador (para no consultar la base con textos raros). */
export const esId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
