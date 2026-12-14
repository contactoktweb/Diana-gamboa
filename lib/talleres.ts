import 'server-only';
import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { precioTexto } from '@/lib/eventos/formato';
import { correoDelPago, cuentaPorCorreo, idDelPago, primerNombre, type ResultadoPago } from '@/lib/eventos/pago';
import { ajustesMembresia } from '@/lib/ajustes';
import { conDescuento, esMiembro } from '@/lib/membresia';
import { creditoAplicable, saldoDe } from '@/lib/creditos';

/*
 * Talleres grabados (evergreen): un video corto editado + PDF, que se compran una vez
 * y quedan para siempre en el portal. También pueden ser gratis o solo para miembros.
 */

export interface Taller {
  id: string; slug: string; titulo: string; resumen: string; contenido: string; portada: string;
  /** Enlace del video (YouTube oculto, Vimeo, Drive…). */
  video_url: string;
  /** Video subido al espacio privado «materiales» (tiene prioridad sobre el enlace). */
  video_ruta: string;
  duracion: string; precio_centavos: number;
  acceso: 'venta' | 'miembros' | 'gratis';
  visible: boolean; orden: number; creado_en: string; actualizado_en: string;
}

export const ACCESO_TALLER: Record<Taller['acceso'], string> = { venta: 'Pago único', miembros: 'Solo para miembros', gratis: 'Gratis para alumnos' };

/** Talleres publicados (vacío si la tabla aún no existe). */
export async function talleresVisibles(): Promise<Taller[]> {
  const admin = supabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin.from('talleres').select('*').eq('visible', true).order('orden').order('creado_en', { ascending: false });
  return error ? [] : (data as Taller[]) ?? [];
}

