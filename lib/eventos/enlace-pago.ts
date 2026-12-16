import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';

/*
 * Enlace de pago de Stripe (buy.stripe.com/…) de un evento: el que se compartía por WhatsApp o redes.
 * Ese pago no pasa por la web (no respeta los cupos), así que los talleres se pagan solo dentro de la plataforma:
 * todo enlace guardado (eventos, clases 1 a 1 y propuestas de mentoría) se desactiva en Stripe con un mensaje que manda a la web.
 * Los pagos que ya se hicieron por enlace siguen quedando inscritos (lib/pagos/conciliar.ts).
 */

const MENSAJE = 'Este enlace ya no recibe pagos. Paga dentro de la academia en www.dianagamboa.com.';

/** «https://buy.stripe.com/eVqa…?prefilled_email=…» → «eVqa…». */
export function codigoEnlace(url: string | null | undefined) {
  const codigo = (url ?? '').split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
  return /^[A-Za-z0-9_-]{6,}$/.test(codigo) && /stripe\.com/i.test(url ?? '') ? codigo : '';
}

/** Desactiva en Stripe el enlace de pago del evento (si tiene). Nunca lanza errores. */
export async function sincronizarEnlacePago(eventoId: string): Promise<'desactivado' | null> {
  const admin = supabaseAdmin();
  if (!admin) return null;
  const { data: evento } = await admin.from('eventos_privados').select('enlace_pago').eq('id', eventoId).maybeSingle();
  return desactivarEnlace(evento?.enlace_pago as string | null);
}

/** Desactiva el enlace de pago de Stripe con esa dirección. Nunca lanza errores. */
async function desactivarEnlace(url: string | null | undefined): Promise<'desactivado' | null> {
  try {
    const s = stripe();
    const codigo = codigoEnlace(url);
    if (!s || !codigo) return null;
    const enlace = await buscarEnlace(codigo);
    if (!enlace) return null;
    if (enlace.active) {
      await s.paymentLinks.update(enlace.id, { active: false, inactive_message: MENSAJE });
      console.info(`Enlace de pago ${codigo} desactivado: solo se paga dentro de la plataforma.`);
    }
    return 'desactivado';
  } catch (e) {
    console.error('No se pudo desactivar el enlace de pago de Stripe', e);
    return null;
  }
}

/** Desactiva los enlaces de pago guardados en eventos, clases 1 a 1 y propuestas de mentoría (revisión diaria). */
export async function sincronizarEnlacesPago() {
  const admin = supabaseAdmin();
  if (!admin || !stripe()) return 0;
  const [{ data: eventos }, { data: propuestas }] = await Promise.all([
    admin.from('eventos_privados').select('enlace_pago').neq('enlace_pago', ''),
    admin.from('mentoria_propuestas').select('enlace_pago').neq('enlace_pago', ''),
  ]);
  const codigos = new Map<string, string>();
  for (const f of [...(eventos ?? []), ...(propuestas ?? [])]) {
    const codigo = codigoEnlace(f.enlace_pago as string | null);
    if (codigo && !codigos.has(codigo)) codigos.set(codigo, f.enlace_pago as string);
  }
  let n = 0;
  for (const url of codigos.values()) if (await desactivarEnlace(url)) n++;
  return n;
}

const cache = new Map<string, string>();

/** El enlace de pago de Stripe con ese código (busca entre los enlaces de la cuenta). */
async function buscarEnlace(codigo: string) {
  const s = stripe();
  if (!s) return null;
  const id = cache.get(codigo);
  if (id) return s.paymentLinks.retrieve(id);
  for await (const enlace of s.paymentLinks.list({ limit: 100 })) {
    if (codigoEnlace(enlace.url) === codigo) {
      cache.set(codigo, enlace.id);
      return enlace;
    }
  }
  return null;
}
