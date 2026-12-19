import 'server-only';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { faltaMigracion } from '@/lib/bd';
import { tieneAccesoTotal } from '@/lib/acceso-total';

/**
 * Resumen de una clase ya dada (video y/o PDF publicados) al que el alumno tiene acceso.
 * «nuevo» = todavía no lo abrió, o se subió algo después de la última vez que lo vio.
 */
export interface ResumenAlumno {
  eventoId: string;
  slug: string;
  titulo: string;
  videos: number;
  /** Archivos para descargar (normalmente el PDF). */
  materiales: { id: string; titulo: string }[];
  nuevo: boolean;
}

/** Mientras no se ejecute supabase/resumenes-vistos.sql, lo visto se recuerda en este navegador. */
export const COOKIE_VISTOS = 'resumenes_vistos';

const leerCookie = async (): Promise<Record<string, string>> => {
  try {
    const v = (await cookies()).get(COOKIE_VISTOS)?.value;
    const o = v ? JSON.parse(v) : {};
    return o && typeof o === 'object' ? o : {};
  } catch { return {}; }
};

const fin = (e: { fecha: string | null; fecha_fin: string | null }) => (e.fecha_fin && e.fecha && e.fecha_fin > e.fecha ? e.fecha_fin : e.fecha);

/**
 * Los resúmenes de las clases ya dadas en las que el alumno tiene su cupo pagado (o acceso total),
 * del más reciente al más antiguo. Si algo falla, responde vacío y el portal sigue igual.
 */
export async function resumenesDelAlumno(usuarioId: string, correo: string, moderador = false): Promise<ResumenAlumno[]> {
  const admin = supabaseAdmin();
  if (!admin) return [];
  try {
    const base = () => admin.from('inscripciones').select('evento_id').eq('estado', 'pagada');
    const [{ data: porCuenta }, { data: porCorreo }] = await Promise.all([
      base().eq('usuario_id', usuarioId),
      correo ? base().eq('correo', correo.toLowerCase()) : Promise.resolve({ data: [] as { evento_id: string }[] }),
    ]);
    const ids = [...new Set([...(porCuenta ?? []), ...(porCorreo ?? [])].map(i => i.evento_id as string))];
    // Acceso total: todas las clases publicadas (menos las privadas 1 a 1), sin necesidad de cupo.
    // Acceso total y moderadores: todas las clases publicadas (menos las privadas 1 a 1).
    const total = moderador || tieneAccesoTotal(correo);
    if (!ids.length && !total) return [];

    const hoy = new Date().toISOString().slice(0, 10);
    const consulta = admin.from('eventos_privados').select('id, slug, titulo, fecha, fecha_fin, privada').eq('visible', true);
    const { data: ev } = total
      ? await consulta.or(ids.length ? `privada.is.false,privada.is.null,id.in.(${ids.join(',')})` : 'privada.is.false,privada.is.null')
      : await consulta.in('id', ids);
    const pasadas = (ev ?? []).filter(e => { const f = fin(e); return f && f < hoy; });
    if (!pasadas.length) return [];
    const idsPasadas = pasadas.map(e => e.id as string);

    const [{ data: g }, { data: m }, vistos] = await Promise.all([
      admin.from('grabaciones').select('evento_id, creado_en').in('evento_id', idsPasadas).eq('visible', true),
      admin.from('materiales').select('id, evento_id, titulo, nombre_archivo, creado_en').in('evento_id', idsPasadas).order('orden').order('creado_en'),
      vistosDe(usuarioId),
    ]);

    return pasadas
      .map(e => {
        const videos = (g ?? []).filter(x => x.evento_id === e.id);
        const mats = (m ?? []).filter(x => x.evento_id === e.id);
        const ultimo = [...videos, ...mats].map(x => x.creado_en as string).sort().at(-1) ?? '';
        const visto = vistos[e.id as string];
        return {
          eventoId: e.id as string, slug: e.slug as string, titulo: e.titulo as string,
          videos: videos.length,
          materiales: mats.map(x => ({ id: x.id as string, titulo: (x.titulo as string) || (x.nombre_archivo as string) || 'Material' })),
          nuevo: !visto || new Date(ultimo).getTime() > new Date(visto).getTime(),
          fin: fin(e) ?? '',
        };
      })
      .filter(r => r.videos > 0 || r.materiales.length > 0)
      .sort((a, b) => b.fin.localeCompare(a.fin))
      .map(({ fin: _fin, ...r }) => r);
  } catch {
    return [];
  }
}

/** Fecha en que el alumno abrió cada resumen (de la base de datos o, si aún no existe la tabla, de este navegador). */
async function vistosDe(usuarioId: string): Promise<Record<string, string>> {
  const admin = supabaseAdmin();
  const cookie = await leerCookie();
  if (!admin) return cookie;
  const { data, error } = await admin.from('resumenes_vistos').select('evento_id, visto_en').eq('usuario_id', usuarioId);
  if (error) return cookie;
  const vistos: Record<string, string> = { ...cookie };
  for (const v of data ?? []) vistos[v.evento_id as string] = v.visto_en as string;
  return vistos;
}

/** Guarda que el alumno ya vio el resumen. Responde false si la tabla todavía no existe (se usa la cookie). */
export async function guardarVisto(usuarioId: string, eventoId: string): Promise<boolean> {
  const admin = supabaseAdmin();
  if (!admin) return false;
  const { error } = await admin.from('resumenes_vistos').upsert({ usuario_id: usuarioId, evento_id: eventoId, visto_en: new Date().toISOString() });
  if (error && !faltaMigracion(error)) console.error('[resumenes] no se pudo guardar lo visto', error.message);
  return !error;
}
