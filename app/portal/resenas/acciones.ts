'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { accesoEvento, accesoTaller, type TallerAcceso } from '@/lib/acceso';
import { errorBd, esId } from '@/lib/bd';
import { MAX_ADJUNTOS, MAX_MB_ADJUNTO, TIPOS_ADJUNTO, type Adjunto } from '@/lib/resenas';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';

type Resultado = { ok: true; aviso: string } | { ok: false; error: string };

/**
 * Reseña de una clase o de un taller (solo de quien tuvo acceso). Queda «en revisión» hasta que
 * la administración la aprueba. Si la persona ya tenía una, se reemplaza y vuelve a revisión.
 */
export async function enviarResena(d: { eventoId?: string; tallerId?: string; calificacion: number; texto: string; adjuntos: Adjunto[]; conservarAdjuntos?: boolean }): Promise<Resultado> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return { ok: false, error: 'Inicia sesión de nuevo para enviar tu reseña.' };
  const eventoId = esId(d.eventoId) ? d.eventoId : null;
  const tallerId = !eventoId && esId(d.tallerId) ? d.tallerId : null;
  if (!eventoId && !tallerId) return { ok: false, error: 'No se sabe de qué clase es la reseña.' };
  const calificacion = Math.round(Number(d.calificacion));
  if (!(calificacion >= 1 && calificacion <= 5)) return { ok: false, error: 'Elige de 1 a 5 estrellas.' };
  const texto = String(d.texto ?? '').trim().slice(0, 3000);
  let adjuntos = (Array.isArray(d.adjuntos) ? d.adjuntos : []).slice(0, MAX_ADJUNTOS).map(a => ({
    ruta: String(a.ruta ?? ''), nombre: String(a.nombre ?? '').slice(0, 120), tipo: String(a.tipo ?? ''), tamano: Math.round(Number(a.tamano) || 0),
  }));
  // Solo archivos de la carpeta de esta persona, de los tipos permitidos.
  if (adjuntos.some(a => !a.ruta.startsWith(`${sesion.id}/`) || a.ruta.includes('..') || !TIPOS_ADJUNTO.includes(a.tipo) || a.tamano > MAX_MB_ADJUNTO * 1024 * 1024)) {
    return { ok: false, error: 'Uno de los archivos no es válido (solo imágenes JPG, PNG o WEBP y PDF de hasta 5 MB).' };
  }

  let clase = '';
  if (eventoId) {
    if (!(await accesoEvento(eventoId, sesion))) return { ok: false, error: 'Solo pueden opinar quienes participaron en la clase.' };
    const { data: e } = await admin.from('eventos_privados').select('*').eq('id', eventoId).maybeSingle();
    clase = e?.privada ? 'Clase privada 1 a 1' : (e?.titulo as string) ?? '';
  } else {
    const { data: t } = await admin.from('talleres').select('id, acceso, visible, titulo').eq('id', tallerId!).maybeSingle();
    if (!t || !(await accesoTaller(t as TallerAcceso, sesion)).acceso) return { ok: false, error: 'Solo pueden opinar quienes tienen el taller.' };
    clase = `Taller: ${t.titulo as string}`;
  }

  const columna = eventoId ? 'evento_id' : 'taller_id';
  const { data: previa, error: errorPrevia } = await admin.from('resenas').select('id, adjuntos').eq('usuario_id', sesion.id).eq(columna, (eventoId ?? tallerId)!).maybeSingle();
  if (errorPrevia) return { ok: false, error: errorBd(errorPrevia) };
  // Al editar sin adjuntar nada nuevo, se conservan los archivos anteriores.
  if (d.conservarAdjuntos && !adjuntos.length && previa) adjuntos = (previa.adjuntos as Adjunto[]) ?? [];
  const fila = {
    usuario_id: sesion.id, evento_id: eventoId, taller_id: tallerId, nombre: (sesion.perfil?.nombre || sesion.correo.split('@')[0]).slice(0, 120),
    calificacion, texto, adjuntos, estado: 'pendiente', creado_en: new Date().toISOString(), revisado_en: null,
  };
  const { error } = previa ? await admin.from('resenas').update(fila).eq('id', previa.id) : await admin.from('resenas').insert(fila);
  if (error) return { ok: false, error: errorBd(error) };
  // Archivos de la versión anterior que ya no se usan.
  const sobrantes = ((previa?.adjuntos as Adjunto[] | undefined) ?? []).map(a => a.ruta).filter(r => !adjuntos.some(a => a.ruta === r));
  if (sobrantes.length) await admin.storage.from('resenas').remove(sobrantes);

  try {
    const sitio = await urlDelSitio();
    await enviarCorreo({ para: CORREO_ADMINISTRADORA, ...correoGenerico({
      sitio, asunto: `Nueva reseña por aprobar (${calificacion} de 5)`, previa: `${fila.nombre} dejó una reseña de ${clase}.`, etiqueta: 'Reseñas', titulo: 'Tienes una reseña por revisar',
      parrafos: [`<strong>${esc(fila.nombre)}</strong> calificó <strong>${esc(clase)}</strong> con ${'★'.repeat(calificacion)}${'☆'.repeat(5 - calificacion)}.`, texto ? `«${esc(texto.slice(0, 500))}${texto.length > 500 ? '…' : ''}»` : 'Sin comentario escrito.', adjuntos.length ? `Adjuntó ${adjuntos.length} ${adjuntos.length === 1 ? 'archivo' : 'archivos'}.` : ''].filter(Boolean),
      boton: { texto: 'Aprobar o rechazar', enlace: `${sitio}/admin/resenas` }, nota: 'Solo se publica cuando la apruebas.',
    }) });
  } catch (e) { console.error('Aviso de reseña no enviado', e); }

  revalidatePath('/admin/resenas');
  return { ok: true, aviso: '¡Gracias por tu reseña! La revisaremos y, cuando se apruebe, aparecerá en la web.' };
}
