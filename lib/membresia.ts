import 'server-only';
import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';

export interface Membresia {
  id: string; usuario_id: string; correo: string; nombre: string;
  estado: 'pendiente' | 'activa' | 'cancelada' | 'vencida';
  origen: 'stripe' | 'manual' | 'youtube';
  vence_en: string | null; cancelar_al_final: boolean;
  stripe_cliente_id: string | null; stripe_suscripcion_id: string | null;
  nota: string; creado_en: string; actualizado_en: string;
}

/** ¿La membresía da acceso hoy? */
export const vigente = (m: Pick<Membresia, 'estado' | 'vence_en'> | null | undefined) =>
  Boolean(m && m.estado === 'activa' && (!m.vence_en || Date.parse(m.vence_en) > Date.now()));

/** Precio con el % de descuento de miembro (mínimo US$0.50 si no queda gratis, por Stripe). */
export function conDescuento(precio: number, porcentaje: number) {
  if (precio <= 0 || porcentaje <= 0) return precio;
  const final = Math.round((precio * (100 - Math.min(100, porcentaje))) / 100);
  return final <= 0 ? 0 : Math.max(final, 50);
}

/** Estado de Stripe → estado de la membresía. Con un pago atrasado se mantiene mientras Stripe reintenta el cobro. */
function estadoDeStripe(s: Stripe.Subscription.Status): Membresia['estado'] {
  if (s === 'active' || s === 'trialing' || s === 'past_due') return 'activa';
  if (s === 'incomplete') return 'pendiente';
  if (s === 'incomplete_expired') return 'vencida';
  return 'cancelada';
}

/** Copia a la base de datos el estado de una suscripción de Stripe. */
export async function guardarSuscripcion(sub: Stripe.Subscription, datos?: { usuarioId?: string; correo?: string; nombre?: string }) {
  const admin = supabaseAdmin();
  if (!admin) return;
  const usuarioId = datos?.usuarioId || sub.metadata?.usuario;
  const finPeriodo = sub.items.data[0]?.current_period_end ?? null;
  const fila = {
    estado: estadoDeStripe(sub.status),
    origen: 'stripe' as const,
    vence_en: finPeriodo ? new Date(finPeriodo * 1000).toISOString() : null,
    cancelar_al_final: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    stripe_cliente_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
    stripe_suscripcion_id: sub.id,
    actualizado_en: new Date().toISOString(),
  };
  const { data: previa } = await admin.from('membresias').select('id').eq('stripe_suscripcion_id', sub.id).maybeSingle();
  if (previa) { await admin.from('membresias').update(fila).eq('id', previa.id); return; }
  if (!usuarioId) return;
  // Una fila por alumno: si ya tenía una (manual, de YouTube o vencida), se reemplaza por la de Stripe.
  const { error } = await admin.from('membresias').upsert({ usuario_id: usuarioId, correo: (datos?.correo ?? '').toLowerCase(), nombre: datos?.nombre ?? '', ...fila }, { onConflict: 'usuario_id' });
  if (error) throw new Error('No se pudo guardar la membresía: ' + error.message);
}

/**
 * Pago de la membresía completado en Stripe (al volver de la página de pago o desde el aviso de Stripe).
 * Con «avisar», manda la bienvenida al alumno y el aviso a la administración (solo desde el aviso de Stripe,
 * que llega una vez por compra).
 */
