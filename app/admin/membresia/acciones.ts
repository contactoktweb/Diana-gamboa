'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { errorBd, esId } from '@/lib/bd';
import type { AjustesMembresia, AjustesPrivadas } from '@/lib/ajustes';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const recortar = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);
const porcentaje = (v: unknown) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? { admin: supabaseAdmin(), sesion } : null;
}

function refrescar() {
  revalidatePath('/admin', 'layout');
  revalidatePath('/portal', 'layout');
}

/** Guarda los ajustes de la membresía (precio, beneficios y % de descuento). */
export async function guardarAjustesMembresia(d: AjustesMembresia & { precio: string }): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const precio = Math.round(Number(String(d.precio || '0').replace(',', '.')) * 100);
  if (!Number.isFinite(precio) || precio < 0 || (precio > 0 && precio < 50)) return { ok: false, error: 'Escribe el valor en dólares (desde 0.50).' };
  if (d.activa && !precio) return { ok: false, error: 'Para abrir la membresía escribe su valor.' };
  const valor: AjustesMembresia = {
    activa: Boolean(d.activa), nombre: recortar(d.nombre, 80) || 'Membresía', precio_centavos: precio,
    intervalo: d.intervalo === 'year' ? 'year' : 'month', beneficios: recortar(d.beneficios, 2000),
    descuento_privadas: porcentaje(d.descuento_privadas), descuento_talleres: porcentaje(d.descuento_talleres),
    youtube_activo: Boolean(d.youtube_activo), youtube_texto: recortar(d.youtube_texto, 600),
  };
  const { error } = await s.admin.from('ajustes').upsert({ clave: 'membresia', valor, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: valor.activa ? 'Guardado. Los alumnos ya ven la membresía en su portal.' : 'Guardado. La membresía está cerrada: los alumnos no la pueden comprar.' };
}

/** Lo guardado hoy de las mentorías. Si no se puede leer, devuelve el error (para no pisar nada al guardar). */
async function privadasGuardadas(admin: NonNullable<ReturnType<typeof supabaseAdmin>>): Promise<{ ok: true; valor: Partial<AjustesPrivadas> } | { ok: false; error: string }> {
  const { data, error } = await admin.from('ajustes').select('valor').eq('clave', 'clases_privadas').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  return { ok: true, valor: (data?.valor ?? {}) as Partial<AjustesPrivadas> };
}

/** Interruptor de las mentorías: enciende o apaga todo lo que ven los alumnos, sin tocar los demás ajustes. */
export async function encenderMentorias(activas: boolean): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const g = await privadasGuardadas(s.admin);
  if (!g.ok) return g;
  const encender = activas === true;
  const { error } = await s.admin.from('ajustes').upsert({ clave: 'clases_privadas', valor: { ...g.valor, activas: encender }, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: encender ? 'Listo. Los alumnos ya ven las mentorías en su portal.' : 'Listo. Los alumnos ya no ven las mentorías.' };
}

