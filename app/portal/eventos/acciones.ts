'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { urlDelSitio } from '@/lib/sitio';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fechaEvento, precioTexto, type Evento } from '@/lib/eventos/formato';
import { avisarInscripcion, procesarSesionPagada } from '@/lib/eventos/pago';
import { sinPrioridad, MENSAJE_PRIORIDAD } from '@/lib/eventos/prioridad';
import { precioEvento } from '@/lib/eventos/precio';
import { reintegrarCredito, usarCredito } from '@/lib/creditos';

type Resultado =
  | { ok: true; url: string }
  | { ok: true; aviso: string; estado?: 'pagada' }
  | { ok: false; error: string; agotado?: boolean };

/** Minutos que el cupo queda apartado mientras la persona paga (Stripe exige al menos 30). */
const MINUTOS_PAGO = 30;

async function datos(eventoId: string) {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin) return null;
  const { data: evento } = await admin.from('eventos_privados').select('*').eq('id', eventoId).eq('visible', true).maybeSingle<Evento>();
  if (!evento) return null;
  // Clase privada 1 a 1: solo la puede tomar la persona para quien se programó.
  if (evento.privada) {
    const { data: clase } = await admin.from('clases_privadas').select('usuario_id, correo').eq('evento_id', evento.id).maybeSingle();
    if (!clase || (clase.usuario_id !== sesion.id && String(clase.correo ?? '').toLowerCase() !== sesion.correo.toLowerCase())) return null;
  }
  const nombre = sesion.perfil?.nombre || sesion.correo.split('@')[0];
  // Grupo con prioridad: mientras no se abra a todos, solo compra la lista de espera.
  const bloqueado = await sinPrioridad(evento, sesion.id, sesion.correo, sesion.perfil?.rol === 'admin');
  return { sesion, admin, evento, nombre, bloqueado };
}

/** Evento gratis: la persona queda inscrita al instante (sin Stripe) y recibe su correo de bienvenida. */
export async function inscribirGratis(eventoId: string): Promise<Resultado> {
  const d = await datos(eventoId);
  if (!d) return { ok: false, error: 'Inicia sesión de nuevo para inscribirte.' };
  const { sesion, admin, evento, nombre, bloqueado } = d;
  if (bloqueado) return { ok: false, error: MENSAJE_PRIORIDAD };
  if (evento.precio_centavos !== 0) return { ok: false, error: 'Este evento no es gratis.' };
  // Aparta el cupo con las mismas reglas que un pago (cupos, inscripción abierta, sin duplicados) y lo confirma al momento.
  const { data, error } = await admin.rpc('reservar_cupo', { p_evento: evento.id, p_usuario: sesion.id, p_nombre: nombre, p_correo: sesion.correo, p_minutos: 30 });
  const r = (data as { resultado: string; inscripcion: string | null }[] | null)?.[0];
  if (error || !r) return { ok: false, error: 'No se pudo completar tu inscripción. Inténtalo de nuevo.' };
  if (r.resultado === 'ya_inscrito') return { ok: false, error: 'Ya estás inscrito en este evento.' };
  if (r.resultado === 'agotado') return { ok: false, agotado: true, error: 'Los cupos se agotaron.' };
  if (r.resultado !== 'ok' || !r.inscripcion) return { ok: false, error: 'Las inscripciones de este evento están cerradas.' };
  const { error: e2 } = await admin.rpc('confirmar_pago', { p_inscripcion: r.inscripcion, p_session: null, p_pago: null, p_monto: 0 });
  if (e2) return { ok: false, error: 'No se pudo completar tu inscripción. Inténtalo de nuevo.' };
  await avisarInscripcion(r.inscripcion, { admin: true, alumno: true }).catch(() => null);
  revalidatePath(`/portal/eventos/${evento.slug}`);
  return { ok: true, aviso: 'Listo, ya tienes tu cupo. Te enviamos un correo con los detalles.' };
}

/**
 * «Reserva tu lugar». Con Stripe activo, aparta el cupo y devuelve la página de pago.
 * Sin Stripe, guarda una preinscripción para enviar después el enlace de pago.
 * «usarSaldo»: el alumno eligió descontar su saldo a favor (si tiene).
 */
