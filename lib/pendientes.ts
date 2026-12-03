import 'server-only';
import { cache } from 'react';
import { supabaseAdmin } from '@/lib/supabase/admin';

export interface Pendientes { soporte: number; resenas: number; privadas: number }

/** Lo que espera a la administración: consultas sin responder, reseñas por revisar y solicitudes de clase privada. */
export const pendientesAdmin = cache(async (): Promise<Pendientes> => {
  const admin = supabaseAdmin();
  if (!admin) return { soporte: 0, resenas: 0, privadas: 0 };
  // Si las tablas aún no existen, cada conteo queda en 0.
  const [t, r, s] = await Promise.all([
    admin.from('tickets').select('id', { count: 'exact', head: true }).eq('estado', 'abierto'),
    admin.from('resenas').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
    admin.from('solicitudes_privadas').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
  ]);
  return { soporte: t.error ? 0 : t.count ?? 0, resenas: r.error ? 0 : r.count ?? 0, privadas: s.error ? 0 : s.count ?? 0 };
});
