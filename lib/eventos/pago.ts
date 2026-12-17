import 'server-only';
import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGraciasEvento, correoNuevoCupo } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { fechaEvento, horarioCorreo, precioTexto, type Evento } from './formato';

export type ResultadoPago = {
  pagada: boolean;
  /**
   * inscrita: el pago se acaba de registrar · ya_estaba: ya tenía su cupo · no_pagada: Stripe aún no confirma el cobro
   * reembolsada: el dinero se devolvió · sin_asignar: pago real que no se pudo unir a ningún evento (hay que revisarlo a mano)
   */
  resultado: 'inscrita' | 'ya_estaba' | 'no_pagada' | 'reembolsada' | 'sin_asignar';
  inscripcion?: string;
  /** Compra de taller grabado a la que corresponde el pago. */
  compra?: string;
  detalle?: string;
};

type Fila = { id: string; estado: string; usuario_id: string | null; evento_id: string; correo: string; telefono: string | null };
const COLUMNAS = 'id, estado, usuario_id, evento_id, correo, telefono';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id del cobro (payment intent) de una sesión de Stripe. */
export function idDelPago(sesion: Stripe.Checkout.Session) {
  return typeof sesion.payment_intent === 'string' ? sesion.payment_intent : sesion.payment_intent?.id ?? null;
}

/** Correo con el que se pagó en Stripe (en minúsculas). */
export function correoDelPago(sesion: Stripe.Checkout.Session) {
  return (sesion.customer_details?.email || sesion.customer_email || '').trim().toLowerCase();
}

/** Para buscar un correo sin distinguir mayúsculas (los «_» y «%» se toman literales). */
export function patronCorreo(correo: string) {
  return correo.trim().toLowerCase().replace(/([\\%_])/g, '\\$1');
}

/** Cuenta (perfil) que tiene ese correo, sin distinguir mayúsculas. */
export async function cuentaPorCorreo(correo: string): Promise<{ id: string; nombre: string } | null> {
  const admin = supabaseAdmin();
  if (!admin || !correo) return null;
  const { data } = await admin.from('perfiles').select('id, nombre').ilike('correo', patronCorreo(correo)).limit(1).maybeSingle();
  return data ? { id: data.id as string, nombre: (data.nombre as string) ?? '' } : null;
}

/**
 * Revisa una sesión de pago de Stripe y, si está pagada, deja a la persona inscrita. Pase lo que pase con la
 * inscripción original (cancelada por un segundo intento, cupo vencido, sin metadata, pago por enlace),
 * un cobro real termina en un cupo pagado. Es segura de llamar muchas veces: los correos salen solo la primera.
 * La usan el aviso de Stripe (webhook), la página de regreso del pago, la revisión diaria y la administración.
 */