export async function tallerPorSlug(slug: string): Promise<Taller | null> {
  const admin = supabaseAdmin();
  if (!admin || !/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  const { data, error } = await admin.from('talleres').select('*').eq('slug', slug).maybeSingle<Taller>();
  return error ? null : data;
}

/** Lo que paga un alumno por un taller: con su % de descuento de miembro y, si elige usarlo, su saldo a favor. */
export async function precioTaller(taller: Pick<Taller, 'precio_centavos'>, usuarioId: string | null, usarSaldo = true) {
  const base = taller.precio_centavos;
  let precio = base;
  let descuento = 0;
  if (usuarioId && base > 0) {
    const ajustes = await ajustesMembresia();
    if (ajustes.descuento_talleres > 0 && (await esMiembro(usuarioId))) {
      precio = conDescuento(base, ajustes.descuento_talleres);
      descuento = ajustes.descuento_talleres;
    }
  }
  const saldo = usuarioId && precio > 0 ? await saldoDe(usuarioId) : 0;
  const credito = usarSaldo ? creditoAplicable(precio, saldo) : 0;
  return { base, precio, descuento, saldo, credito, aPagar: precio - credito };
}

/**
 * Confirma una compra pagada en Stripe (desde el aviso de Stripe o al volver de la página de pago).
 * Es seguro llamarla varias veces: los correos salen solo la primera.
 */
export async function procesarCompraTaller(sesionOId: string | Stripe.Checkout.Session): Promise<ResultadoPago> {
  const s = stripe();
  const admin = supabaseAdmin();
  if (!s || !admin) return { pagada: false, resultado: 'no_pagada', detalle: 'Stripe no está configurado.' };
  const sesion = typeof sesionOId === 'string' ? await s.checkout.sessions.retrieve(sesionOId) : sesionOId;
  if (sesion.payment_status !== 'paid') return { pagada: false, resultado: 'no_pagada' };
  const pago = idDelPago(sesion);

  // La compra se busca por la metadata, la referencia del pago o la sesión de Stripe.
  type Compra = { id: string; estado: string; usuario_id: string | null; correo: string };
  const columnas = 'id, estado, usuario_id, correo';
  const posible = sesion.metadata?.compra_taller || sesion.client_reference_id || '';
  let compra: Compra | null = null;
  if (/^[0-9a-f-]{36}$/i.test(posible)) compra = (await admin.from('compras_talleres').select(columnas).eq('id', posible).maybeSingle<Compra>()).data;
  if (!compra) compra = (await admin.from('compras_talleres').select(columnas).eq('stripe_session_id', sesion.id).maybeSingle<Compra>()).data;
  if (!compra) return { pagada: true, resultado: 'sin_asignar', detalle: 'No se encontró la compra del taller.' };
  if (compra.estado === 'reembolsada') return { pagada: false, resultado: 'reembolsada', compra: compra.id };
  if (compra.estado === 'pagada') return { pagada: true, resultado: 'ya_estaba', compra: compra.id };

  const { data: ok, error } = await admin.rpc('confirmar_compra_taller', { p_compra: compra.id, p_session: sesion.id, p_pago: pago, p_monto: sesion.amount_total });
  if (error) throw new Error('No se pudo registrar la compra del taller: ' + error.message);
  let nueva = Boolean(ok);
  if (!nueva) {
    // La compra se había cancelado (segundo intento, página vencida) pero el cobro sí entró: se aprueba igual.
    const ahora = new Date().toISOString();
    const { data } = await admin.from('compras_talleres').update({ estado: 'pagada', pagado_en: ahora, actualizado_en: ahora, stripe_session_id: sesion.id, stripe_pago_id: pago, monto_centavos: sesion.amount_total })
      .eq('id', compra.id).in('estado', ['pendiente', 'cancelada']).select('id');
    nueva = Boolean(data?.length);
  }
  if (!compra.usuario_id) {
    const cuenta = await cuentaPorCorreo(compra.correo || correoDelPago(sesion));
    if (cuenta) await admin.from('compras_talleres').update({ usuario_id: cuenta.id }).eq('id', compra.id);
  }
  if (nueva) await avisarCompraTaller(compra.id);
  return { pagada: true, resultado: nueva ? 'inscrita' : 'ya_estaba', compra: compra.id };
}

/** Correos de una compra confirmada: a la administración (nueva venta) y al alumno (acceso al taller). */
export async function avisarCompraTaller(compraId: string) {
  const admin = supabaseAdmin();
  if (!admin) return;
  const { data: c } = await admin.from('compras_talleres').select('nombre, correo, monto_centavos, credito_centavos, taller_id').eq('id', compraId).maybeSingle();
  if (!c) return;
  const { data: t } = await admin.from('talleres').select('id, titulo, slug').eq('id', c.taller_id).maybeSingle();
  if (!t) return;
  const sitio = await urlDelSitio();
  const monto = Number(c.monto_centavos ?? 0);
  const credito = Number(c.credito_centavos ?? 0);
  const pagado = [monto ? `${precioTexto(monto)} con tarjeta` : '', credito ? `${precioTexto(credito)} de saldo a favor` : ''].filter(Boolean).join(' + ') || 'sin costo';
  const envios = [
    enviarCorreo({ para: CORREO_ADMINISTRADORA, ...correoGenerico({
      sitio, asunto: `Nueva compra: ${t.titulo as string}`, previa: `${c.nombre || c.correo} compró el taller.`, etiqueta: 'Talleres grabados', titulo: 'Vendiste un taller',
      parrafos: [`<strong>${esc((c.nombre as string) || '')}</strong> (${esc(c.correo as string)}) compró <strong>${esc(t.titulo as string)}</strong>.`, `Pagó ${esc(pagado)}.`],
      boton: { texto: 'Ver las ventas', enlace: `${sitio}/admin/talleres/${t.id as string}` },
    }) }),
    enviarCorreo({ para: c.correo as string, ...correoGenerico({
      sitio, asunto: `Ya tienes el taller: ${t.titulo as string}`, previa: 'Entra a tu portal para verlo cuando quieras.', etiqueta: 'Taller grabado', titulo: `¡Gracias${c.nombre ? `, ${primerNombre(c.nombre as string)}` : ''}!`,
      parrafos: [`Tu compra de <strong>${esc(t.titulo as string)}</strong> está confirmada.`, 'El video y el material quedan en tu Portal del Alumno: puedes verlos las veces que quieras.'],
      boton: { texto: 'Ver el taller', enlace: `${sitio}/portal/talleres/${t.slug as string}` },
    }) }),
  ];
  for (const r of await Promise.allSettled(envios)) if (r.status === 'rejected') console.error('Correo de taller no enviado:', r.reason);
}
