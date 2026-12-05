'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, errorBd, esId, faltaMigracion } from '@/lib/bd';
import { grabacionesDeReunion, zoomApiActiva, type ReunionGrabada } from '@/lib/zoom';
import { enviarCorreo, enviarCorreosLote } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { primerNombre } from '@/lib/eventos/pago';

/*
 * Material (PDF) y grabaciones de cada clase. Los archivos viven en un espacio privado:
 * los alumnos los reciben con enlaces temporales después de comprobar su acceso.
 */

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const recortar = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? supabaseAdmin() : null;
}

function refrescar() {
  revalidatePath('/admin', 'layout');
  revalidatePath('/portal', 'layout');
}

/* ---------------------------- Material ---------------------------- */

/** Registra un archivo que la administración ya subió al espacio privado «materiales». */
export async function registrarMaterial(d: { eventoId?: string; tallerId?: string; ruta: string; titulo: string; nombre: string; tamano: number }): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const eventoId = esId(d.eventoId) ? d.eventoId : null;
  const tallerId = esId(d.tallerId) ? d.tallerId : null;
  if (!eventoId && !tallerId) return { ok: false, error: 'No se sabe a qué clase pertenece el archivo.' };
  const carpeta = eventoId ? `eventos/${eventoId}/` : `talleres/${tallerId}/`;
  if (!d.ruta.startsWith(carpeta) || d.ruta.includes('..')) return { ok: false, error: 'Ruta de archivo no válida.' };
  const titulo = recortar(d.titulo, 160) || recortar(d.nombre, 160).replace(/\.[a-z0-9]+$/i, '');
  const { count } = await admin.from('materiales').select('id', { count: 'exact', head: true }).eq(eventoId ? 'evento_id' : 'taller_id', (eventoId ?? tallerId)!);
  const { error } = await admin.from('materiales').insert({
    evento_id: eventoId, taller_id: tallerId, titulo, ruta: d.ruta, nombre_archivo: recortar(d.nombre, 200), tamano: Math.max(0, Math.round(Number(d.tamano) || 0)), orden: count ?? 0,
  });
  if (error) {
    await admin.storage.from('materiales').remove([d.ruta]);
    return { ok: false, error: errorBd(error) };
  }
  refrescar();
  return { ok: true, aviso: 'Archivo publicado: ya lo pueden descargar quienes tienen acceso.' };
}

export async function renombrarMaterial(id: string, titulo: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id) || !recortar(titulo, 160)) return { ok: false, error: 'Escribe un nombre.' };
  const { error } = await admin.from('materiales').update({ titulo: recortar(titulo, 160) }).eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Nombre guardado.' };
}

export async function eliminarMaterial(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Archivo no válido.' };
  const { data } = await admin.from('materiales').select('ruta').eq('id', id).maybeSingle();
  const { error } = await admin.from('materiales').delete().eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  if (data?.ruta) await admin.storage.from('materiales').remove([data.ruta as string]);
  refrescar();
  return { ok: true, aviso: 'Archivo eliminado.' };
}

/* --------------------------- Grabaciones --------------------------- */

/** Busca en la nube de Zoom las grabaciones de la reunión del evento. */
export async function buscarGrabacionesZoom(eventoId: string): Promise<{ ok: true; reuniones: ReunionGrabada[]; publicadas: string[] } | { ok: false; error: string }> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!zoomApiActiva) return { ok: false, error: 'Para buscar en Zoom hace falta la app Server-to-Server de Zoom en Vercel. Mientras tanto, agrega la grabación con su enlace para compartir.' };
  if (!esId(eventoId)) return { ok: false, error: 'Evento no válido.' };
  const [{ data: sala }, { data: evento }, { data: publicadas, error }] = await Promise.all([
    admin.from('eventos_zoom').select('reunion').eq('evento_id', eventoId).maybeSingle(),
    admin.from('eventos_privados').select('fecha, hora_inicio, creado_en').eq('id', eventoId).maybeSingle(),
    admin.from('grabaciones').select('archivo_id').eq('evento_id', eventoId),
  ]);
  if (error && faltaMigracion(error)) return { ok: false, error: AVISO_MIGRACION };
  if (!sala?.reunion) return { ok: false, error: 'Este evento no tiene sala de Zoom guardada. Si la clase se dio en otra reunión, agrega la grabación con su enlace.' };
  try {
    const reuniones = await grabacionesDeReunion(sala.reunion as string, (evento?.hora_inicio ?? evento?.fecha ?? evento?.creado_en) as string | null);
    return { ok: true, reuniones, publicadas: (publicadas ?? []).map(p => p.archivo_id as string).filter(Boolean) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Publica para los inscritos un video de la nube de Zoom (se reproduce dentro de la web). */
export async function publicarGrabacionZoom(eventoId: string, d: { uuid: string; archivoId: string; inicio: string; fin: string; titulo: string }): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(eventoId) || !d.uuid || !d.archivoId) return { ok: false, error: 'Grabación no válida.' };
  const inicio = Date.parse(d.inicio);
  const fin = Date.parse(d.fin);
  const { error } = await admin.from('grabaciones').insert({
    evento_id: eventoId, titulo: recortar(d.titulo, 160) || 'Grabación de la clase', origen: 'zoom',
    reunion_uuid: recortar(d.uuid, 200), archivo_id: recortar(d.archivoId, 200),
    inicio: Number.isFinite(inicio) ? new Date(inicio).toISOString() : null,
    duracion_min: Number.isFinite(inicio) && Number.isFinite(fin) && fin > inicio ? Math.round((fin - inicio) / 60000) : null,
  });
  if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? 'Esta grabación ya estaba publicada.' : errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Grabación publicada: los inscritos ya la pueden ver en su portal.' };
}

