import 'server-only';
import { adminActivo } from '@/lib/supabase/admin';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';

const RESEND_API_KEY = process.env.RESEND_API_KEY ?? '';
/** Remitente verificado en Resend, por ejemplo «Academia Diana Gamboa <hola@dianagamboa.com>». */
export const REMITENTE = process.env.CORREO_REMITENTE || 'Academia Diana Gamboa <hola@dianagamboa.com>';

/**
 * A dónde llegan las respuestas. dianagamboa.com no recibe correos (no tiene MX),
 * así que, mientras no se configure un buzón, las respuestas van al correo de Diana.
 * Se puede cambiar con la variable CORREO_RESPUESTA.
 */
export const RESPONDER_A = process.env.CORREO_RESPUESTA || CORREO_ADMINISTRADORA;

/** Correo de un envío. «masivo» marca los avisos a muchos alumnos (llevan «Darse de baja»). */
export interface Correo { para: string; asunto: string; html: string; texto: string; masivo?: boolean }

/**
 * Cuerpo para la API de Resend. Añade «Responder a» y, en los avisos masivos, el encabezado
 * List-Unsubscribe: Gmail y Outlook lo exigen para no mandar esos correos a spam y muestran
 * un enlace «Cancelar suscripción» en vez de que la persona pulse «Es spam».
 */
function cuerpo({ para, asunto, html, texto, masivo }: Correo) {
  return {
    from: REMITENTE, to: [para], reply_to: RESPONDER_A, subject: asunto, html, text: texto,
    ...(masivo ? { headers: { 'List-Unsubscribe': `<mailto:${RESPONDER_A}?subject=${encodeURIComponent('Darme de baja de los avisos')}>` } } : {}),
  };
}

/** La web envía sus propios correos cuando Resend y la clave secreta de Supabase están configurados. */
export const envioPropio = Boolean(RESEND_API_KEY) && adminActivo;

export async function enviarCorreo(correo: Correo) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo(correo)),
  });
  if (!r.ok) {
    const detalle = await r.text().catch(() => '');
    console.error('Resend rechazó el correo', r.status, detalle);
    throw new Error('No se pudo enviar el correo. Inténtalo de nuevo en unos minutos.');
  }
}

/**
 * Envío en lote (hasta 100 correos por petición) con la API «batch» de Resend:
 * evita el límite de peticiones por segundo al escribir a muchas personas a la vez.
 * Devuelve cuántos se enviaron; si un lote falla, lo informa sin detener los demás.
 * Con «claveUnica», Resend no repite el mismo lote si se pide otra vez en 24 horas.
 */
export async function enviarCorreosLote(correos: Correo[], claveUnica?: string) {
  let enviados = 0;
  const fallidos: string[] = [];
  let detalle = '';
  for (let i = 0; i < correos.length; i += 100) {
    if (i) await new Promise(r => setTimeout(r, 600)); // Resend admite pocas peticiones por segundo.
    const lote = correos.slice(i, i + 100);
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(claveUnica ? { 'Idempotency-Key': `${claveUnica}-${i / 100}` } : {}) },
      body: JSON.stringify(lote.map(cuerpo)),
    }).catch(e => { console.error('Resend no respondió', e); detalle ||= 'Resend no respondió (conexión).'; return null; });
    if (r?.ok) enviados += lote.length;
    else {
      if (r) {
        const texto = await r.text().catch(() => '');
        console.error('Resend rechazó el lote', r.status, texto);
        let motivo = texto;
        try { motivo = (JSON.parse(texto) as { message?: string }).message ?? texto; } catch { /* texto plano */ }
        detalle ||= `Resend respondió ${r.status}: ${motivo.slice(0, 200)}`;
      }
      fallidos.push(...lote.map(c => c.para));
    }
  }
  return { enviados, fallidos, detalle };
}
