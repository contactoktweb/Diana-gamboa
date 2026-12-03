import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esMiembro } from '@/lib/membresia';

type Sesion = { id: string; correo: string; perfil: { rol: string } | null } | null;

/** La administración y los moderadores ven todo el contenido de las clases. */
export const esEquipo = (s: Sesion) => s?.perfil?.rol === 'admin' || s?.perfil?.rol === 'moderador';

/**
 * ¿Puede esta persona ver el material y las grabaciones de un evento (clase o clase privada)?
 * Solo con su cupo pagado (por su cuenta o por el correo con que se aprobó el cupo).
 */
export async function accesoEvento(eventoId: string, sesion: Sesion) {
  if (!sesion) return false;
  if (esEquipo(sesion)) return true;
  const admin = supabaseAdmin();
  if (!admin) return false;
  const base = () => admin.from('inscripciones').select('id').eq('evento_id', eventoId).eq('estado', 'pagada');
  const [{ data: porCuenta }, { data: porCorreo }] = await Promise.all([
    base().eq('usuario_id', sesion.id).limit(1),
    sesion.correo ? base().eq('correo', sesion.correo.toLowerCase()).limit(1) : Promise.resolve({ data: [] }),
  ]);
  return Boolean(porCuenta?.length || porCorreo?.length);
}

export interface TallerAcceso { id: string; acceso: 'venta' | 'miembros' | 'gratis'; visible: boolean }

/**
 * Acceso a un taller grabado: gratis para cualquier alumno; «solo miembros» con la membresía vigente;
 * «venta» con la compra pagada. La administración siempre.
 */
export async function accesoTaller(taller: TallerAcceso, sesion: Sesion): Promise<{ acceso: boolean; comprado: boolean; miembro: boolean }> {
  if (!sesion) return { acceso: false, comprado: false, miembro: false };
  const admin = supabaseAdmin();
  const [compra, miembro] = await Promise.all([
    admin ? admin.from('compras_talleres').select('id').eq('taller_id', taller.id).eq('usuario_id', sesion.id).eq('estado', 'pagada').limit(1).then(r => Boolean(r.data?.length)) : false,
    esMiembro(sesion.id),
  ]);
  if (sesion.perfil?.rol === 'admin') return { acceso: true, comprado: compra, miembro };
  if (!taller.visible) return { acceso: false, comprado: compra, miembro };
  const acceso = compra || taller.acceso === 'gratis' || (taller.acceso === 'miembros' && miembro);
  return { acceso, comprado: compra, miembro };
}