export async function iniciarInscripcion(eventoId: string, usarSaldo = true): Promise<Resultado> {
  const d = await datos(eventoId);
  if (!d) return { ok: false, error: 'Inicia sesión de nuevo para inscribirte.' };
  const { sesion, admin, evento, nombre, bloqueado } = d;
  if (bloqueado) return { ok: false, error: MENSAJE_PRIORIDAD };
  const s = stripe();

  if (!s) {
    const { data: actual } = await admin.from('inscripciones').select('estado').eq('evento_id', evento.id).eq('usuario_id', sesion.id).in('estado', ['pagada', 'preinscrita']).maybeSingle();
    if (actual?.estado === 'pagada') return { ok: false, error: 'Ya estás inscrito en este evento.' };
    if (!actual) {
      await admin.from('inscripciones').update({ estado: 'cancelada' }).eq('evento_id', evento.id).eq('usuario_id', sesion.id).eq('estado', 'espera');
      const { error } = await admin.from('inscripciones').insert({ evento_id: evento.id, usuario_id: sesion.id, nombre, correo: sesion.correo, estado: 'preinscrita' });
      if (error) return { ok: false, error: 'No se pudo guardar tu preinscripción. Inténtalo de nuevo.' };
    }
    revalidatePath(`/portal/eventos/${evento.slug}`);
    return { ok: true, aviso: 'Listo, quedaste preinscrito. Te avisaremos por correo en cuanto se habilite el pago.' };
  }

  // Un intento de pago anterior que quedó abierto se cierra (para no pagar dos veces) y su saldo usado se devuelve.
  if ((await liberarIntentosPrevios(admin, s, evento.id, sesion.id)) === 'pagada') {
    revalidatePath(`/portal/eventos/${evento.slug}`);
    return { ok: true, aviso: 'Tu pago anterior ya estaba aprobado: tienes tu cupo.', estado: 'pagada' };
  }

  const { data, error } = await admin.rpc('reservar_cupo', { p_evento: evento.id, p_usuario: sesion.id, p_nombre: nombre, p_correo: sesion.correo, p_minutos: MINUTOS_PAGO + 5 });
  const r = (data as { resultado: string; inscripcion: string | null }[] | null)?.[0];
  if (error || !r) return { ok: false, error: 'No se pudo apartar tu cupo. Inténtalo de nuevo.' };
  if (r.resultado === 'ya_inscrito') return { ok: false, error: 'Ya estás inscrito en este evento.' };
  if (r.resultado === 'agotado') return { ok: false, agotado: true, error: 'Los cupos se agotaron.' };
  if (r.resultado !== 'ok' || !r.inscripcion) return { ok: false, error: 'Las inscripciones de este evento están cerradas.' };
  const inscripcion = r.inscripcion;

  // Precio de miembro (clases privadas) y saldo a favor, si el alumno eligió usarlo.
  const precio = await precioEvento(evento, sesion.id, usarSaldo !== false);
  const referencia = `insc:${inscripcion}`;
  const usado = precio.credito > 0 ? await usarCredito(sesion.id, precio.credito, `Inscripción: ${evento.titulo}`, referencia) : 0;
  const aPagar = precio.precio - usado;
  const cancelar = async () => {
    await admin.from('inscripciones').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() }).eq('id', inscripcion);
    if (usado) await reintegrarCredito(referencia, 'Compra no completada');
  };
  if (aPagar > 0 && aPagar < 50) { await cancelar(); return { ok: false, error: 'Tu saldo a favor cambió mientras tanto. Inténtalo de nuevo.' }; }
  if (aPagar !== evento.precio_centavos || usado) {
    const { error: e } = await admin.from('inscripciones').update({ monto_centavos: aPagar, credito_centavos: usado }).eq('id', inscripcion);
    if (e) await admin.from('inscripciones').update({ monto_centavos: aPagar }).eq('id', inscripcion);
  }

  // El saldo a favor (o el descuento) cubre todo: el cupo queda confirmado sin pasar por Stripe.
  if (aPagar === 0) {
    const { error: e2 } = await admin.rpc('confirmar_pago', { p_inscripcion: inscripcion, p_session: null, p_pago: null, p_monto: 0 });
    if (e2) { await cancelar(); return { ok: false, error: 'No se pudo completar tu inscripción. Inténtalo de nuevo.' }; }
    await avisarInscripcion(inscripcion, { admin: true, alumno: true }).catch(() => null);
    revalidatePath(`/portal/eventos/${evento.slug}`);
    return { ok: true, aviso: usado ? 'Listo: usamos tu saldo a favor y ya tienes tu cupo. Te enviamos un correo con los detalles.' : 'Listo, ya tienes tu cupo. Te enviamos un correo con los detalles.', estado: 'pagada' };
  }

  const sitio = await urlDelSitio();
  const volver = `${sitio}/portal/eventos/${evento.slug}`;
  const notas = [precio.descuento ? `Precio de miembro (${precio.descuento} % de descuento)` : '', usado ? `Saldo a favor usado: ${precioTexto(usado)}` : ''].filter(Boolean).join(' · ');
  try {
    const pago = await s.checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      customer_email: sesion.correo,
      // El teléfono queda en la inscripción (la administración lo ve con enlace a WhatsApp).
      phone_number_collection: { enabled: true },
      client_reference_id: inscripcion,
      line_items: [{
        quantity: 1,
        price_data: { currency: 'usd', unit_amount: aPagar, product_data: { name: evento.titulo, description: [fechaEvento(evento), notas].filter(Boolean).join(' · ') } },
      }],
      metadata: { inscripcion, evento: evento.id, ...(usado ? { credito: String(usado) } : {}) },
      payment_intent_data: { metadata: { inscripcion, evento: evento.id }, description: evento.titulo },
      expires_at: Math.floor(Date.now() / 1000) + MINUTOS_PAGO * 60 + 60,
      success_url: `${volver}?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${volver}?pago=cancelado`,
    });
    await admin.from('inscripciones').update({ stripe_session_id: pago.id }).eq('id', inscripcion);
    return { ok: true, url: pago.url! };
  } catch (e) {
    // Si Stripe falla, el cupo apartado se libera de inmediato (y el saldo usado vuelve).
    await cancelar();
    console.error('Stripe no creó la página de pago', e);
    return { ok: false, error: 'No se pudo abrir la página de pago. Inténtalo de nuevo en unos minutos.' };
  }
}

