'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import type { Taller } from '@/lib/talleres';

export type DatosTaller = Pick<Taller, 'slug' | 'titulo' | 'resumen' | 'contenido' | 'portada' | 'video_url' | 'duracion' | 'acceso' | 'visible' | 'orden'> & { id?: string; precio: string };
type Resultado = { ok: true; id: string } | { ok: false; error: string };
type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const recortar = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? supabaseAdmin() : null;
}

function refrescar() {
  revalidatePath('/admin/talleres', 'layout');
  revalidatePath('/portal', 'layout');
}

/** Crea o actualiza un taller grabado. */
export async function guardarTaller(d: DatosTaller): Promise<Resultado> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const titulo = recortar(d.titulo, 160);
  const slug = recortar(d.slug, 60).toLowerCase();
  const precio = Math.round(Number(String(d.precio || '0').replace(',', '.')) * 100);
  const acceso = (['venta', 'miembros', 'gratis'] as const).includes(d.acceso) ? d.acceso : 'venta';
  const videoUrl = recortar(d.video_url, 500);
  const portada = recortar(d.portada, 500);
  if (!titulo) return { ok: false, error: 'Escribe el nombre del taller.' };
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return { ok: false, error: 'La dirección solo puede tener letras minúsculas, números y guiones.' };
  if (!Number.isFinite(precio) || precio < 0 || (precio > 0 && precio < 50)) return { ok: false, error: 'Escribe el valor en dólares: desde 0.50 (o 0 si es gratis o solo para miembros).' };
  if (acceso === 'venta' && precio === 0) return { ok: false, error: 'Un taller de pago único necesita un valor. Si es gratis, elige «Gratis para alumnos».' };
  if (videoUrl && !/^https:\/\/\S+$/.test(videoUrl)) return { ok: false, error: 'El enlace del video debe empezar por https://.' };
  if (portada && !/^https:\/\/\S+$/.test(portada)) return { ok: false, error: 'La portada debe ser una imagen subida aquí.' };
  const fila = {
    slug, titulo, resumen: recortar(d.resumen, 600), contenido: recortar(d.contenido, 40000), portada, video_url: videoUrl,
    duracion: recortar(d.duracion, 40), precio_centavos: precio, acceso, visible: Boolean(d.visible),
    orden: Math.max(-1000, Math.min(1000, Math.round(Number(d.orden) || 0))), actualizado_en: new Date().toISOString(),
  };
  if (d.id && !esId(d.id)) return { ok: false, error: 'Taller no válido.' };
  const r = d.id
    ? await admin.from('talleres').update(fila).eq('id', d.id).select('id').single()
    : await admin.from('talleres').insert(fila).select('id').single();
  if (r.error) return { ok: false, error: /duplicate|unique/i.test(r.error.message) ? 'Ya existe un taller con esa dirección. Cambia el nombre o la dirección.' : errorBd(r.error) };
  refrescar();
  return { ok: true, id: r.data.id as string };
}

/** Elimina un taller (solo si nadie lo ha comprado; si ya tiene compras, se oculta). */
export async function eliminarTaller(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Taller no válido.' };
  const { count } = await admin.from('compras_talleres').select('id', { count: 'exact', head: true }).eq('taller_id', id).eq('estado', 'pagada');
  if (count) return { ok: false, error: `No se puede eliminar: ${count} ${count === 1 ? 'alumno lo compró' : 'alumnos lo compraron'} y perderían el acceso. Ocúltalo en su lugar (desmarca «Publicado»).` };
  const [{ data: t }, { data: archivos }] = await Promise.all([
    admin.from('talleres').select('video_ruta').eq('id', id).maybeSingle(),
    admin.from('materiales').select('ruta').eq('taller_id', id),
  ]);
  const { error } = await admin.from('talleres').delete().eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  const rutas = [t?.video_ruta as string, ...(archivos ?? []).map(a => a.ruta as string)].filter(Boolean);
  if (rutas.length) await admin.storage.from('materiales').remove(rutas);
  refrescar();
  return { ok: true, aviso: 'Taller eliminado.' };
}

/** Guarda el video que la administración subió al espacio privado (reemplaza el anterior). */
export async function registrarVideoTaller(id: string, ruta: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id) || !ruta.startsWith(`talleres/${id}/`) || ruta.includes('..')) return { ok: false, error: 'Archivo no válido.' };
  const { data: previo } = await admin.from('talleres').select('video_ruta').eq('id', id).maybeSingle();
  const { error } = await admin.from('talleres').update({ video_ruta: ruta, actualizado_en: new Date().toISOString() }).eq('id', id);
  if (error) { await admin.storage.from('materiales').remove([ruta]); return { ok: false, error: errorBd(error) }; }
  if (previo?.video_ruta && previo.video_ruta !== ruta) await admin.storage.from('materiales').remove([previo.video_ruta as string]);
  refrescar();
  return { ok: true, aviso: 'Video guardado. Los alumnos con acceso ya lo ven.' };
}

export async function quitarVideoTaller(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Taller no válido.' };
  const { data: previo } = await admin.from('talleres').select('video_ruta').eq('id', id).maybeSingle();
  const { error } = await admin.from('talleres').update({ video_ruta: '', actualizado_en: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  if (previo?.video_ruta) await admin.storage.from('materiales').remove([previo.video_ruta as string]);
  refrescar();
  return { ok: true, aviso: 'Video quitado.' };
}
