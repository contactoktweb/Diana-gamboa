'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import type { Adjunto } from '@/lib/resenas';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? supabaseAdmin() : null;
}

/** Las reseñas aprobadas se ven en la web pública y en el portal: se refrescan todas esas páginas. */
function refrescar() {
  revalidatePath('/', 'layout');
}

const AVISOS = { aprobada: 'Aprobada: ya se ve en la web y en el portal.', rechazada: 'Rechazada: no se publica (el alumno la ve como «no publicada»).', pendiente: 'Volvió a «por revisar».' };

/** Aprueba, rechaza o devuelve a revisión una reseña. */
export async function moderarResena(id: string, estado: 'aprobada' | 'rechazada' | 'pendiente'): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id) || !(estado in AVISOS)) return { ok: false, error: 'Reseña no válida.' };
  const { error } = await admin.from('resenas').update({ estado, revisado_en: estado === 'pendiente' ? null : new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: AVISOS[estado] };
}

/** Elimina la reseña y sus archivos adjuntos. */
export async function eliminarResena(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Reseña no válida.' };
  const { data, error: e1 } = await admin.from('resenas').select('adjuntos').eq('id', id).maybeSingle();
  if (e1) return { ok: false, error: errorBd(e1) };
  const { error } = await admin.from('resenas').delete().eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  const rutas = ((data?.adjuntos as Adjunto[] | undefined) ?? []).map(a => a.ruta).filter(Boolean);
  if (rutas.length) await admin.storage.from('resenas').remove(rutas);
  refrescar();
  return { ok: true, aviso: 'Reseña eliminada.' };
}