export async function procesarSesionPagada(sesionOId: string | Stripe.Checkout.Session): Promise<ResultadoPago> {
  const s = stripe();
  const admin = supabaseAdmin();
  if (!s || !admin) return { pagada: false, resultado: 'no_pagada', detalle: 'Stripe no está configurado.' };
  const sesion = typeof sesionOId === 'string' ? await s.checkout.sessions.retrieve(sesionOId) : sesionOId;
  if (sesion.payment_status !== 'paid') return { pagada: false, resultado: 'no_pagada' };

  const pago = idDelPago(sesion);
  const correo = correoDelPago(sesion);
  const telefono = sesion.customer_details?.phone || null;

  // 1. La inscripción que se creó al abrir el pago: por la metadata, la referencia, la sesión o el cobro.
  const posibleId = sesion.metadata?.inscripcion || (UUID.test(sesion.client_reference_id ?? '') && !sesion.metadata?.compra_taller ? sesion.client_reference_id : null);
  let fila: Fila | null = null;
  if (posibleId && UUID.test(posibleId)) fila = (await admin.from('inscripciones').select(COLUMNAS).eq('id', posibleId).maybeSingle<Fila>()).data;
  if (!fila) fila = (await admin.from('inscripciones').select(COLUMNAS).eq('stripe_session_id', sesion.id).maybeSingle<Fila>()).data;
  if (!fila && pago) fila = (await admin.from('inscripciones').select(COLUMNAS).eq('stripe_pago_id', pago).limit(1).maybeSingle<Fila>()).data;

  if (fila) {
    if (fila.estado === 'reembolsada') return { pagada: false, resultado: 'reembolsada', inscripcion: fila.id };
    let nueva = false;
    if (fila.estado !== 'pagada') {
      const { data, error } = await admin.rpc('confirmar_pago', { p_inscripcion: fila.id, p_session: sesion.id, p_pago: pago, p_monto: sesion.amount_total });
      if (error) throw new Error('No se pudo registrar el pago: ' + error.message);
      nueva = Boolean(data);
    }
    await completarInscripcion(fila, correo, telefono);
    if (nueva) await avisarInscripcion(fila.id, { admin: true, alumno: true });
    return { pagada: true, resultado: nueva ? 'inscrita' : 'ya_estaba', inscripcion: fila.id };
  }

  // 2. No hay inscripción guardada (pago por enlace de Stripe, o se perdió): se crea con el evento y el correo del pago.
  const eventoId = (sesion.metadata?.evento && UUID.test(sesion.metadata.evento) ? sesion.metadata.evento : null) ?? (await eventoDelEnlace(sesion));
  if (!eventoId) return { pagada: true, resultado: 'sin_asignar', detalle: sesion.payment_link ? 'Pago con enlace de Stripe: el enlace no está en ningún evento que existiera en esa fecha.' : 'El pago no dice a qué evento corresponde.' };
  if (!correo) return { pagada: true, resultado: 'sin_asignar', detalle: 'El pago no trae correo.' };
  if (pago && (await fueReembolsado(s, pago))) return { pagada: false, resultado: 'reembolsada' };
  return asignarCupoPagado({ eventoId, correo, nombre: sesion.customer_details?.name ?? '', telefono, sesionId: sesion.id, pago, monto: sesion.amount_total,
    // La fecha real del pago en Stripe (no la hora en que se registró), para que la administración no confunda un pago viejo con uno nuevo.
    pagadoEn: new Date(sesion.created * 1000).toISOString() });
}

/** Une la inscripción a la cuenta del alumno (si se pagó sin cuenta enlazada), guarda su teléfono y quita duplicados. */
async function completarInscripcion(fila: Fila, correoPago: string, telefono: string | null) {
  const admin = supabaseAdmin();
  if (!admin) return;
  const cambios: Record<string, unknown> = {};
  let usuario = fila.usuario_id;
  if (!usuario) {
    usuario = (await cuentaPorCorreo(fila.correo || correoPago))?.id ?? (correoPago ? (await cuentaPorCorreo(correoPago))?.id ?? null : null);
    if (usuario) cambios.usuario_id = usuario;
  }
  if (telefono && !fila.telefono) cambios.telefono = telefono;
  if (Object.keys(cambios).length) await admin.from('inscripciones').update({ ...cambios, actualizado_en: new Date().toISOString() }).eq('id', fila.id);
  // Un intento de pago, preinscripción o lista de espera que quedó abierto en el mismo evento ya no hace falta.
  if (usuario) await admin.from('inscripciones').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() })
    .eq('evento_id', fila.evento_id).eq('usuario_id', usuario).neq('id', fila.id).in('estado', ['pendiente', 'preinscrita', 'espera']);
}

/** Pago hecho con un enlace de pago de Stripe (buy.stripe.com/…): busca el evento que tiene ese enlace. */
async function eventoDelEnlace(sesion: Stripe.Checkout.Session): Promise<string | null> {
  const s = stripe();
  const admin = supabaseAdmin();
  const enlaceId = typeof sesion.payment_link === 'string' ? sesion.payment_link : sesion.payment_link?.id;
  if (!s || !admin || !enlaceId) return null;
  try {
    const enlace = await s.paymentLinks.retrieve(enlaceId);
    const codigo = enlace.url.split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '';
    if (codigo.length < 6) return null;
    // Un mismo enlace se puede reutilizar en varios grupos: solo cuenta un evento que ya existía cuando se pagó
    // (si no, un pago viejo terminaría en el grupo nuevo). Sin evento seguro, el pago queda para revisar a mano.
    const pagadoEn = new Date(sesion.created * 1000).toISOString();
    const { data } = await admin.from('eventos_privados').select('id').ilike('enlace_pago', `%${codigo.replace(/([\\%_])/g, '\\$1')}%`)
      .lte('creado_en', pagadoEn).order('creado_en', { ascending: false }).limit(1).maybeSingle();
    return (data?.id as string) ?? null;
  } catch (e) {
    console.error('No se pudo leer el enlace de pago de Stripe', e);
    return null;
  }
}

