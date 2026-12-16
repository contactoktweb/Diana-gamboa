import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';

/*
 * Enlace de pago de Stripe (buy.stripe.com/…) de un evento: el que se comparte por WhatsApp o redes.
 * Ese pago no pasa por la web, así que la web no puede frenar a quien llega cuando ya no hay cupos.
 * Por eso, cuando el evento se llena (o se cierran las inscripciones), el enlace se desactiva en Stripe
 * y muestra un mensaje; si se vuelve a abrir espacio (más cupos o un reembolso), se reactiva solo.
 * Solo se reactiva un enlace que se desactivó por esta razón: si Diana lo apagó a mano, se respeta.
 */

const MARCA = 'cerrado_por_cupos';
const MENSAJE_LLENO = 'Los cupos de este taller ya están llenos. Escríbenos a hola@dianagamboa.com si quieres quedar en la lista de espera.';

/** «https://buy.stripe.com/eVqa…?prefilled_email=…» → «eVqa…». */
export function codigoEnlace(url: string | null | undefined) {
  const codigo = (url ?? '').split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
  return /^[A-Za-z0-9_-]{6,}$/.test(codigo) && /stripe\.com/i.test(url ?? '') ? codigo : '';
}

type EventoEnlace = { id: string; cupos: number; inscripcion_abierta: boolean; visible: boolean; enlace_pago: string | null; privada?: boolean | null; creado_en: string };

/**
 * Deja el enlace de pago del evento activo solo si quedan cupos. Nunca lanza errores.
 * Si varios eventos usan el mismo enlace, manda el más reciente (el mismo que recibe esos pagos).
 * Devuelve 'activo' | 'desactivado' | null (sin enlace o sin Stripe).
 */
export async function sincronizarEnlacePago(eventoId: string): Promise<'activo' | 'desactivado' | null> {
  try {
    const s = stripe();
    const admin = supabaseAdmin();
    if (!s || !admin) return null;
    const { data: evento } = await admin.from('eventos_privados').select('enlace_pago').eq('id', eventoId).maybeSingle();
    const codigo = codigoEnlace(evento?.enlace_pago as string | null);
    if (!codigo) return null;

    const { data: conEnlace } = await admin.from('eventos_privados').select('*')
      .ilike('enlace_pago', `%${codigo.replace(/([\\%_])/g, '\\$1')}%`).order('creado_en', { ascending: false });
    const eventos = (conEnlace as EventoEnlace[] | null) ?? [];
    // Un enlace que también cobra clases 1 a 1 no se toca: allí no aplica el límite de cupos de un taller.
    if (!eventos.length || eventos.some(e => e.privada)) return null;
    const vigente = eventos[0];

    const { count } = await admin.from('inscripciones').select('id', { count: 'exact', head: true })
      .eq('evento_id', vigente.id).in('estado', ['pagada', 'verificacion']);
    const hayCupo = vigente.visible && vigente.inscripcion_abierta && (count ?? 0) < vigente.cupos;

    const enlace = await buscarEnlace(codigo);
    if (!enlace) return null;
    if (!hayCupo && enlace.active) {
      await s.paymentLinks.update(enlace.id, { active: false, inactive_message: MENSAJE_LLENO, metadata: { [MARCA]: 'si' } });
      console.info(`Enlace de pago ${codigo} desactivado: evento ${vigente.id} sin cupos (${count}/${vigente.cupos}).`);
      return 'desactivado';
    }
    if (hayCupo && !enlace.active && enlace.metadata?.[MARCA] === 'si') {
      await s.paymentLinks.update(enlace.id, { active: true, metadata: { [MARCA]: '' } });
      console.info(`Enlace de pago ${codigo} reactivado: evento ${vigente.id} con cupos (${count}/${vigente.cupos}).`);
      return 'activo';
    }
    return enlace.active ? 'activo' : 'desactivado';
  } catch (e) {
    console.error('No se pudo revisar el enlace de pago de Stripe', e);
    return null;
  }
}

/** Revisa los enlaces de todos los eventos con enlace de pago (revisión diaria). */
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
