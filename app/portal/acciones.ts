'use server';

import { getSesion } from '@/lib/sesion';
import { cancelarSuscripcionDe } from '@/lib/membresia';

/** Antes de eliminar la cuenta: cancela la membresía pagada con tarjeta, si la hay, para que no se le siga cobrando. */
export async function prepararEliminacion(): Promise<{ ok: true } | { ok: false; error: string }> {
  const sesion = await getSesion();
  if (!sesion) return { ok: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
  try {
    await cancelarSuscripcionDe(sesion.id);
    return { ok: true };
  } catch (e) {
    console.error('No se pudo cancelar la membresía antes de eliminar la cuenta', e);
    return { ok: false, error: 'No se pudo cancelar tu membresía, así que tu cuenta no se eliminó. Escríbenos desde Soporte y te ayudamos.' };
  }
}
