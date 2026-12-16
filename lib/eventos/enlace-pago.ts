import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';

/*
 * Enlace de pago de Stripe (buy.stripe.com/…) de un evento: el que se compartía por WhatsApp o redes.
 * Ese pago no pasa por la web (no respeta los cupos), así que los talleres se pagan solo dentro de la plataforma:
 * el enlace de cada evento se desactiva en Stripe y muestra un mensaje que manda a la web.
 * Los pagos que ya se hicieron por enlace siguen quedando inscritos (lib/pagos/conciliar.ts).
 */

const MENSAJE = 'Este enlace ya no recibe pagos. Inscríbete y paga tu cupo en www.dianagamboa.com, en la sección Eventos.';

/** «https://buy.stripe.com/eVqa…?prefilled_email=…» → «eVqa…». */
export function codigoEnlace(url: string | null | undefined) {
  const codigo = (url ?? '').split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
  return /^[A-Za-z0-9_-]{6,}$/.test(codigo) && /stripe\.com/i.test(url ?? '') ? codigo : '';
}

type EventoEnlace = { id: string; enlace_pago: string | null; privada?: boolean | null };

/**
 * Desactiva en Stripe el enlace de pago del evento (si tiene). Nunca lanza errores.
 * Devuelve 'desactivado' | null (sin enlace, sin Stripe o enlace de clases 1 a 1).
 */
export async function sincronizarEnlacePago(eventoId: string): Promise<'desactivado' | null> {
  try {
    const s = stripe();
    const admin = supabaseAdmin();
    if (!s || !admin) return null;
    const { data: evento } = await admin.from('eventos_privados').select('enlace_pago').eq('id', eventoId).maybeSingle();
    const codigo = codigoEnlace(evento?.enlace_pago as string | null);
    if (!codigo) return null;

    const { data: conEnlace } = await admin.from('eventos_privados').select('*')
      .ilike('enlace_pago', `%${codigo.replace(/([\\%_])/g, '\\$1')}%`);
    const eventos = (conEnlace as EventoEnlace[] | null) ?? [];
    // Un enlace que también cobra clases 1 a 1 no se toca: esas se siguen pagando por enlace.
    if (!eventos.length || eventos.some(e => e.privada)) return null;

    const enlace = await buscarEnlace(codigo);
    if (!enlace) return null;
    if (enlace.active) {
      await s.paymentLinks.update(enlace.id, { active: false, inactive_message: MENSAJE });
      console.info(`Enlace de pago ${codigo} desactivado: los eventos se pagan solo en la plataforma.`);
    }
    return 'desactivado';
  } catch (e) {
    console.error('No se pudo desactivar el enlace de pago de Stripe', e);
    return null;
  }
}

/** Desactiva los enlaces de todos los eventos con enlace de pago (revisión diaria). */
export async function sincronizarEnlacesPago() {
  const admin = supabaseAdmin();
  if (!admin || !stripe()) return 0;
  const { data } = await admin.from('eventos_privados').select('id, enlace_pago').neq('enlace_pago', '').order('creado_en', { ascending: false });
  const vistos = new Set<string>();
  let n = 0;
  for (const e of data ?? []) {
    const codigo = codigoEnlace(e.enlace_pago as string | null);
    if (!codigo || vistos.has(codigo)) continue;
    vistos.add(codigo);
    if (await sincronizarEnlacePago(e.id as string)) n++;
  }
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
