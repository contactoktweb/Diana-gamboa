import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { faltaMigracion } from '@/lib/bd';
import type { Evento } from './formato';

/** Columnas que se pueden mostrar fuera del portal (sin el acceso de los inscritos). */
const COLUMNAS = 'id, slug, titulo, subtitulo, detalles, resumen, contenido, aviso, fecha_tipo, fecha, fecha_fin, fecha_periodo, fecha_mes, fecha_anio, hora_inicio, horario, cupos, inscripcion_abierta, visible, etiqueta, en_lista, solo_lista_espera, lista_de';
export type EventoPublico = Omit<Evento, 'acceso' | 'precio_centavos' | 'recordatorios' | 'enlace_pago' | 'aviso_publico_en' | 'aviso_solo_novedades'>;

/** Eventos visibles para la página pública (cualquier visitante, sin sesión). Las clases privadas 1 a 1 nunca salen aquí. */
export async function eventosPublicos(slug?: string): Promise<EventoPublico[]> {
  const admin = supabaseAdmin();
  if (!admin) return [];
  const consulta = (sinPrivadas: boolean) => {
    let q = admin.from('eventos_privados').select(COLUMNAS).eq('visible', true);
    if (sinPrivadas) q = q.eq('privada', false);
    if (slug) q = q.eq('slug', slug);
    return q.order('creado_en', { ascending: false });
  };
  let { data, error } = await consulta(true);
  // Antes de ejecutar supabase/academia-ampliada.sql la columna «privada» no existe (y no hay clases privadas).
  if (error && faltaMigracion(error)) ({ data, error } = await consulta(false));
  return (data as EventoPublico[] | null) ?? [];
}

/** ¿Quedan cupos? Solo sí o no (nunca cuántos). */
export async function hayCupoPublico(e: EventoPublico) {
  const admin = supabaseAdmin();
  if (!admin || !e.inscripcion_abierta) return false;
  const [{ count: firmes }, { count: pagando }] = await Promise.all([
    admin.from('inscripciones').select('id', { count: 'exact', head: true }).eq('evento_id', e.id).in('estado', ['pagada', 'verificacion']),
    admin.from('inscripciones').select('id', { count: 'exact', head: true }).eq('evento_id', e.id).eq('estado', 'pendiente').gt('expira_en', new Date().toISOString()),
  ]);
  return (firmes ?? 0) + (pagando ?? 0) < e.cupos;
}

/** Última vez que la administración guardó cada evento, por id (para el sitemap). */
export async function eventosActualizados(): Promise<Map<string, string>> {
  try {
    const { data } = await supabaseAdmin()?.from('eventos_privados').select('id, actualizado_en').eq('visible', true) ?? { data: null };
    return new Map((data ?? []).map(e => [e.id as string, e.actualizado_en as string]));
  } catch {
    return new Map();
  }
}
