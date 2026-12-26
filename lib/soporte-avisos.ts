import 'server-only';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { precioTexto } from '@/lib/eventos/formato';
import { primerNombre } from '@/lib/eventos/pago';
import { CATEGORIAS_TICKET, type AutorMensaje, type Ticket } from '@/lib/soporte';

/**
 * Quiénes reciben los avisos de soporte: la administradora y, además, los correos de
 * SOPORTE_AVISOS_CORREOS (separados por comas). Por defecto se suma ktrillos2@gmail.com.
 */
const AVISOS_SOPORTE = [...new Set([
  CORREO_ADMINISTRADORA,
  ...(process.env.SOPORTE_AVISOS_CORREOS ?? 'ktrillos2@gmail.com').split(',').map(c => c.trim().toLowerCase()).filter(Boolean),
])];

type DatosTicket = Pick<Ticket, 'id' | 'numero' | 'asunto' | 'categoria' | 'nombre' | 'correo'>;

/** El mensaje citado dentro del correo (escapado, con sus saltos de línea y recortado si es muy largo). */
function cita(texto: string, max = 1500) {
  const t = texto.length > max ? `${texto.slice(0, max).trimEnd()}…` : texto;
  return `<span style="display:block;padding:14px 16px;background:#F6F4EE;border-left:3px solid #CBA52F;border-radius:10px;color:#0E1F19">${esc(t).replace(/\n/g, '<br>\n')}</span>`;
}

/**
 * ¿Se avisa por correo? Una vez por turno: cuando el mensaje anterior era de la otra parte,
 * o cuando quien escribe no lo hacía desde hace más de 30 minutos. Así varios mensajes seguidos
 * no llenan la bandeja (ni gastan el cupo diario de correos).
 */
export function tocaAvisar(anteriores: { autor: AutorMensaje; creado_en: string }[], autor: AutorMensaje) {
  const ultimo = anteriores[0];
  if (!ultimo || ultimo.autor !== autor) return true;
  return Date.now() - new Date(ultimo.creado_en).getTime() > 30 * 60000;
}

/** Aviso a la administración: consulta nueva o nuevo mensaje del alumno. */
export async function avisarAdministracion(t: DatosTicket, texto: string, nueva: boolean) {
  const sitio = await urlDelSitio();
  const quien = t.nombre || t.correo;
  // El mensaje va en el asunto y en la vista previa: así se lee completo desde la notificación del celular.
  const plano = texto.replace(/\s+/g, ' ').trim();
  const corto = (s: string, max: number) => s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
  const correo = correoGenerico({
    sitio,
    asunto: `#${t.numero} ${quien}: ${corto(plano || t.asunto, 140)}`,
    previa: corto(plano || t.asunto, 300),
    etiqueta: `Soporte · ${CATEGORIAS_TICKET[t.categoria]}`,
    titulo: `${quien} ${nueva ? 'escribió' : 'volvió a escribir'}:`,
    parrafos: [
      cita(texto),
      `${nueva ? 'Consulta nueva' : 'Consulta'} <strong>#${t.numero} · ${esc(t.asunto)}</strong> · ${esc(t.nombre || 'Alumno')} (${esc(t.correo)}).`,
    ],
    boton: { texto: 'Responder', enlace: `${sitio}/admin/soporte/${t.id}` },
    nota: 'Responde desde la administración: el alumno recibe tu respuesta por correo y la ve en su portal.',
  });
  // Si a una persona no le llega, las demás igual reciben el aviso; solo falla si no llega a nadie.
  const envios = await Promise.allSettled(AVISOS_SOPORTE.map(para => enviarCorreo({ para, ...correo })));
  const fallo = envios.find(e => e.status === 'rejected');
  if (fallo && envios.every(e => e.status === 'rejected')) throw (fallo as PromiseRejectedResult).reason;
}

/** Aviso al alumno: respondimos su consulta y, si se cerró, que el chat ya no recibe mensajes. */
export async function avisarAlumno(t: DatosTicket, texto: string | null, cerrada: boolean) {
  const sitio = await urlDelSitio();
  const nombre = primerNombre(t.nombre);
  const parrafos = texto
    ? [`${nombre ? `${esc(nombre)}, r` : 'R'}espondimos tu consulta <strong>#${t.numero} · ${esc(t.asunto)}</strong>:`, cita(texto)]
    : [`${nombre ? `${esc(nombre)}, c` : 'C'}erramos tu consulta <strong>#${t.numero} · ${esc(t.asunto)}</strong>.`];
  parrafos.push(cerrada
    ? '<strong>¿Cómo estuvo la atención?</strong> Cuéntanos en menos de un minuto y dinos qué podemos mejorar.'
    : 'Para contestar, entra a la conversación en tu portal (si respondes a este correo, no nos llega).');
  await enviarCorreo({ para: t.correo, ...correoGenerico({
    sitio,
    asunto: texto ? `Respondimos tu consulta #${t.numero}: ${t.asunto}` : `Cerramos tu consulta #${t.numero}: ${t.asunto}`,
    previa: texto ? 'Tienes una respuesta del equipo de soporte.' : 'Tu consulta de soporte quedó cerrada.',
    etiqueta: 'Soporte técnico',
    titulo: texto ? 'Tienes una respuesta' : 'Consulta cerrada',
    parrafos,
    boton: cerrada
      ? { texto: 'Calificar la atención', enlace: `${sitio}/portal/soporte/${t.id}?encuesta=1` }
      : { texto: 'Ver la conversación', enlace: `${sitio}/portal/soporte/${t.id}` },
    nota: cerrada
      ? 'La consulta quedó cerrada y la conversación sigue en tu portal. Si necesitas algo más, abre una consulta nueva desde Soporte.'
      : 'Te escribimos porque abriste una consulta en el soporte de la Academia Diana Gamboa.',
  }) });
}

/** Aviso al alumno: recibió saldo a favor. */
export async function avisarSaldo({ correo, nombre, monto, saldo, motivo }: { correo: string; nombre: string; monto: number; saldo: number; motivo: string }) {
  const sitio = await urlDelSitio();
  const n = primerNombre(nombre);
  await enviarCorreo({ para: correo, ...correoGenerico({
    sitio,
    asunto: `Tienes ${precioTexto(monto)} de saldo a favor`,
    previa: 'Puedes usarlo en tu próxima compra.',
    etiqueta: 'Saldo a favor',
    titulo: `${n ? `${n}, t` : 'T'}ienes saldo a favor`,
    parrafos: [
      `Te dimos <strong>${precioTexto(monto)}</strong> de saldo a favor: ${esc(motivo.replace(/[.\s]+$/, ''))}.`,
      `Puedes usarlo al pagar clases privadas, talleres o eventos: al pagar, marca «Usar mi saldo a favor». Tu saldo ahora es de <strong>${precioTexto(saldo)}</strong> y lo puedes ver en «Mi cuenta».`,
    ],
    boton: { texto: 'Ver mi saldo', enlace: `${sitio}/portal/cuenta#saldo` },
  }) });
}
