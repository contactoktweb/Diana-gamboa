import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { Evento } from './formato';

export const MENSAJE_PRIORIDAD = 'Por ahora este grupo está abierto solo para las personas que quedaron en la lista de espera del grupo anterior. Muy pronto se abrirá para todos: te avisaremos por correo.';

/** ¿Esta persona quedó en la lista de espera del evento indicado? (por su cuenta o por su correo). */
export async function enListaDeEspera(eventoListaId: string, usuarioId: string, correo: string) {
  const admin = supabaseAdmin();
  if (!admin) return false;
  const [porCuenta, porCorreo] = await Promise.all([
    admin.from('inscripciones').select('id').eq('evento_id', eventoListaId).eq('estado', 'espera').eq('usuario_id', usuarioId).limit(1),
    admin.from('inscripciones').select('id').eq('evento_id', eventoListaId).eq('estado', 'espera').eq('correo', correo.toLowerCase()).limit(1),
  ]);
  return Boolean(porCuenta.data?.length || porCorreo.data?.length);
}

/**
 * ¿Tiene la primera oportunidad en este grupo? Sí, si sigue en la lista de espera o si ya se le envió
 * el correo anticipado del grupo (al enviárselo sale de la lista, pero conserva su acceso).
 */
export async function tienePrioridad(eventoId: string, eventoListaId: string, usuarioId: string, correo: string) {
  if (await enListaDeEspera(eventoListaId, usuarioId, correo)) return true;
  const admin = supabaseAdmin();
  if (!admin) return false;
  // También el correo con el que se anotó, por si después cambió el de su cuenta.
  const { data: anotado } = await admin.from('inscripciones').select('correo').eq('evento_id', eventoListaId).eq('usuario_id', usuarioId);
  const correos = [...new Set([correo, ...(anotado ?? []).map(f => String(f.correo ?? ''))].map(c => c.trim().toLowerCase()).filter(Boolean))];
  const { data } = await admin.from('avisos_enviados').select('correo').eq('evento_id', eventoId).eq('tipo', 'lista_espera').in('correo', correos).limit(1);
  return Boolean(data?.length);
}

/**
 * true si el evento está en su etapa de prioridad (solo lista de espera) y esta persona no puede comprar todavía.
 * La administradora siempre puede (para probar el pago).
 */
export async function sinPrioridad(e: Pick<Evento, 'id' | 'solo_lista_espera' | 'lista_de'>, usuarioId: string, correo: string, esAdmin = false) {
  if (!e.solo_lista_espera || !e.lista_de || esAdmin) return false;
  return !(await tienePrioridad(e.id, e.lista_de, usuarioId, correo));
}
