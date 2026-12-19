import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseActivo } from '@/lib/supabase/config';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { esModeradorFijo } from '@/lib/moderadores';

export interface Perfil {
  id: string; nombre: string; correo: string; rol: 'alumno' | 'admin' | 'moderador';
  acepta_novedades: boolean; pais: string | null; experiencia: string | null; intereses: string | null;
  /** Teléfono o WhatsApp con indicativo (se pide al registrarse). */
  telefono?: string | null;
}

/** Usuario con sesión iniciada y su perfil (null si no hay sesión o Supabase no está configurado). */
export const getSesion = cache(async (): Promise<{ id: string; correo: string; debeCambiarClave: boolean; perfil: Perfil | null } | null> => {
  const supabase = await supabaseServidor();
  if (!supabase) return null;
  // getClaims verifica la firma de la sesión sin consultar cada vez al servidor de Supabase (más rápido que getUser).
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (!c?.sub) return null;
  // «*»: así una columna nueva (por ejemplo, el teléfono) no rompe el inicio de sesión si aún no existe en la base de datos.
  const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', c.sub).maybeSingle();
  const meta = (c.user_metadata ?? {}) as Record<string, unknown>;
  const correo = typeof c.email === 'string' ? c.email : '';
  let p = (perfil as Perfil | null) ?? null;
  // Moderadores fijos (lib/moderadores.ts): siempre moderan todas las clases, aunque su rol en Supabase diga «alumno».
  if (p && p.rol !== 'admin' && esModeradorFijo(correo || p.correo)) p = { ...p, rol: 'moderador' };
  else if (!p && esModeradorFijo(correo)) p = { id: c.sub, nombre: correo.split('@')[0], correo, rol: 'moderador', acepta_novedades: false, pais: null, experiencia: null, intereses: null };
  return { id: c.sub, correo, debeCambiarClave: Boolean(meta.debe_cambiar_clave), perfil: p };
});

/** Exige sesión iniciada (solo si Supabase está activo; sin él, el portal funciona en modo demostración). */
export async function exigirSesion(destino: string) {
  if (!supabaseActivo) return null;
  const sesion = await getSesion();
  if (!sesion) redirect(`/ingresar?next=${encodeURIComponent(destino)}`);
  // Cuenta con contraseña provisional: primero debe crear la suya.
  if (sesion.debeCambiarClave) redirect('/nueva-clave?primera=1');
  return sesion;
}

/** Exige una cuenta administradora. */
export async function exigirAdmin() {
  if (!supabaseActivo) return null;
  const sesion = await getSesion();
  if (!sesion) redirect('/ingresar?next=/admin');
  if (sesion.debeCambiarClave) redirect('/nueva-clave?primera=1');
  if (sesion.perfil?.rol !== 'admin') redirect('/portal?aviso=sin-permiso');
  return sesion;
}
