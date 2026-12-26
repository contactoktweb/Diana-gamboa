'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId, faltaMigracion } from '@/lib/bd';
import { esCategoria, MAX_MEJORAR, MAX_MENSAJE, MAX_TICKETS_ABIERTOS, SOLO_ADJUNTOS, type ArchivoPorSubir, type AutorMensaje } from '@/lib/soporte';
import { guardarAdjuntos, prepararSubidas, rutasValidas, textoConAdjuntos } from '@/lib/soporte-adjuntos';
import { guardarEncuesta } from '@/lib/soporte-encuestas';
import { avisarAdministracion, tocaAvisar } from '@/lib/soporte-avisos';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_SESION = { ok: false as const, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
const NO_DISPONIBLE = 'El soporte por chat se habilita muy pronto. Mientras tanto, escríbenos a hola@dianagamboa.com.';
const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const mensaje = (s: unknown) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_MENSAJE);
const error = (e: { code?: string; message?: string }) => (faltaMigracion(e) ? NO_DISPONIBLE : errorBd(e));

function refrescar(id?: string) {
  revalidatePath('/portal/soporte');
  if (id) revalidatePath(`/portal/soporte/${id}`);
  revalidatePath('/admin/soporte', 'layout');
}

/** Permisos para que el navegador suba fotos o videos antes de enviar el mensaje. */
export async function prepararAdjuntos(archivos: ArchivoPorSubir[]) {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  return prepararSubidas(admin, sesion.id, archivos);
}

/** Abre una consulta de soporte con su primer mensaje y avisa a la administración por correo. */
export async function crearTicket(d: { asunto: string; categoria: string; texto: string; adjuntos?: string[] }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  const asunto = linea(d.asunto, 160);
  const texto = mensaje(d.texto);
  const categoria = esCategoria(d.categoria) ? d.categoria : 'otro';
  if (asunto.length < 3) return { ok: false, error: 'Escribe en pocas palabras de qué se trata.' };
  if (texto.length < 5) return { ok: false, error: 'Cuéntanos qué pasó para poder ayudarte.' };

  const { count, error: e1 } = await admin.from('tickets').select('id', { count: 'exact', head: true }).eq('usuario_id', sesion.id).neq('estado', 'cerrado');
  if (e1) return { ok: false, error: error(e1) };
  if ((count ?? 0) >= MAX_TICKETS_ABIERTOS) return { ok: false, error: `Ya tienes ${MAX_TICKETS_ABIERTOS} consultas abiertas. Escribe en una de ellas (o cierra las que ya se resolvieron) antes de abrir otra.` };

  const nombre = sesion.perfil?.nombre ?? '';
  const correo = (sesion.perfil?.correo || sesion.correo).toLowerCase();
  const { data: t, error: e2 } = await admin.from('tickets').insert({ usuario_id: sesion.id, correo, nombre, asunto, categoria }).select('id, numero').single();
  if (e2 || !t) return { ok: false, error: error(e2 ?? {}) };
  const { data: m, error: e3 } = await admin.from('tickets_mensajes').insert({ ticket_id: t.id, autor: 'alumno', autor_id: sesion.id, texto }).select('id').single();
  if (e3 || !m) {
    await admin.from('tickets').delete().eq('id', t.id);
    return { ok: false, error: error(e3 ?? {}) };
  }
  const adjuntos = await guardarAdjuntos(admin, t.id as string, m.id as string, rutasValidas(sesion.id, d.adjuntos));
  try { await avisarAdministracion({ id: t.id as string, numero: Number(t.numero), asunto, categoria, nombre, correo }, textoConAdjuntos(texto, adjuntos), true); }
  catch (e) { console.error('Aviso de soporte no enviado', e); }
  refrescar();
  return { ok: true, id: t.id as string };
}