async function fueReembolsado(s: Stripe, pago: string) {
  try {
    const intento = await s.paymentIntents.retrieve(pago, { expand: ['latest_charge'] });
    const cargo = intento.latest_charge;
    return Boolean(cargo && typeof cargo !== 'string' && (cargo.refunded || cargo.amount_refunded > 0));
  } catch { return false; }
}

/**
 * Deja un cupo pagado para un correo en un evento (pago confirmado por Stripe sin inscripción guardada).
 * Si la persona había avisado su pago («en verificación»), se aprueba esa misma inscripción.
 */
export async function asignarCupoPagado(d: { eventoId: string; correo: string; nombre?: string; telefono?: string | null; sesionId?: string | null; pago?: string | null; monto?: number | null; pagadoEn?: string }): Promise<ResultadoPago> {
  const admin = supabaseAdmin();
  if (!admin) return { pagada: false, resultado: 'no_pagada' };
  const correo = d.correo.trim().toLowerCase();
  const cuenta = await cuentaPorCorreo(correo);
  const ahora = new Date().toISOString();
  const pagadoEn = d.pagadoEn ?? ahora;
  const [porCorreo, porCuenta] = await Promise.all([
    admin.from('inscripciones').select('id, estado').eq('evento_id', d.eventoId).ilike('correo', patronCorreo(correo)).in('estado', ['pagada', 'verificacion']),
    cuenta ? admin.from('inscripciones').select('id, estado').eq('evento_id', d.eventoId).eq('usuario_id', cuenta.id).in('estado', ['pagada', 'verificacion']) : Promise.resolve({ data: [] as { id: string; estado: string }[] }),
  ]);
  const actuales = [...(porCorreo.data ?? []), ...(porCuenta.data ?? [])];
  const yaPagada = actuales.find(f => f.estado === 'pagada');
  if (yaPagada) return { pagada: true, resultado: 'ya_estaba', inscripcion: yaPagada.id as string };

  const enVerificacion = actuales.find(f => f.estado === 'verificacion');
  let id: string;
  if (enVerificacion) {
    id = enVerificacion.id as string;
    const { error } = await admin.from('inscripciones').update({
      estado: 'pagada', pagado_en: pagadoEn, actualizado_en: ahora, stripe_session_id: d.sesionId ?? undefined, stripe_pago_id: d.pago ?? undefined,
      ...(cuenta ? { usuario_id: cuenta.id } : {}),
    }).eq('id', id);
    if (error) throw new Error('No se pudo aprobar el pago: ' + error.message);
  } else {
    if (cuenta) await admin.from('inscripciones').update({ estado: 'cancelada', actualizado_en: ahora })
      .eq('evento_id', d.eventoId).eq('usuario_id', cuenta.id).in('estado', ['pendiente', 'preinscrita', 'espera']);
    const { data: evento } = await admin.from('eventos_privados').select('precio_centavos').eq('id', d.eventoId).maybeSingle();
    const { data, error } = await admin.from('inscripciones').insert({
      evento_id: d.eventoId, usuario_id: cuenta?.id ?? null, nombre: (d.nombre || cuenta?.nombre || '').slice(0, 120), correo,
      estado: 'pagada', pagado_en: pagadoEn, monto_centavos: d.monto ?? evento?.precio_centavos ?? null,
      stripe_session_id: d.sesionId ?? null, stripe_pago_id: d.pago ?? null, telefono: d.telefono ?? null,
    }).select('id').single();
    // Otro proceso (aviso de Stripe y regreso del pago a la vez) ya la creó con esa misma sesión.
    if (error?.code === '23505') {
      const { data: otra } = d.sesionId ? await admin.from('inscripciones').select('id').eq('stripe_session_id', d.sesionId).maybeSingle() : { data: null };
      return { pagada: true, resultado: 'ya_estaba', inscripcion: (otra?.id as string) ?? undefined };
    }
    if (error || !data) throw new Error('No se pudo crear la inscripción pagada: ' + (error?.message ?? ''));
    id = data.id as string;
  }
  await avisarInscripcion(id, { admin: true, alumno: true });
  return { pagada: true, resultado: 'inscrita', inscripcion: id };
}

