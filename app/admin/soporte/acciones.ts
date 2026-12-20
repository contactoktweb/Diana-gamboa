'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import { MAX_MENSAJE, SOLO_ADJUNTOS, type ArchivoPorSubir, type AutorMensaje, type CategoriaTicket } from '@/lib/soporte';
import { guardarAdjuntos, prepararSubidas, rutasValidas, textoConAdjuntos } from '@/lib/soporte-adjuntos';
import { avisarAlumno, tocaAvisar } from '@/lib/soporte-avisos';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const mensaje = (s: unknown) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_MENSAJE);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? { admin: supabaseAdmin(), sesion } : null;
}

function refrescar(id: string) {
  revalidatePath('/admin/soporte', 'layout');
  revalidatePath('/admin');
  revalidatePath('/portal/soporte', 'layout');
  revalidatePath(`/portal/soporte/${id}`);
}

const datos = (t: Record<string, unknown>) => ({
  id: t.id as string, numero: Number(t.numero), asunto: t.asunto as string, categoria: t.categoria as CategoriaTicket,
  nombre: (t.nombre as string) ?? '', correo: t.correo as string,
});

/** Permisos para que el navegador suba fotos o videos antes de enviar la respuesta. */
export async function prepararAdjuntosSoporte(archivos: ArchivoPorSubir[]) {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  return prepararSubidas(s.admin, s.sesion.id, archivos);
}

/** Respuesta del soporte (y, si se pide, cierra la consulta). El alumno recibe un correo. */
export async function responderSoporte(id: string, texto: string, cerrar = false, adjuntos: string[] = []): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Consulta no válida.' };
  const rutas = rutasValidas(s.sesion.id, adjuntos);
  const limpio = mensaje(texto) || (rutas.length ? SOLO_ADJUNTOS : '');
  if (!limpio) return { ok: false, error: 'Escribe la respuesta.' };
  const { data: t, error: e1 } = await s.admin.from('tickets').select('*').eq('id', id).maybeSingle();
  if (e1) return { ok: false, error: errorBd(e1) };
  if (!t) return { ok: false, error: 'No encontramos esta consulta.' };
  if (t.estado === 'cerrado') return { ok: false, error: 'La consulta está cerrada. Reábrela para escribir.' };

  const { data: anteriores } = await s.admin.from('tickets_mensajes').select('autor, creado_en').eq('ticket_id', id).order('creado_en', { ascending: false }).limit(1);
  const { data: m, error: e2 } = await s.admin.from('tickets_mensajes').insert({ ticket_id: id, autor: 'soporte', autor_id: s.sesion.id, texto: limpio }).select('id').single();
  if (e2 || !m) return { ok: false, error: errorBd(e2 ?? {}) };
  const n = await guardarAdjuntos(s.admin, id, m.id as string, rutas);
  const ahora = new Date().toISOString();
  await s.admin.from('tickets').update(cerrar ? { estado: 'cerrado', cerrado_en: ahora, actualizado_en: ahora } : { estado: 'respondido', actualizado_en: ahora }).eq('id', id);

  let aviso = cerrar ? 'Respuesta enviada y consulta cerrada.' : 'Respuesta enviada.';
  if (cerrar || tocaAvisar((anteriores ?? []) as { autor: AutorMensaje; creado_en: string }[], 'soporte')) {
    try { await avisarAlumno(datos(t), (textoConAdjuntos(limpio === SOLO_ADJUNTOS ? '' : limpio, n).trim() || limpio), cerrar); aviso += ' Le avisamos por correo.'; }
    catch (e) { console.error('Aviso de soporte no enviado', e); aviso += ' Ojo: el correo de aviso no salió (lo verá al entrar a su portal).'; }
  } else aviso += ' (Ya tenía un correo de aviso de hace un momento: lo verá todo junto.)';
  if (n < rutas.length) aviso += ` Ojo: ${rutas.length - n} archivo(s) no se pudieron guardar.`;
  refrescar(id);
  return { ok: true, aviso };
}

/** Cierra (con correo al alumno) o reabre una consulta. */
export async function cambiarEstadoTicket(id: string, estado: 'cerrado' | 'abierto'): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Consulta no válida.' };
  const ahora = new Date().toISOString();
  const { data: t, error } = await s.admin.from('tickets')
    .update(estado === 'cerrado' ? { estado: 'cerrado', cerrado_en: ahora, actualizado_en: ahora } : { estado: 'abierto', cerrado_en: null, actualizado_en: ahora })
    .eq('id', id).neq('estado', estado).select('*').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!t) return { ok: true, aviso: estado === 'cerrado' ? 'Ya estaba cerrada.' : 'Ya estaba abierta.' };
  refrescar(id);
  if (estado === 'abierto') return { ok: true, aviso: 'Consulta reabierta: el alumno ya puede volver a escribir.' };
  try { await avisarAlumno(datos(t), null, true); }
  catch (e) { console.error('Aviso de cierre no enviado', e); return { ok: true, aviso: 'Consulta cerrada. Ojo: el correo de aviso no salió.' }; }
  return { ok: true, aviso: 'Consulta cerrada. Le avisamos por correo.' };
}