/**
 * Antes de un nuevo intento de pago: si había una página de pago de Stripe abierta para este evento,
 * se cierra (así no se puede pagar dos veces) y el saldo a favor que se había apartado vuelve.
 * Si ese pago anterior sí se completó y el aviso de Stripe aún no llegaba, se confirma.
 */
async function liberarIntentosPrevios(admin: SupabaseClient, s: Stripe, eventoId: string, usuarioId: string): Promise<'pagada' | null> {
  const { data: previos } = await admin.from('inscripciones').select('id, stripe_session_id').eq('evento_id', eventoId).eq('usuario_id', usuarioId).eq('estado', 'pendiente');
  for (const p of previos ?? []) {
    if (p.stripe_session_id) {
      try {
        const anterior = await s.checkout.sessions.retrieve(p.stripe_session_id as string);
        if (anterior.status === 'complete' && anterior.payment_status === 'paid') { await procesarSesionPagada(anterior.id); return 'pagada'; }
        if (anterior.status === 'open') await s.checkout.sessions.expire(anterior.id);
      } catch (e) { console.error('No se pudo cerrar el intento de pago anterior', e); }
    }
    await reintegrarCredito(`insc:${p.id as string}`, 'Intento de pago reemplazado');
  }
  return null;
}

const TIPOS_COMPROBANTE: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' };

/**
 * Pago por enlace de Stripe (provisional): la persona avisa que ya pagó y puede subir su comprobante.
 * La compra queda «en verificación» (aparta el cupo) hasta que la administración la aprueba.
 */
