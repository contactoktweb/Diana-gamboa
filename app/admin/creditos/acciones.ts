'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import { saldoDe } from '@/lib/creditos';
import { precioTexto } from '@/lib/eventos/formato';
import { avisarSaldo } from '@/lib/soporte-avisos';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? { admin: supabaseAdmin(), sesion } : null;
}

/**
 * Da saldo a favor a un alumno (en lugar de devolverle el dinero) o lo corrige con un valor negativo.
 * Se usa solo en su próxima compra. Desde una consulta de soporte, también le deja el mensaje en el chat.
 */
export async function darCredito(d: { ticketId?: string; correo?: string; monto: string; motivo: string }): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const monto = Math.round(Number(String(d.monto ?? '').replace(/\s|US\$|\$/g, '').replace(',', '.')) * 100);
  if (!Number.isFinite(monto) || monto === 0) return { ok: false, error: 'Escribe el valor en dólares (por ejemplo 25 o 12.50). Para quitar saldo, ponle un «-» delante.' };
  if (Math.abs(monto) > 100000) return { ok: false, error: 'El valor máximo por movimiento es US$1,000.' };
  const motivo = linea(d.motivo, 300);
  if (motivo.length < 3) return { ok: false, error: 'Escribe el motivo: el alumno lo ve en su historial.' };

  let alumno: { id: string; correo: string; nombre: string } | null = null;
  let ticket: { id: string; estado: string } | null = null;
  if (esId(d.ticketId)) {
    const { data: t, error } = await s.admin.from('tickets').select('id, usuario_id, correo, nombre, estado').eq('id', d.ticketId).maybeSingle();
    if (error) return { ok: false, error: errorBd(error) };
    if (!t?.usuario_id) return { ok: false, error: 'Esta consulta no está ligada a una cuenta.' };
    ticket = { id: t.id as string, estado: t.estado as string };
    alumno = { id: t.usuario_id as string, correo: t.correo as string, nombre: (t.nombre as string) ?? '' };
  } else {
    const correo = linea(d.correo, 200).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(correo)) return { ok: false, error: 'Escribe el correo del alumno.' };
    const { data: p } = await s.admin.from('perfiles').select('id, nombre, correo').eq('correo', correo).maybeSingle();
    if (!p) return { ok: false, error: 'No hay una cuenta con ese correo.' };
    alumno = { id: p.id as string, correo: p.correo as string, nombre: (p.nombre as string) ?? '' };
  }

  if (monto < 0) {
    const saldo = await saldoDe(alumno.id);
    if (saldo + monto < 0) return { ok: false, error: `Tiene ${precioTexto(saldo)} de saldo: no se le puede quitar más que eso.` };
  }
  const { error } = await s.admin.from('creditos').insert({
    usuario_id: alumno.id, monto_centavos: monto, tipo: monto > 0 ? 'abono' : 'ajuste', motivo,
    referencia: ticket ? `ticket:${ticket.id}` : null, creado_por: s.sesion.id,
  });
  if (error) return { ok: false, error: errorBd(error) };
  const saldo = await saldoDe(alumno.id);

  let aviso = monto > 0
    ? `Listo: ${precioTexto(monto)} de saldo a favor para ${alumno.nombre || alumno.correo}. Saldo actual: ${precioTexto(saldo)}.`
    : `Saldo corregido. Saldo actual de ${alumno.nombre || alumno.correo}: ${precioTexto(saldo)}.`;
  if (monto > 0) {
    if (ticket && ticket.estado !== 'cerrado') {
      const ahora = new Date().toISOString();
      await s.admin.from('tickets_mensajes').insert({
        ticket_id: ticket.id, autor: 'soporte', autor_id: s.sesion.id,
        texto: `Te dimos ${precioTexto(monto)} de saldo a favor (${motivo.replace(/[.\s]+$/, '')}). Puedes usarlo al pagar clases privadas, talleres o eventos: al pagar, marca «Usar mi saldo a favor». Tu saldo ahora es de ${precioTexto(saldo)} y lo ves en «Mi cuenta».`,
      });
      await s.admin.from('tickets').update({ estado: 'respondido', actualizado_en: ahora }).eq('id', ticket.id);
    }
    try { await avisarSaldo({ correo: alumno.correo, nombre: alumno.nombre, monto, saldo, motivo }); aviso += ' Le avisamos por correo.'; }
    catch (e) { console.error('Aviso de saldo no enviado', e); aviso += ' Ojo: el correo de aviso no salió (lo verá en «Mi cuenta»).'; }
  }
  revalidatePath('/admin/creditos');
  revalidatePath('/admin/soporte', 'layout');
  revalidatePath('/portal', 'layout');
  return { ok: true, aviso };
}
