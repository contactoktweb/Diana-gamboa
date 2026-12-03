import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';

export interface Adjunto { ruta: string; nombre: string; tipo: string; tamano: number }
export interface ResenaPublica { id: string; nombre: string; calificacion: number; texto: string; creado_en: string; clase: string; adjuntos: { n: number; nombre: string; imagen: boolean }[] }

export const TIPOS_ADJUNTO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const MAX_ADJUNTOS = 3;
export const MAX_MB_ADJUNTO = 5;

/** «MARÍA DEL ROSARIO NIEVES» → «María N.» (en público no se muestra el nombre completo). */
export function nombrePublico(nombre: string) {
  const partes = nombre.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  const cap = (p: string) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  if (!partes.length) return 'Alumno de la academia';
  return partes.length > 1 ? `${cap(partes[0])} ${partes[partes.length - 1].charAt(0).toUpperCase()}.` : cap(partes[0]);
}

/** Reseñas aprobadas (de un evento, de un taller o de toda la academia). Si la tabla aún no existe, ninguna. */
export async function resenasAprobadas({ eventoId, tallerId, limite = 30 }: { eventoId?: string; tallerId?: string; limite?: number } = {}): Promise<ResenaPublica[]> {
  const admin = supabaseAdmin();
  if (!admin) return [];
  let q = admin.from('resenas').select('id, nombre, calificacion, texto, adjuntos, creado_en, evento_id, taller_id').eq('estado', 'aprobada');
  if (eventoId) q = q.eq('evento_id', eventoId);
  if (tallerId) q = q.eq('taller_id', tallerId);
  const { data, error } = await q.order('creado_en', { ascending: false }).limit(limite);
  if (error || !data?.length) return [];
  const eventos = [...new Set(data.map(r => r.evento_id).filter(Boolean))] as string[];
  const talleres = [...new Set(data.map(r => r.taller_id).filter(Boolean))] as string[];
  const [{ data: ev }, { data: ta }] = await Promise.all([
    eventos.length ? admin.from('eventos_privados').select('*').in('id', eventos) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    talleres.length ? admin.from('talleres').select('id, titulo').in('id', talleres) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  // De una clase privada no se publica el tema (solo «Clase privada 1 a 1»).
  const titulos = new Map<string, string>([
    ...(ev ?? []).map(e => [e.id as string, e.privada ? 'Clase privada 1 a 1' : (e.titulo as string)] as [string, string]),
    ...(ta ?? []).map(t => [t.id as string, `Taller: ${t.titulo as string}`] as [string, string]),
  ]);
  return data.map(r => ({
    id: r.id as string, nombre: nombrePublico((r.nombre as string) || ''), calificacion: Number(r.calificacion), texto: (r.texto as string) || '',
    creado_en: r.creado_en as string, clase: titulos.get((r.evento_id ?? r.taller_id) as string) ?? '',
    adjuntos: ((r.adjuntos as Adjunto[]) ?? []).map((a, n) => ({ n, nombre: a.nombre, imagen: a.tipo.startsWith('image/') })),
  }));
}

/** Promedio de estrellas y cantidad. */
export function promedio(resenas: { calificacion: number }[]) {
  if (!resenas.length) return { valor: 0, total: 0 };
  return { valor: Math.round((resenas.reduce((s, r) => s + r.calificacion, 0) / resenas.length) * 10) / 10, total: resenas.length };
}