/**
 * Correos de una inscripción:
 * - admin: aviso de nuevo cupo (o «por verificar» si la compra espera revisión).
 * - alumno: «gracias por tu confianza» (cuando el pago está aprobado).
 * Un correo que falle (por ejemplo, por la cuota diaria) no deshace la inscripción.
 */
export async function avisarInscripcion(inscripcionId: string, enviar: { admin?: boolean; alumno?: boolean; porVerificar?: boolean }) {
  const admin = supabaseAdmin();
  if (!admin) return null;
  const { data: i } = await admin.from('inscripciones').select('nombre, correo, monto_centavos, evento_id, telefono, correo_pago').eq('id', inscripcionId).maybeSingle();
  if (!i) return null;
  const { data: e } = await admin.from('eventos_privados').select('*').eq('id', i.evento_id).maybeSingle<Evento>();
  if (!e) return null;
  const { count } = await admin.from('inscripciones').select('id', { count: 'exact', head: true }).eq('evento_id', e.id).in('estado', ['pagada', 'verificacion']);
  const sitio = await urlDelSitio();
  const envios: Promise<unknown>[] = [];
  let alumno: Promise<unknown> | null = null;
  if (enviar.admin) envios.push(enviarCorreo({
    para: CORREO_ADMINISTRADORA,
    ...correoNuevoCupo({ sitio, evento: e.titulo, nombre: i.nombre, correo: i.correo, monto: precioTexto(i.monto_centavos ?? e.precio_centavos), ocupados: count ?? 0, cupos: e.cupos, enlace: `${sitio}/admin/eventos/${e.id}`, porVerificar: enviar.porVerificar, telefono: i.telefono, correoPago: i.correo_pago }),
  }));
  if (enviar.alumno) envios.push(alumno = enviarCorreo({
    para: i.correo,
    ...correoGraciasEvento({ sitio, nombre: primerNombre(i.nombre || ''), evento: e.titulo, fecha: fechaEvento(e), ...horarioCorreo(e), enlace: `${sitio}/portal/eventos/${e.slug}` }),
  }));
  const resultados = await Promise.allSettled(envios);
  for (const r of resultados) if (r.status === 'rejected') console.error('Correo de evento no enviado:', r.reason);
  // ¿Le llegó el correo a la persona? (para mostrarlo en la administración)
  return alumno ? resultados[envios.indexOf(alumno)]?.status === 'fulfilled' : null;
}

/**
 * Cupos aprobados desde la administración para un correo que aún no tenía cuenta:
 * cuando la persona entra a la web con ese correo, se le asignan a su cuenta.
 */
export async function vincularPorCorreo(usuarioId: string, correo: string) {
  const admin = supabaseAdmin();
  if (!admin || !correo) return 0;
  const { data: sueltas } = await admin.from('inscripciones').select('id, evento_id')
    .ilike('correo', patronCorreo(correo)).is('usuario_id', null).in('estado', ['pagada', 'verificacion']);
  for (const fila of sueltas ?? []) {
    // Si tenía una preinscripción o lista de espera en ese evento, la reemplaza el cupo aprobado.
    await admin.from('inscripciones').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() })
      .eq('evento_id', fila.evento_id).eq('usuario_id', usuarioId).in('estado', ['pendiente', 'preinscrita', 'espera']);
    await admin.from('inscripciones').update({ usuario_id: usuarioId, actualizado_en: new Date().toISOString() }).eq('id', fila.id);
  }
  return sueltas?.length ?? 0;
}

/** «MARIA DEL ROSARIO NIEVES» → «Maria»; «(sin nombre)» → «». */
export function primerNombre(nombre: string) {
  const p = nombre.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] ?? '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}