export async function avisarPagoRealizado(datosFormulario: FormData): Promise<Resultado> {
  const d = await datos(String(datosFormulario.get('evento') ?? ''));
  if (!d) return { ok: false, error: 'Inicia sesión de nuevo.' };
  const { sesion, admin, evento, nombre, bloqueado } = d;
  if (bloqueado) return { ok: false, error: MENSAJE_PRIORIDAD };
  if (!evento.enlace_pago) return { ok: false, error: 'Este evento no tiene enlace de pago.' };
  const telefono = String(datosFormulario.get('telefono') ?? '').trim().slice(0, 30);
  const correoPago = String(datosFormulario.get('correo_pago') ?? '').trim().toLowerCase().slice(0, 200);
  if (!/^\+?[\d\s().-]{7,20}$/.test(telefono)) return { ok: false, error: 'Escribe un teléfono o WhatsApp válido.' };
  if (correoPago && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correoPago)) return { ok: false, error: 'Revisa el correo que usaste en Stripe.' };

  let ruta = '';
  const archivo = datosFormulario.get('comprobante');
  if (archivo instanceof File && archivo.size > 0) {
    const ext = TIPOS_COMPROBANTE[archivo.type];
    if (!ext) return { ok: false, error: 'El comprobante debe ser una imagen (JPG, PNG) o un PDF.' };
    if (archivo.size > 10 * 1024 * 1024) return { ok: false, error: 'El comprobante pesa más de 10 MB.' };
    ruta = `${evento.id}/${sesion.id}-${Date.now()}.${ext}`;
    const { error } = await admin.storage.from('comprobantes').upload(ruta, archivo, { contentType: archivo.type });
    if (error) return { ok: false, error: 'No se pudo subir el comprobante. Inténtalo de nuevo o continúa sin él.' };
  }

  const { data, error } = await admin.rpc('registrar_verificacion', { p_evento: evento.id, p_usuario: sesion.id, p_nombre: nombre, p_correo: sesion.correo, p_comprobante: ruta, p_telefono: telefono, p_correo_pago: correoPago && correoPago !== sesion.correo.toLowerCase() ? correoPago : null });
  const r = (data as { resultado: string; inscripcion: string | null }[] | null)?.[0];
  if (error || !r) return { ok: false, error: 'No se pudo registrar tu pago. Inténtalo de nuevo.' };
  if (r.resultado === 'ya_inscrito') return { ok: false, error: 'Ya tienes tu cupo o tu pago ya está en verificación.' };
  if (r.resultado === 'agotado') return { ok: false, agotado: true, error: 'Los cupos se agotaron. Si ya pagaste, escríbenos a hola@dianagamboa.com y te devolvemos el dinero completo.' };
  if (r.resultado !== 'ok' || !r.inscripcion) return { ok: false, error: 'Las inscripciones de este evento están cerradas.' };

  await avisarInscripcion(r.inscripcion, { admin: true, porVerificar: true });
  revalidatePath(`/portal/eventos/${evento.slug}`);
  return { ok: true, aviso: 'Recibimos tu aviso de pago. Tu cupo queda apartado mientras verificamos la compra; te escribiremos al confirmarla.' };
}

/** Con los cupos agotados: guarda a la persona en la lista de espera. */
export async function unirseListaEspera(eventoId: string): Promise<Resultado> {
  const d = await datos(eventoId);
  if (!d) return { ok: false, error: 'Inicia sesión de nuevo.' };
  const { sesion, admin, evento, nombre } = d;
  const { data: actual } = await admin.from('inscripciones').select('estado').eq('evento_id', evento.id).eq('usuario_id', sesion.id).in('estado', ['pagada', 'verificacion', 'pendiente', 'preinscrita', 'espera']).maybeSingle();
  if (actual?.estado === 'pagada') return { ok: false, error: 'Ya estás inscrito en este evento.' };
  if (!actual) {
    const { error } = await admin.from('inscripciones').insert({ evento_id: evento.id, usuario_id: sesion.id, nombre, correo: sesion.correo, estado: 'espera' });
    if (error) return { ok: false, error: 'No se pudo guardar tu lugar en la lista de espera.' };
  }
  revalidatePath(`/portal/eventos/${evento.slug}`);
  return { ok: true, aviso: 'Estás en la lista de espera. Si se libera un cupo, te escribiremos.' };
}
