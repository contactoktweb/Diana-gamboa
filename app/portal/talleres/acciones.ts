'use server';

import { revalidatePath } from 'next/cache';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { urlDelSitio } from '@/lib/sitio';
import { esId, faltaMigracion } from '@/lib/bd';
import { precioTexto } from '@/lib/eventos/formato';
import { reintegrarCredito, usarCredito } from '@/lib/creditos';
import { avisarCompraTaller, precioTaller, procesarCompraTaller, type Taller } from '@/lib/talleres';

type Resultado = { ok: true; url: string } | { ok: true; aviso: string; estado: 'pagada' } | { ok: false; error: string };

/** Minutos que dura abierta la página de pago (Stripe exige al menos 30). */
const MINUTOS_PAGO = 30;

/**
 * Compra de un taller grabado. Aplica el descuento de miembro y, si el alumno lo eligió, su saldo a favor;
 * si queda algo por pagar, abre la página de pago de Stripe.
 */
export async function comprarTaller(tallerId: string, usarSaldo = true): Promise<Resultado> {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return { ok: false, error: 'Inicia sesión de nuevo para comprar el taller.' };
  if (!esId(tallerId)) return { ok: false, error: 'Taller no válido.' };
  const { data: taller } = await admin.from('talleres').select('*').eq('id', tallerId).eq('visible', true).maybeSingle<Taller>();
  if (!taller) return { ok: false, error: 'Este taller ya no está disponible.' };
  if (taller.acceso !== 'venta') return { ok: false, error: taller.acceso === 'gratis' ? 'Este taller es gratis: ya lo puedes ver.' : 'Este taller es solo para miembros.' };

  const { data: ya } = await admin.from('compras_talleres').select('id').eq('taller_id', taller.id).eq('usuario_id', sesion.id).eq('estado', 'pagada').limit(1);
  if (ya?.length) return { ok: false, error: 'Ya tienes este taller.' };
  const s = stripe();
  const precio = await precioTaller(taller, sesion.id, usarSaldo !== false);
  if (precio.aPagar > 0 && !s) return { ok: false, error: 'Los pagos con tarjeta todavía no están activos. Escríbenos desde Soporte.' };

  // Un intento de pago anterior que quedó abierto se cierra (para no pagar dos veces) y su saldo vuelve.
  if (s && (await liberarIntentosPrevios(admin, s, taller.id, sesion.id)) === 'pagada') {
    revalidatePath(`/portal/talleres/${taller.slug}`);
    return { ok: true, aviso: 'Tu pago anterior ya estaba aprobado: ya tienes el taller.', estado: 'pagada' };
  }

  const nombre = sesion.perfil?.nombre || sesion.correo.split('@')[0];
  const { data: compra, error } = await admin.from('compras_talleres')
    .insert({ taller_id: taller.id, usuario_id: sesion.id, correo: sesion.correo.toLowerCase(), nombre, estado: 'pendiente', monto_centavos: precio.precio })
    .select('id').single();
  if (error || !compra) return { ok: false, error: faltaMigracion(error) ? 'Esta sección aún no está activa.' : 'No se pudo iniciar la compra. Inténtalo de nuevo.' };
  const id = compra.id as string;
  const referencia = `compra:${id}`;
  const usado = precio.credito > 0 ? await usarCredito(sesion.id, precio.credito, `Taller: ${taller.titulo}`, referencia) : 0;
  const aPagar = precio.precio - usado;
  const cancelar = async () => {
    await admin.from('compras_talleres').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() }).eq('id', id);
    if (usado) await reintegrarCredito(referencia, 'Compra no completada');
  };
  if (aPagar > 0 && aPagar < 50) { await cancelar(); return { ok: false, error: 'Tu saldo a favor cambió mientras tanto. Inténtalo de nuevo.' }; }
  await admin.from('compras_talleres').update({ monto_centavos: aPagar, credito_centavos: usado }).eq('id', id);

  // El saldo a favor (o el descuento) cubre todo: la compra queda confirmada sin pasar por Stripe.
  if (aPagar === 0) {
    const { data: ok, error: e2 } = await admin.rpc('confirmar_compra_taller', { p_compra: id, p_session: null, p_pago: null, p_monto: 0 });
    if (e2 || !ok) { await cancelar(); return { ok: false, error: 'No se pudo completar la compra. Inténtalo de nuevo.' }; }
    await avisarCompraTaller(id).catch(() => null);
    revalidatePath(`/portal/talleres/${taller.slug}`);
    return { ok: true, aviso: usado ? 'Listo: usamos tu saldo a favor y ya tienes el taller.' : 'Listo, ya tienes el taller.', estado: 'pagada' };
  }

  const sitio = await urlDelSitio();
  const volver = `${sitio}/portal/talleres/${taller.slug}`;
  const notas = [precio.descuento ? `Precio de miembro (${precio.descuento} % de descuento)` : '', usado ? `Saldo a favor usado: ${precioTexto(usado)}` : ''].filter(Boolean).join(' · ');
  try {
    const pago = await s!.checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      customer_email: sesion.correo,
      client_reference_id: id,
      line_items: [{
        quantity: 1,
        price_data: { currency: 'usd', unit_amount: aPagar, product_data: { name: `Taller grabado: ${taller.titulo}`, ...(notas ? { description: notas } : {}) } },
      }],
      metadata: { compra_taller: id, taller: taller.id, usuario: sesion.id, ...(usado ? { credito: String(usado) } : {}) },
      payment_intent_data: { metadata: { compra_taller: id, taller: taller.id }, description: `Taller grabado: ${taller.titulo}` },
      expires_at: Math.floor(Date.now() / 1000) + MINUTOS_PAGO * 60 + 60,
      success_url: `${volver}?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${volver}?pago=cancelado`,
    });
    await admin.from('compras_talleres').update({ stripe_session_id: pago.id }).eq('id', id);
    return { ok: true, url: pago.url! };
  } catch (e) {
    await cancelar();
    console.error('Stripe no creó la página de pago del taller', e);
    return { ok: false, error: 'No se pudo abrir la página de pago. Inténtalo de nuevo en unos minutos.' };
  }
}

/** Cierra páginas de pago anteriores de este taller y devuelve su saldo; confirma una que sí se pagó. */
async function liberarIntentosPrevios(admin: SupabaseClient, s: Stripe, tallerId: string, usuarioId: string): Promise<'pagada' | null> {
  const { data: previos } = await admin.from('compras_talleres').select('id, stripe_session_id').eq('taller_id', tallerId).eq('usuario_id', usuarioId).eq('estado', 'pendiente');
  for (const p of previos ?? []) {
    if (p.stripe_session_id) {
      try {
        const anterior = await s.checkout.sessions.retrieve(p.stripe_session_id as string);
        if (anterior.status === 'complete' && anterior.payment_status === 'paid') { await procesarCompraTaller(anterior.id); return 'pagada'; }
        if (anterior.status === 'open') await s.checkout.sessions.expire(anterior.id);
      } catch (e) { console.error('No se pudo cerrar el intento de pago anterior del taller', e); }
    }
    await admin.from('compras_talleres').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() }).eq('id', p.id).eq('estado', 'pendiente');
    await reintegrarCredito(`compra:${p.id as string}`, 'Intento de pago reemplazado');
  }
  return null;
}
