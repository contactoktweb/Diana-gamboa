import 'server-only';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { correoDelPago, procesarSesionPagada, type ResultadoPago } from '@/lib/eventos/pago';
import { procesarCompraTaller } from '@/lib/talleres';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { precioTexto } from '@/lib/eventos/formato';
import { activarPropuestaPagada } from '@/lib/mentorias-servidor';

/*
 * Red de seguridad de los pagos: que todo cobro aprobado en Stripe termine en un cupo o compra pagada.
 * Se usa en tres lugares, además del aviso de Stripe (webhook) y la página de regreso del pago:
 * - Cuando el alumno abre sus eventos o talleres: se revisan sus propios pagos.
 * - Cada día (cron de Vercel): se revisan los pagos de los últimos días.
 * - En la administración: «Revisar pagos de Stripe» (por días o por correo).
 */

export type FilaConciliacion = {
  sesion: string; fecha: string; correo: string; monto: string; producto: string;
  /** Por dónde se pagó: la web (página de pago) o un enlace de pago de Stripe. */
  origen: 'web' | 'enlace';
  /** Evento o taller donde quedó la persona (con la fecha del evento). */
  destino: string;
  resultado: ResultadoPago['resultado'] | 'error'; detalle?: string;
};

/** «Antes de Comprar Ese Call o Ese Put · 19 dic 2026» (para saber a qué grupo quedó unido el pago). */
async function destinoDe(r: ResultadoPago) {
  const admin = supabaseAdmin();
  if (!admin) return '';
  if (r.inscripcion) {
    const { data: i } = await admin.from('inscripciones').select('evento_id').eq('id', r.inscripcion).maybeSingle();
    if (!i) return '';
    const { data: e } = await admin.from('eventos_privados').select('titulo, fecha').eq('id', i.evento_id).maybeSingle();
    if (!e) return '';
    const fecha = e.fecha ? new Date(`${e.fecha as string}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
    return [e.titulo as string, fecha].filter(Boolean).join(' · ');
  }
  if (r.compra) {
    const { data: c } = await admin.from('compras_talleres').select('taller_id').eq('id', r.compra).maybeSingle();
    const { data: t } = c ? await admin.from('talleres').select('titulo').eq('id', c.taller_id).maybeSingle() : { data: null };
    return t ? `Taller grabado: ${t.titulo as string}` : '';
  }
  return '';
}

/** Procesa una sesión de Stripe pagada (evento o taller grabado). Las membresías tienen su propio flujo. */
export async function conciliarSesion(sesion: Stripe.Checkout.Session): Promise<ResultadoPago> {
  if (sesion.mode !== 'payment') return { pagada: false, resultado: 'no_pagada', detalle: 'Membresía (se revisa aparte).' };
  if (sesion.metadata?.compra_taller) return procesarCompraTaller(sesion);
  if (sesion.metadata?.mentoria_propuesta) return procesarPagoMentoria(sesion);
  return procesarSesionPagada(sesion);
}

/** Pago del programa de una mentoría 1:1 hecho dentro de la academia: la mentoría queda contratada. */
async function procesarPagoMentoria(sesion: Stripe.Checkout.Session): Promise<ResultadoPago> {
  const admin = supabaseAdmin();
  if (!admin || sesion.payment_status !== 'paid') return { pagada: false, resultado: 'no_pagada' };
  const r = await activarPropuestaPagada(admin, sesion.metadata!.mentoria_propuesta!);
  return { pagada: true, resultado: r.ok ? 'inscrita' : 'ya_estaba', detalle: 'Mentoría 1:1' + (r.ok ? `: ${r.programa}` : '') };
}

async function nombreDelProducto(s: Stripe, sesion: Stripe.Checkout.Session) {
  try {
    const items = await s.checkout.sessions.listLineItems(sesion.id, { limit: 3 });
    return items.data.map(i => i.description).filter(Boolean).join(', ') || '—';
  } catch { return '—'; }
}

async function fila(s: Stripe, sesion: Stripe.Checkout.Session, completa = false): Promise<FilaConciliacion> {
  const base = {
    sesion: sesion.id, fecha: new Date(sesion.created * 1000).toISOString(), correo: correoDelPago(sesion),
    monto: precioTexto(sesion.amount_total ?? 0), origen: (sesion.payment_link ? 'enlace' : 'web') as FilaConciliacion['origen'],
  };
  try {
    const r = await conciliarSesion(sesion);
    // El producto y el destino solo se buscan cuando se van a mostrar (ahorra llamadas a Stripe).
    const mostrar = completa || r.resultado !== 'ya_estaba';
    const [producto, destino] = mostrar ? await Promise.all([nombreDelProducto(s, sesion), destinoDe(r)]) : ['', ''];
    return { ...base, producto, destino, resultado: r.resultado, detalle: r.detalle };
  } catch (e) {
    console.error('Conciliación de pago', sesion.id, e);
    return { ...base, producto: await nombreDelProducto(s, sesion), destino: '', resultado: 'error', detalle: (e as Error).message };
  }
}

/** Revisa los pagos completados en Stripe en los últimos días y crea las inscripciones que falten. */
export async function conciliarPagosRecientes(dias = 3, maximo = 400, completa = false) {
  const s = stripe();
  if (!s) return { ok: false as const, error: 'Stripe no está configurado (faltan las claves en Vercel).' };
  const desde = Math.floor(Date.now() / 1000) - Math.max(1, Math.min(dias, 90)) * 86400;
  const sesiones: Stripe.Checkout.Session[] = [];
  for await (const sesion of s.checkout.sessions.list({ created: { gte: desde }, status: 'complete', limit: 100 })) {
    if (sesiones.length >= maximo) break;
    if (sesion.mode !== 'payment' || sesion.payment_status !== 'paid') continue;
    sesiones.push(sesion);
  }
  // Rápido: los pagos que ya tienen su cupo o compra registrada no se vuelven a procesar uno por uno
  // (con 30 días o más, procesarlos todos hacía que el servidor se pasara del tiempo).
  const listos = completa ? new Set<string>() : await sesionesRegistradas(sesiones.map(x => x.id));
  const filas: FilaConciliacion[] = [];
  const pendientes: Stripe.Checkout.Session[] = [];
  for (const sesion of sesiones) {
    if (listos.has(sesion.id)) filas.push({
      sesion: sesion.id, fecha: new Date(sesion.created * 1000).toISOString(), correo: correoDelPago(sesion), monto: precioTexto(sesion.amount_total ?? 0),
      origen: sesion.payment_link ? 'enlace' : 'web', producto: '', destino: '', resultado: 'ya_estaba',
    });
    else pendientes.push(sesion);
  }
  // El resto, de a 6 a la vez.
  for (let i = 0; i < pendientes.length; i += 6) filas.push(...await Promise.all(pendientes.slice(i, i + 6).map(x => fila(s, x, completa))));
  filas.sort((a, b) => b.fecha.localeCompare(a.fecha));
  return { ok: true as const, revisadas: sesiones.length, filas };
}

/** Sesiones de Stripe que ya tienen un cupo pagado (o reembolsado) o una compra de taller registrada. */
async function sesionesRegistradas(ids: string[]) {
  const admin = supabaseAdmin();
  const listos = new Set<string>();
  if (!admin || !ids.length) return listos;
  for (let i = 0; i < ids.length; i += 100) {
    const parte = ids.slice(i, i + 100);
    const [ins, com] = await Promise.all([
      admin.from('inscripciones').select('stripe_session_id').in('stripe_session_id', parte).in('estado', ['pagada', 'reembolsada']),
      admin.from('compras_talleres').select('stripe_session_id').in('stripe_session_id', parte).in('estado', ['pagada', 'reembolsada']),
    ]);
    for (const f of [...(ins.data ?? []), ...(com.data ?? [])]) if (f.stripe_session_id) listos.add(f.stripe_session_id as string);
  }
  return listos;
}

/**
 * Sesiones de Stripe pagadas con un correo. Se busca de dos formas: por el correo escrito en la página de pago
 * (Stripe distingue mayúsculas: se prueba tal cual y en minúsculas) y por los clientes de Stripe con ese correo.
 */
async function sesionesDelCorreo(s: Stripe, correo: string, dias: number) {
  const desde = Math.floor(Date.now() / 1000) - dias * 86400;
  const limpio = correo.trim();
  const variantes = [...new Set([limpio, limpio.toLowerCase()])].filter(Boolean);
  const vistas = new Map<string, Stripe.Checkout.Session>();
  const guardar = (lista: Stripe.Checkout.Session[]) => {
    for (const sesion of lista) if (sesion.status === 'complete' && sesion.payment_status === 'paid' && sesion.mode === 'payment') vistas.set(sesion.id, sesion);
  };
  for (const email of variantes) guardar((await s.checkout.sessions.list({ customer_details: { email }, created: { gte: desde }, limit: 100 })).data);
  try {
    const clientes = await s.customers.search({ query: `email~"${limpio.toLowerCase().replace(/["\\]/g, '')}"`, limit: 10 });
    for (const c of clientes.data) {
      if ((c.email ?? '').toLowerCase() !== limpio.toLowerCase()) continue;
      guardar((await s.checkout.sessions.list({ customer: c.id, created: { gte: desde }, limit: 100 })).data);
    }
  } catch (e) { console.error('Búsqueda de clientes en Stripe', e); }
  return [...vistas.values()].sort((a, b) => b.created - a.created);
}

