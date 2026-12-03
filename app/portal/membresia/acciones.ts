'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { urlDelSitio } from '@/lib/sitio';
import { ajustesMembresia } from '@/lib/ajustes';
import { membresiaDe, vigente } from '@/lib/membresia';

type Resultado = { ok: true; url: string } | { ok: true; aviso: string } | { ok: false; error: string };

/** Abre la página de pago de Stripe para la membresía (se cobra cada mes o cada año). */
export async function suscribirme(): Promise<Resultado> {
  const sesion = await getSesion();
  const s = stripe();
  if (!sesion) return { ok: false, error: 'Inicia sesión de nuevo.' };
  if (!s) return { ok: false, error: 'Los pagos con tarjeta todavía no están activos.' };
  const [ajustes, actual] = await Promise.all([ajustesMembresia(), membresiaDe(sesion.id)]);
  if (!ajustes.activa || ajustes.precio_centavos < 50) return { ok: false, error: 'La membresía no está abierta en este momento.' };
  if (vigente(actual)) return { ok: false, error: 'Ya tienes la membresía activa.' };
  const sitio = await urlDelSitio();
  const nombre = sesion.perfil?.nombre || '';
  try {
    const pago = await s.checkout.sessions.create({
      mode: 'subscription',
      locale: 'es',
      // Si ya fue miembro con tarjeta, se usa el mismo cliente de Stripe (conserva su historial).
      ...(actual?.stripe_cliente_id ? { customer: actual.stripe_cliente_id } : { customer_email: sesion.correo }),
      client_reference_id: sesion.id,
      line_items: [{
        quantity: 1,
        price_data: { currency: 'usd', unit_amount: ajustes.precio_centavos, recurring: { interval: ajustes.intervalo }, product_data: { name: ajustes.nombre } },
      }],
      metadata: { usuario: sesion.id, nombre, membresia: '1' },
      subscription_data: { metadata: { usuario: sesion.id }, description: ajustes.nombre },
      success_url: `${sitio}/portal/membresia?membresia=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${sitio}/portal/membresia`,
    });
    return { ok: true, url: pago.url! };
  } catch (e) {
    console.error('Stripe no creó la página de pago de la membresía', e);
    return { ok: false, error: 'No se pudo abrir la página de pago. Inténtalo de nuevo en unos minutos.' };
  }
}

/** Cancela la renovación (sigue activa hasta el final del periodo pagado) o la reanuda. */
export async function cambiarRenovacion(cancelar: boolean): Promise<Resultado> {
  const sesion = await getSesion();
  const s = stripe();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return { ok: false, error: 'Inicia sesión de nuevo.' };
  const m = await membresiaDe(sesion.id);
  if (!s || !m || m.origen !== 'stripe' || !m.stripe_suscripcion_id || !vigente(m)) return { ok: false, error: 'No tienes una membresía con tarjeta activa.' };
  try {
    await s.subscriptions.update(m.stripe_suscripcion_id, { cancel_at_period_end: cancelar });
  } catch (e) {
    console.error('No se pudo cambiar la renovación', e);
    return { ok: false, error: 'No se pudo hacer el cambio. Inténtalo de nuevo o escríbenos desde Soporte.' };
  }
  await admin.from('membresias').update({ cancelar_al_final: cancelar, actualizado_en: new Date().toISOString() }).eq('id', m.id);
  revalidatePath('/portal/membresia');
  return { ok: true, aviso: cancelar ? 'Listo: tu membresía no se renovará. Sigue activa hasta el final del periodo que ya pagaste.' : 'Listo: tu membresía se renovará normalmente.' };
}

/** Página segura de Stripe para cambiar la tarjeta o ver los recibos. */
export async function portalDePagos(): Promise<Resultado> {
  const sesion = await getSesion();
  const s = stripe();
  if (!sesion || !s) return { ok: false, error: 'Inicia sesión de nuevo.' };
  const m = await membresiaDe(sesion.id);
  if (!m?.stripe_cliente_id) return { ok: false, error: 'No tienes pagos con tarjeta registrados.' };
  try {
    const p = await s.billingPortal.sessions.create({ customer: m.stripe_cliente_id, return_url: `${await urlDelSitio()}/portal/membresia`, locale: 'es' });
    return { ok: true, url: p.url };
  } catch (e) {
    console.error('No se abrió el portal de pagos de Stripe', e);
    return { ok: false, error: 'Esta opción aún no está disponible. Para cambiar tu tarjeta, escríbenos desde Soporte.' };
  }
}