/** Grabación desde un enlace (YouTube oculto, Vimeo o el enlace para compartir de Zoom). */
export async function agregarGrabacionEnlace(eventoId: string, titulo: string, enlace: string, clave: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const url = recortar(enlace, 600);
  if (!esId(eventoId)) return { ok: false, error: 'Evento no válido.' };
  if (!/^https:\/\/\S+$/.test(url)) return { ok: false, error: 'Pega un enlace que empiece por https://.' };
  const { error } = await admin.from('grabaciones').insert({ evento_id: eventoId, titulo: recortar(titulo, 160) || 'Grabación de la clase', origen: 'enlace', enlace: url, clave: recortar(clave, 60) });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Grabación agregada.' };
}

export async function cambiarGrabacion(id: string, cambios: { visible?: boolean; titulo?: string }): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Grabación no válida.' };
  const fila: Record<string, unknown> = {};
  if (typeof cambios.visible === 'boolean') fila.visible = cambios.visible;
  if (typeof cambios.titulo === 'string' && recortar(cambios.titulo, 160)) fila.titulo = recortar(cambios.titulo, 160);
  const { error } = await admin.from('grabaciones').update(fila).eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: typeof cambios.visible === 'boolean' ? (cambios.visible ? 'Ahora los inscritos la ven.' : 'Oculta para los inscritos.') : 'Guardado.' };
}

export async function eliminarGrabacion(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Grabación no válida.' };
  const { error } = await admin.from('grabaciones').delete().eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Quitada de la web (en Zoom sigue guardada).' };
}

/** Correo a los inscritos: «ya está disponible el material / la grabación». Con «prueba», solo a la administradora. */
export async function avisarContenidoClase(eventoId: string, prueba: boolean): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(eventoId)) return { ok: false, error: 'Evento no válido.' };
  const [{ data: e }, { data: inscritos }, { count: videos }, { count: archivos }] = await Promise.all([
    admin.from('eventos_privados').select('titulo, slug').eq('id', eventoId).maybeSingle(),
    admin.from('inscripciones').select('nombre, correo').eq('evento_id', eventoId).eq('estado', 'pagada'),
    admin.from('grabaciones').select('id', { count: 'exact', head: true }).eq('evento_id', eventoId).eq('visible', true),
    admin.from('materiales').select('id', { count: 'exact', head: true }).eq('evento_id', eventoId),
  ]);
  if (!e) return { ok: false, error: 'No se encontró el evento.' };
  if (!videos && !archivos) return { ok: false, error: 'Primero publica una grabación o un archivo.' };
  const sitio = await urlDelSitio();
  const que = videos && archivos ? 'el resumen de la clase (video y PDF)' : videos ? 'el video de la clase' : 'el material de la clase';
  const crear = (nombre: string) => correoGenerico({
    sitio, asunto: `Ya está disponible ${que} de ${e.titulo}`, previa: `Entra a tu portal para ver ${que}.`,
    etiqueta: 'Material de la clase', titulo: `${nombre ? `${nombre}, ya` : 'Ya'} puedes repasar la clase`,
    parrafos: [`Ya está en la web ${que} de <strong>${esc(e.titulo as string)}</strong>, solo para quienes participaron.`, 'Entra con tu cuenta y repásalo las veces que quieras.'],
    boton: { texto: 'Ver el resumen', enlace: `${sitio}/portal/eventos/${e.slug}#resumen` },
  });
  if (prueba) {
    try { await enviarCorreo({ para: CORREO_ADMINISTRADORA, ...crear('Diana') }); } catch (err) { return { ok: false, error: (err as Error).message }; }
    return { ok: true, aviso: `Prueba enviada a ${CORREO_ADMINISTRADORA}.` };
  }
  const unicos = new Map<string, string>();
  for (const i of inscritos ?? []) if (i.correo) unicos.set((i.correo as string).toLowerCase(), primerNombre((i.nombre as string) || ''));
  if (!unicos.size) return { ok: false, error: 'Este evento todavía no tiene inscritos con pago aprobado.' };
  const r = await enviarCorreosLote([...unicos].map(([para, nombre]) => ({ para, ...crear(nombre) })));
  if (!r.enviados) return { ok: false, error: `No salió ningún correo. ${r.detalle}` };
  return { ok: true, aviso: `Aviso enviado a ${r.enviados} ${r.enviados === 1 ? 'persona' : 'personas'}${r.fallidos.length ? ` (${r.fallidos.length} no salieron: ${r.detalle})` : ''}.` };
}