/** Administración: busca en Stripe los pagos de un correo y deja inscrito todo lo que esté pagado. */
export async function conciliarPagosDeCorreo(correo: string, dias = 365) {
  const s = stripe();
  if (!s) return { ok: false as const, error: 'Stripe no está configurado (faltan las claves en Vercel).' };
  const sesiones = await sesionesDelCorreo(s, correo, dias);
  const filas: FilaConciliacion[] = [];
  // Por correo se muestran todos sus pagos, también los que ya estaban bien (con el evento donde quedó).
  for (const sesion of sesiones) filas.push(await fila(s, sesion, true));
  return { ok: true as const, revisadas: sesiones.length, filas };
}

// Para no consultar Stripe en cada visita del mismo alumno (por servidor, 10 minutos).
const revisados = new Map<string, number>();

/**
 * Cuando el alumno abre sus eventos o talleres: si pagó y su inscripción no quedó registrada
 * (cerró la pestaña antes de volver, el aviso de Stripe falló…), se registra en ese momento.
 * Devuelve cuántos cupos o compras nuevas quedaron. Nunca lanza errores.
 */
export async function conciliarPagosDelAlumno(usuarioId: string, correo: string): Promise<number> {
  // Si Stripe tarda, la página no espera más de 5 segundos (la revisión diaria lo recoge después).
  return Promise.race([revisarAlumno(usuarioId, correo), new Promise<number>(r => setTimeout(() => r(0), 5000))]);
}