/** Mensaje del alumno en su consulta. Avisa a la administración (una vez por turno). */
export async function responderTicket(id: string, texto: string, adjuntos: string[] = []): Promise<Simple> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  if (!esId(id)) return { ok: false, error: 'Consulta no válida.' };
  const rutas = rutasValidas(sesion.id, adjuntos);
  const limpio = mensaje(texto) || (rutas.length ? SOLO_ADJUNTOS : '');
  if (!limpio) return { ok: false, error: 'Escribe tu mensaje.' };

  const { data: t, error: e1 } = await admin.from('tickets').select('*').eq('id', id).eq('usuario_id', sesion.id).maybeSingle();
  if (e1) return { ok: false, error: error(e1) };
  if (!t) return { ok: false, error: 'No encontramos esta consulta.' };
  if (t.estado === 'cerrado') return { ok: false, error: 'Esta consulta está cerrada. Si necesitas algo más, abre una nueva desde Soporte.' };

  const { data: anteriores } = await admin.from('tickets_mensajes').select('autor, creado_en').eq('ticket_id', id).order('creado_en', { ascending: false }).limit(6);
  const previos = (anteriores ?? []) as { autor: AutorMensaje; creado_en: string }[];
  // Evita ráfagas: como mucho 5 mensajes seguidos en 10 minutos.
  const recientes = previos.filter(m => m.autor === 'alumno' && Date.now() - new Date(m.creado_en).getTime() < 10 * 60000);
  if (recientes.length >= 5) return { ok: false, error: 'Enviaste varios mensajes seguidos. Espera unos minutos: ya los recibimos.' };

  const { data: m, error: e2 } = await admin.from('tickets_mensajes').insert({ ticket_id: id, autor: 'alumno', autor_id: sesion.id, texto: limpio }).select('id').single();
  if (e2 || !m) return { ok: false, error: error(e2 ?? {}) };
  const n = await guardarAdjuntos(admin, id, m.id as string, rutas);
  await admin.from('tickets').update({ estado: 'abierto', actualizado_en: new Date().toISOString() }).eq('id', id);
  if (tocaAvisar(previos, 'alumno')) {
    try { await avisarAdministracion({ id, numero: Number(t.numero), asunto: t.asunto as string, categoria: t.categoria, nombre: (t.nombre as string) ?? '', correo: t.correo as string }, (textoConAdjuntos(limpio === SOLO_ADJUNTOS ? '' : limpio, n).trim() || limpio), false); }
    catch (e) { console.error('Aviso de soporte no enviado', e); }
  }
  refrescar(id);
  if (n < rutas.length) return { ok: true, aviso: `Enviado, pero ${rutas.length - n === 1 ? 'un archivo no se pudo guardar' : 'algunos archivos no se pudieron guardar'}. Vuelve a adjuntarlo en otro mensaje.` };
  return { ok: true, aviso: 'Enviado. Te avisaremos por correo cuando respondamos.' };
}

/** El alumno da por resuelta su consulta: el chat queda solo para leer. */
export async function cerrarTicket(id: string): Promise<Simple> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  if (!esId(id)) return { ok: false, error: 'Consulta no válida.' };
  const ahora = new Date().toISOString();
  const { data, error: e1 } = await admin.from('tickets').update({ estado: 'cerrado', cerrado_en: ahora, actualizado_en: ahora })
    .eq('id', id).eq('usuario_id', sesion.id).neq('estado', 'cerrado').select('id');
  if (e1) return { ok: false, error: error(e1) };
  if (!data?.length) return { ok: true, aviso: 'La consulta ya estaba cerrada.' };
  refrescar(id);
  return { ok: true, aviso: 'Consulta cerrada. ¡Gracias por avisarnos!' };
}

/** Encuesta de una consulta cerrada: cómo estuvo la atención (1 a 5) y qué mejorar. */
export async function responderEncuesta(id: string, calificacion: number, mejorar: string): Promise<Simple> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  if (!esId(id)) return { ok: false, error: 'Consulta no válida.' };
  const nota = Math.round(Number(calificacion));
  if (!(nota >= 1 && nota <= 5)) return { ok: false, error: 'Elige de 1 a 5 estrellas.' };
  const { data: t, error: e1 } = await admin.from('tickets').select('id, estado').eq('id', id).eq('usuario_id', sesion.id).maybeSingle();
  if (e1) return { ok: false, error: error(e1) };
  if (!t) return { ok: false, error: 'No encontramos esta consulta.' };
  if (t.estado !== 'cerrado') return { ok: false, error: 'Podrás calificar la atención cuando se cierre la consulta.' };
  try { await guardarEncuesta(admin, id, { calificacion: nota, mejorar: mensaje(mejorar).slice(0, MAX_MEJORAR), respondida_en: new Date().toISOString() }); }
  catch (e) { console.error('Encuesta de soporte no guardada', e); return { ok: false, error: 'No se pudo guardar tu opinión. Inténtalo de nuevo en un momento.' }; }
  refrescar(id);
  return { ok: true, aviso: '¡Gracias por tu opinión!' };
}
