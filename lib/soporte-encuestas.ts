import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CATEGORIAS_TICKET, MAX_MEJORAR, type CategoriaTicket, type EncuestaSoporte } from './soporte';

/**
 * Respuestas de la encuesta de atención. Cada una es un archivo privado «{consulta}.json» en un bucket propio
 * de Supabase Storage que se crea solo la primera vez (no hace falta ejecutar SQL). No se usa la tabla «ajustes»
 * porque esa la puede leer cualquiera. Solo se accede desde el servidor.
 */
const BUCKET = 'encuestas-soporte';

let bucketListo = false;
async function asegurarBucket(admin: SupabaseClient) {
  if (bucketListo) return;
  const { data } = await admin.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await admin.storage.createBucket(BUCKET, { public: false, allowedMimeTypes: ['application/json'] });
    if (error && !/exist/i.test(error.message)) throw error;
  }
  bucketListo = true;
}

function leida(v: unknown): EncuestaSoporte | null {
  const e = v as Partial<EncuestaSoporte> | null;
  const calificacion = Math.round(Number(e?.calificacion));
  if (!(calificacion >= 1 && calificacion <= 5)) return null;
  return { calificacion, mejorar: String(e?.mejorar ?? '').slice(0, MAX_MEJORAR), respondida_en: String(e?.respondida_en ?? '') };
}

/** Guarda la respuesta de una consulta (si ya había una, la reemplaza). */
export async function guardarEncuesta(admin: SupabaseClient, ticketId: string, e: EncuestaSoporte) {
  await asegurarBucket(admin);
  const { error } = await admin.storage.from(BUCKET).upload(`${ticketId}.json`, JSON.stringify(e), { contentType: 'application/json', cacheControl: '0', upsert: true });
  if (error) throw error;
}

/** La respuesta de una consulta, o null si el alumno aún no ha contestado. */
export async function encuestaDeTicket(admin: SupabaseClient, ticketId: string): Promise<EncuestaSoporte | null> {
  const { data, error } = await admin.storage.from(BUCKET).download(`${ticketId}.json`);
  if (error || !data) return null;
  try { return leida(JSON.parse(await data.text())); } catch { return null; }
}

export interface EncuestaConTicket extends EncuestaSoporte { ticket_id: string; numero: number; asunto: string; tema: string; nombre: string }

/** Las respuestas más recientes (o solo las de los últimos días), con los datos de su consulta. Lanza un error si no se pueden leer. */
export async function encuestasRecientes(admin: SupabaseClient, { dias, limite = 200 }: { dias?: number; limite?: number } = {}): Promise<EncuestaConTicket[]> {
  await asegurarBucket(admin);
  const { data, error } = await admin.storage.from(BUCKET).list('', { limit: limite, sortBy: { column: 'updated_at', order: 'desc' } });
  if (error) throw error;
  const desde = dias ? Date.now() - dias * 86400000 : 0;
  const ids = (data ?? []).filter(o => o.name.endsWith('.json') && new Date(o.updated_at ?? 0).getTime() >= desde).map(o => o.name.slice(0, -5));
  if (!ids.length) return [];
  const [respuestas, { data: tickets, error: e2 }] = await Promise.all([
    Promise.all(ids.map(id => encuestaDeTicket(admin, id))),
    admin.from('tickets').select('id, numero, asunto, categoria, nombre').in('id', ids),
  ]);
  if (e2) throw e2;
  const porId = new Map((tickets ?? []).map(t => [t.id as string, t]));
  return ids.flatMap((id, i) => {
    const r = respuestas[i], t = porId.get(id);
    // Si el alumno eliminó su cuenta, su consulta ya no existe y su respuesta no se muestra.
    return r && t ? [{ ...r, ticket_id: id, numero: Number(t.numero), asunto: t.asunto as string, tema: CATEGORIAS_TICKET[t.categoria as CategoriaTicket] ?? '', nombre: (t.nombre as string) ?? '' }] : [];
  });
}