export async function procesarSuscripcion(sessionId: string, avisar = false) {
  const s = stripe();
  if (!s) return { activa: false };
  const sesion = await s.checkout.sessions.retrieve(sessionId);
  if (sesion.mode !== 'subscription' || !sesion.subscription) return { activa: false };
  const sub = await s.subscriptions.retrieve(typeof sesion.subscription === 'string' ? sesion.subscription : sesion.subscription.id);
  const usuarioId = sesion.metadata?.usuario || sub.metadata?.usuario;
  const correo = sesion.customer_details?.email ?? sesion.customer_email ?? '';
  const nombre = sesion.metadata?.nombre ?? sesion.customer_details?.name ?? '';
  await guardarSuscripcion(sub, { usuarioId, correo, nombre });
  const activa = estadoDeStripe(sub.status) === 'activa';
  if (avisar && activa) {
    const sitio = await urlDelSitio();
    const envios = [
      enviarCorreo({ para: CORREO_ADMINISTRADORA, ...correoGenerico({
        sitio, asunto: 'Nuevo miembro', previa: `${nombre || correo} se hizo miembro.`, etiqueta: 'Membresía', titulo: 'Tienes un nuevo miembro',
        parrafos: [`<strong>${esc(nombre || 'Un alumno')}</strong> (${esc(correo)}) activó la membresía con tarjeta.`],
        boton: { texto: 'Ver los miembros', enlace: `${sitio}/admin/membresia` },
      }) }),
    ];
    if (correo) envios.push(enviarCorreo({ para: correo, ...correoGenerico({
      sitio, asunto: '¡Bienvenido a la membresía!', previa: 'Tu membresía ya está activa.', etiqueta: 'Membresía', titulo: '¡Tu membresía está activa!',
      parrafos: ['Gracias por ser parte de la membresía de la academia.', 'Ya tienes acceso al material exclusivo y a tus descuentos. Encuéntralos en tu Portal del Alumno.', 'Puedes cancelar cuando quieras desde «Membresía» en tu portal.'],
      boton: { texto: 'Ir a mi membresía', enlace: `${sitio}/portal/membresia` },
    }) }));
    for (const r of await Promise.allSettled(envios)) if (r.status === 'rejected') console.error('Correo de membresía no enviado:', r.reason);
  }
  return { activa };
}

/**
 * Membresía del alumno (null si no tiene o si la tabla aún no existe).
 * Si una membresía de Stripe aparece vencida, se consulta a Stripe por si la renovación ya se cobró
 * y el aviso todavía no llegó.
 */
export async function membresiaDe(usuarioId: string): Promise<Membresia | null> {
  const admin = supabaseAdmin();
  if (!admin) return null;
  const { data, error } = await admin.from('membresias').select('*').eq('usuario_id', usuarioId).maybeSingle<Membresia>();
  if (error || !data) return null;
  const s = stripe();
  if (s && data.origen === 'stripe' && data.stripe_suscripcion_id && data.estado === 'activa' && data.vence_en && Date.parse(data.vence_en) < Date.now()) {
    try {
      await guardarSuscripcion(await s.subscriptions.retrieve(data.stripe_suscripcion_id));
      const { data: nueva } = await admin.from('membresias').select('*').eq('id', data.id).maybeSingle<Membresia>();
      return nueva ?? data;
    } catch (e) { console.error('No se pudo revisar la suscripción en Stripe', e); }
  }
  return data;
}

/**
 * Cancela de inmediato la suscripción de Stripe de un alumno (al eliminar su cuenta),
 * para que no se le siga cobrando. No hace nada si no tiene una suscripción activa.
 */
export async function cancelarSuscripcionDe(usuarioId: string) {
  const admin = supabaseAdmin();
  if (!admin) return;
  const { data, error } = await admin.from('membresias').select('stripe_suscripcion_id, estado').eq('usuario_id', usuarioId).maybeSingle();
  if (error || !data?.stripe_suscripcion_id || data.estado === 'cancelada' || data.estado === 'vencida') return;
  const s = stripe();
  if (!s) throw new Error('No se pudo cancelar la membresía: Stripe no está conectado.');
  try {
    await s.subscriptions.cancel(data.stripe_suscripcion_id);
  } catch (e) {
    // Si Stripe ya la tenía cancelada, no hay nada más que hacer.
    if (!/No such subscription|canceled/i.test((e as Error).message)) throw e;
  }
  await admin.from('membresias').update({ estado: 'cancelada', cancelar_al_final: false, actualizado_en: new Date().toISOString() }).eq('usuario_id', usuarioId);
}

export async function esMiembro(usuarioId: string) {
  return vigente(await membresiaDe(usuarioId));
}

export const ORIGEN_MEMBRESIA: Record<Membresia['origen'], string> = { stripe: 'Pago con tarjeta (Stripe)', manual: 'Activada a mano', youtube: 'Miembro de YouTube' };
export const ESTADO_MEMBRESIA: Record<Membresia['estado'], string> = { pendiente: 'Pago pendiente', activa: 'Activa', cancelada: 'Cancelada', vencida: 'Vencida' };