/** Guarda los ajustes de las clases privadas 1 a 1. */
export async function guardarAjustesPrivadas(d: AjustesPrivadas & { precio: string; sesion_precio: string }): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const dolares = (v: string) => Math.round(Number(String(v || '0').replace(/\s|US\$|\$/g, '').replace(',', '.')) * 100);
  const precio = dolares(d.precio);
  const sesionPrecio = dolares(d.sesion_precio);
  if (!Number.isFinite(precio) || precio < 0) return { ok: false, error: 'Escribe el valor en dólares (0 = «a convenir»).' };
  if (!Number.isFinite(sesionPrecio) || sesionPrecio < 0) return { ok: false, error: 'Escribe el precio de la sesión inicial en dólares.' };
  const minutos = (v: unknown, def: number) => Math.min(600, Math.max(15, Math.round(Number(v) || def)));
  const g = await privadasGuardadas(s.admin);
  if (!g.ok) return g;
  const valor: AjustesPrivadas = {
    activas: g.valor.activas === true, // Solo lo cambia el interruptor.
    abiertas: Boolean(d.abiertas), precio_centavos: precio,
    duracion_min: minutos(d.duracion_min, 60), descripcion: recortar(d.descripcion, 2000),
    bienvenida_titulo: recortar(d.bienvenida_titulo, 160), bienvenida_texto: recortar(d.bienvenida_texto, 1000),
    bienvenida_pasos: recortar(d.bienvenida_pasos, 2000), bienvenida_nota: recortar(d.bienvenida_nota, 500),
    sesion_precio_centavos: sesionPrecio, sesion_duracion_min: minutos(d.sesion_duracion_min, 45), sesion_descripcion: recortar(d.sesion_descripcion, 1000),
  };
  const { error } = await s.admin.from('ajustes').upsert({ clave: 'clases_privadas', valor, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Guardado.' };
}

/** Activa la membresía a mano (por ejemplo, a un miembro del canal de YouTube) por unos meses o sin vencimiento. */
export async function activarMembresia(d: { correo: string; meses: number; origen: 'manual' | 'youtube'; nota: string }): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const correo = recortar(d.correo, 200).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(correo)) return { ok: false, error: 'Escribe el correo del alumno.' };
  const { data: perfil } = await s.admin.from('perfiles').select('id, nombre, correo').eq('correo', correo).maybeSingle();
  if (!perfil) return { ok: false, error: 'No hay una cuenta con ese correo. Pídele que se registre primero (o créala en «Alumnos»).' };
  const { data: actual, error: e1 } = await s.admin.from('membresias').select('estado, origen, vence_en').eq('usuario_id', perfil.id).maybeSingle();
  if (e1) return { ok: false, error: errorBd(e1) };
  if (actual?.origen === 'stripe' && actual.estado === 'activa') return { ok: false, error: 'Ya tiene la membresía pagada con tarjeta.' };
  const meses = Math.max(0, Math.min(60, Math.round(Number(d.meses) || 0)));
  const vence = meses ? new Date(Date.now() + meses * 30.44 * 86400000).toISOString() : null;
  const { error } = await s.admin.from('membresias').upsert({
    usuario_id: perfil.id, correo, nombre: (perfil.nombre as string) || '', estado: 'activa', origen: d.origen === 'youtube' ? 'youtube' : 'manual',
    vence_en: vence, cancelar_al_final: false, stripe_suscripcion_id: null, nota: recortar(d.nota, 300), actualizado_en: new Date().toISOString(),
  }, { onConflict: 'usuario_id' });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: `Membresía activada para ${(perfil.nombre as string) || correo}${meses ? ` por ${meses} ${meses === 1 ? 'mes' : 'meses'}` : ' sin vencimiento'}.` };
}

/**
 * Quita la membresía. Si la paga con tarjeta, se cancela en Stripe al final del periodo ya pagado
 * (para quitarla de inmediato o devolver dinero, hazlo desde Stripe).
 */
export async function quitarMembresia(usuarioId: string): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  if (!esId(usuarioId)) return { ok: false, error: 'Alumno no válido.' };
  const { data: m } = await s.admin.from('membresias').select('origen, estado, stripe_suscripcion_id').eq('usuario_id', usuarioId).maybeSingle();
  if (!m) return { ok: false, error: 'Este alumno no tiene membresía.' };
  if (m.origen === 'stripe' && m.stripe_suscripcion_id && m.estado === 'activa') {
    const st = stripe();
    if (!st) return { ok: false, error: 'Stripe no está conectado.' };
    try { await st.subscriptions.update(m.stripe_suscripcion_id as string, { cancel_at_period_end: true }); }
    catch (e) { return { ok: false, error: `Stripe no la canceló: ${(e as Error).message}` }; }
    await s.admin.from('membresias').update({ cancelar_al_final: true, actualizado_en: new Date().toISOString() }).eq('usuario_id', usuarioId);
    refrescar();
    return { ok: true, aviso: 'Listo: no se renovará. Sigue activa hasta el final del periodo que ya pagó.' };
  }
  const { error } = await s.admin.from('membresias').update({ estado: 'cancelada', actualizado_en: new Date().toISOString() }).eq('usuario_id', usuarioId);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Membresía quitada.' };
}
