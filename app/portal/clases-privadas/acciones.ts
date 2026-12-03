'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId, faltaMigracion } from '@/lib/bd';
import { ajustesPrivadas } from '@/lib/ajustes';
import { limpiarTelefono, telefonoValido, AVISO_TELEFONO, enlaceWhatsApp } from '@/lib/telefono';
import { MAX_SOLICITUDES_PENDIENTES, nombreZona, zonaValida } from '@/lib/clases-privadas';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { primerNombre } from '@/lib/eventos/pago';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_SESION = { ok: false as const, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
const texto = (s: unknown, max: number) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const conSaltos = (s: string) => esc(s).replace(/\n/g, '<br>\n');

/** El alumno pide una clase privada 1 a 1: tema, cuándo puede y su WhatsApp. Avisa a la administración. */
export async function solicitarClasePrivada(d: { tema: string; disponibilidad: string; zona: string; telefono: string }): Promise<Simple> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  const ajustes = await ajustesPrivadas();
  if (!ajustes.abiertas) return { ok: false, error: 'Por ahora no estamos recibiendo solicitudes de clases privadas.' };
  const tema = texto(d.tema, 2000);
  const disponibilidad = texto(d.disponibilidad, 1000);
  const zona = zonaValida(d.zona) ? d.zona : 'America/New_York';
  const telefono = limpiarTelefono(String(d.telefono ?? ''));
  if (tema.length < 5) return { ok: false, error: 'Cuéntanos qué te gustaría trabajar en la clase.' };
  if (disponibilidad.length < 3) return { ok: false, error: 'Cuéntanos qué días y horas te quedan bien.' };
  if (!telefonoValido(telefono)) return { ok: false, error: AVISO_TELEFONO };

  const { count, error: e1 } = await admin.from('solicitudes_privadas').select('id', { count: 'exact', head: true }).eq('usuario_id', sesion.id).eq('estado', 'pendiente');
  if (e1) return { ok: false, error: faltaMigracion(e1) ? 'Las clases privadas se habilitan muy pronto. Mientras tanto, escríbenos desde Soporte.' : errorBd(e1) };
  if ((count ?? 0) >= MAX_SOLICITUDES_PENDIENTES) return { ok: false, error: 'Ya tienes solicitudes en revisión. Diana te escribirá muy pronto para acordar la fecha.' };

  const nombre = sesion.perfil?.nombre ?? '';
  const correo = (sesion.perfil?.correo || sesion.correo).toLowerCase();
  const { error } = await admin.from('solicitudes_privadas').insert({ usuario_id: sesion.id, nombre, correo, telefono, tema, disponibilidad, zona });
  if (error) return { ok: false, error: errorBd(error) };
  // Si su perfil aún no tenía teléfono, se guarda este.
  if (!sesion.perfil?.telefono) await admin.from('perfiles').update({ telefono }).eq('id', sesion.id).then(() => null, () => null);

  const sitio = await urlDelSitio();
  const envios = [
    enviarCorreo({ para: CORREO_ADMINISTRADORA, ...correoGenerico({
      sitio, asunto: `Solicitud de clase privada: ${nombre || correo}`, previa: `${nombre || correo} quiere una clase 1 a 1.`,
      etiqueta: 'Clases privadas 1 a 1', titulo: 'Nueva solicitud de clase privada',
      parrafos: [
        `<strong>${esc(nombre || 'Un alumno')}</strong> (${esc(correo)}) quiere una clase privada.`,
        `<strong>WhatsApp:</strong> <a href="${enlaceWhatsApp(telefono)}" style="color:#176244">${esc(telefono)}</a> · <strong>Zona horaria:</strong> ${esc(nombreZona(zona))}`,
        `<strong>Qué quiere trabajar:</strong><br>\n${conSaltos(tema)}`,
        `<strong>Cuándo puede:</strong><br>\n${conSaltos(disponibilidad)}`,
      ],
      boton: { texto: 'Programar la clase', enlace: `${sitio}/admin/clases-privadas` },
      nota: 'Escríbele por WhatsApp para acordar la fecha y luego prográmala desde la administración: le llega un correo para confirmarla.',
    }) }),
    enviarCorreo({ para: correo, ...correoGenerico({
      sitio, asunto: 'Recibimos tu solicitud de clase privada', previa: 'Diana te escribirá para acordar la fecha.',
      etiqueta: 'Clases privadas 1 a 1', titulo: `¡Gracias${nombre ? `, ${primerNombre(nombre)}` : ''}!`,
      parrafos: [
        'Recibimos tu solicitud de clase privada 1 a 1.',
        'Diana te escribirá por WhatsApp o por correo para acordar la fecha y la hora. Cuando la clase quede programada, te llegará un correo para confirmarla.',
      ],
      boton: { texto: 'Ver mis clases privadas', enlace: `${sitio}/portal/clases-privadas` },
    }) }),
  ];
  for (const r of await Promise.allSettled(envios)) if (r.status === 'rejected') console.error('Correo de clase privada no enviado:', r.reason);
  revalidatePath('/portal/clases-privadas');
  revalidatePath('/admin/clases-privadas');
  revalidatePath('/admin');
  return { ok: true, aviso: '¡Listo! Recibimos tu solicitud. Diana te escribirá para acordar la fecha y la hora.' };
}

/** El alumno retira una solicitud que aún está en revisión. */
export async function retirarSolicitud(id: string): Promise<Simple> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return SIN_SESION;
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  const { error } = await admin.from('solicitudes_privadas').update({ estado: 'descartada', actualizado_en: new Date().toISOString() })
    .eq('id', id).eq('usuario_id', sesion.id).eq('estado', 'pendiente');
  if (error) return { ok: false, error: errorBd(error) };
  revalidatePath('/portal/clases-privadas');
  revalidatePath('/admin/clases-privadas');
  return { ok: true, aviso: 'Solicitud retirada.' };
}
