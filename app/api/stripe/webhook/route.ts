import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe, WEBHOOK_SECRETO } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { avisarPagoSinAsignar, conciliarSesion } from '@/lib/pagos/conciliar';
import { guardarSuscripcion, procesarSuscripcion } from '@/lib/membresia';
import { reintegrarCredito } from '@/lib/creditos';
import { sincronizarEnlacePago } from '@/lib/eventos/enlace-pago';

export const dynamic = 'force-dynamic';

/*
 * Avisos de Stripe. En Stripe → Developers → Webhooks se crea un destino con la dirección
 * https://TU-DOMINIO/api/stripe/webhook y estos eventos:
 * checkout.session.completed, checkout.session.async_payment_succeeded,
 * checkout.session.expired, charge.refunded,
 * customer.subscription.updated y customer.subscription.deleted (membresía).
 */
export async function POST(req: Request) {
  const s = stripe();
  const admin = supabaseAdmin();
  if (!s || !admin || !WEBHOOK_SECRETO) return NextResponse.json({ error: 'Stripe no está configurado.' }, { status: 503 });

  let evento: Stripe.Event;
  try {
    evento = s.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature') ?? '', WEBHOOK_SECRETO);
  } catch {
    return NextResponse.json({ error: 'Firma no válida.' }, { status: 400 });
  }

  try {
    switch (evento.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const sesion = evento.data.object;
        // Membresía (suscripción mensual o anual), taller grabado o cupo de un evento (también pagos por enlace de Stripe).
        if (sesion.mode === 'subscription') { await procesarSuscripcion(sesion.id, evento.type === 'checkout.session.completed'); break; }
        const r = await conciliarSesion(await stripeSesion(s, sesion.id));
        console.log('Pago de Stripe', evento.type, sesion.id, r.resultado, r.detalle ?? '');
        // Un cobro real que no se pudo unir a nada: se avisa a la administración para inscribir a mano.
        if (r.resultado === 'sin_asignar') await avisarPagoSinAsignar(sesion, r.detalle);
        break;
      }
      case 'checkout.session.expired': {
        // Nadie pagó a tiempo: el cupo apartado se libera y el saldo a favor que se iba a usar vuelve.
        const sesion = evento.data.object;
        const ahora = new Date().toISOString();
        if (sesion.metadata?.compra_taller) {
          const { data } = await admin.from('compras_talleres').update({ estado: 'cancelada', actualizado_en: ahora }).eq('stripe_session_id', sesion.id).eq('estado', 'pendiente').select('id');
          if (data?.length) await reintegrarCredito(`compra:${sesion.metadata.compra_taller}`, 'Pago no completado a tiempo');
        } else {
          const { data } = await admin.from('inscripciones').update({ estado: 'cancelada', actualizado_en: ahora })
            .eq('stripe_session_id', sesion.id).eq('estado', 'pendiente').select('id');
          if (data?.length && sesion.metadata?.inscripcion) await reintegrarCredito(`insc:${sesion.metadata.inscripcion}`, 'Pago no completado a tiempo');
        }
        break;
      }
      case 'charge.refunded': {
        // Reembolso total hecho desde Stripe: se retira el acceso (y en los eventos se libera el cupo).
        const cargo = evento.data.object;
        const pago = typeof cargo.payment_intent === 'string' ? cargo.payment_intent : cargo.payment_intent?.id;
        if (pago && cargo.refunded) {
          const ahora = new Date().toISOString();
          const { data: liberadas } = await admin.from('inscripciones').update({ estado: 'reembolsada', actualizado_en: ahora }).eq('stripe_pago_id', pago).eq('estado', 'pagada').select('evento_id');
          // Con el cupo libre, el enlace de pago del evento vuelve a recibir pagos.
          for (const ev of new Set((liberadas ?? []).map(f => f.evento_id as string))) await sincronizarEnlacePago(ev);
          const { error } = await admin.from('compras_talleres').update({ estado: 'reembolsada', actualizado_en: ahora }).eq('stripe_pago_id', pago).eq('estado', 'pagada');
          if (error && !/does not exist|schema cache/i.test(error.message)) throw error;
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        // Renovaciones, pagos atrasados y cancelaciones de la membresía.
        await guardarSuscripcion(evento.data.object);
        break;
    }
  } catch (e) {
    console.error('Error procesando el aviso de Stripe', evento.type, e);
    // Stripe reintenta el aviso si respondemos con error.
    return NextResponse.json({ error: 'Error interno.' }, { status: 500 });
  }
  return NextResponse.json({ recibido: true });
}

/** La sesión se vuelve a leer en Stripe (el aviso puede venir desactualizado o repetido). */
function stripeSesion(s: Stripe, id: string) {
  return s.checkout.sessions.retrieve(id);
}