async function revisarAlumno(usuarioId: string, correo: string): Promise<number> {
  const s = stripe();
  const admin = supabaseAdmin();
  if (!s || !admin || !correo) return 0;
  const clave = `${usuarioId}:${correo.toLowerCase()}`;
  const ultima = revisados.get(clave) ?? 0;
  if (Date.now() - ultima < 10 * 60 * 1000) return 0;
  revisados.set(clave, Date.now());
  if (revisados.size > 5000) revisados.clear();

  let nuevas = 0;
  try {
    const hace = new Date(Date.now() - 60 * 86400 * 1000).toISOString();
    // 1. Intentos de pago guardados que no quedaron como pagados.
    const [ins, com] = await Promise.all([
      admin.from('inscripciones').select('stripe_session_id').eq('usuario_id', usuarioId).in('estado', ['pendiente', 'cancelada']).not('stripe_session_id', 'is', null).gte('creado_en', hace),
      admin.from('compras_talleres').select('stripe_session_id').eq('usuario_id', usuarioId).in('estado', ['pendiente', 'cancelada']).not('stripe_session_id', 'is', null).gte('creado_en', hace),
    ]);
    const ids = new Set<string>([...(ins.data ?? []), ...(com.data ?? [])].map(f => f.stripe_session_id as string));
    const sesiones = new Map<string, Stripe.Checkout.Session>();
    for (const id of [...ids].slice(0, 10)) {
      const sesion = await s.checkout.sessions.retrieve(id).catch(() => null);
      if (sesion?.status === 'complete' && sesion.payment_status === 'paid') sesiones.set(sesion.id, sesion);
    }
    // 2. Pagos hechos en Stripe con el correo de su cuenta (por ejemplo, con un enlace de pago).
    for (const sesion of await sesionesDelCorreo(s, correo, 60)) sesiones.set(sesion.id, sesion);
    for (const sesion of sesiones.values()) {
      const r = await conciliarSesion(sesion).catch(e => { console.error('Conciliación del alumno', sesion.id, e); return null; });
      if (r?.resultado === 'inscrita') nuevas++;
    }
  } catch (e) {
    console.error('No se pudieron revisar los pagos del alumno', e);
  }
  return nuevas;
}

/** Aviso a la administración: entró un pago que no se pudo unir a ningún evento ni taller. */
export async function avisarPagoSinAsignar(sesion: Stripe.Checkout.Session, detalle?: string) {
  const s = stripe();
  const sitio = await urlDelSitio();
  const producto = s ? await nombreDelProducto(s, sesion) : '—';
  const correo = correoDelPago(sesion) || 'sin correo';
  await enviarCorreo({
    para: CORREO_ADMINISTRADORA,
    ...correoGenerico({
      sitio, asunto: `Revisa un pago: ${correo}`, previa: 'Entró un pago en Stripe que no quedó unido a ningún evento.', etiqueta: 'Pagos', titulo: 'Un pago necesita revisión',
      parrafos: [
        `Stripe aprobó un pago de <strong>${esc(precioTexto(sesion.amount_total ?? 0))}</strong> de <strong>${esc(correo)}</strong> por <strong>${esc(producto)}</strong>, pero la web no pudo saber a qué evento corresponde.`,
        detalle ? esc(detalle) : '',
        'Entra a Eventos, busca el evento y usa «Inscribir alumno» con ese correo. También puedes usar «Revisar pagos de Stripe».',
      ].filter(Boolean),
      boton: { texto: 'Ir a Eventos', enlace: `${sitio}/admin/eventos` },
    }),
  }).catch(e => console.error('Aviso de pago sin asignar no enviado', e));
}

/** Resumen corto de una revisión (para los registros del cron). */
export function resumenPagos(r: Awaited<ReturnType<typeof conciliarPagosRecientes>>) {
  if (!r.ok) return { error: r.error };
  const cuenta: Record<string, number> = {};
  for (const f of r.filas) cuenta[f.resultado] = (cuenta[f.resultado] ?? 0) + 1;
  return { revisadas: r.revisadas, ...cuenta, pendientes: r.filas.filter(f => f.resultado === 'sin_asignar' || f.resultado === 'error').map(f => `${f.correo} ${f.monto} ${f.producto}`) };
}
