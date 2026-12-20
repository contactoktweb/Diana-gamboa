import { NextResponse, type NextRequest } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import { enlaceAdjunto } from '@/lib/soporte-adjuntos';

export const dynamic = 'force-dynamic';

/**
 * Foto o video adjunto a una consulta de soporte. Solo lo ven el alumno dueño de la consulta y la
 * administración. Se entrega con un enlace que vence en 5 minutos (la dirección de esta ruta no cambia,
 * así un video que se está viendo no se corta cuando la página se actualiza sola).
 */
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const a = req.nextUrl.searchParams.get('a') ?? '';
  const noEncontrado = new NextResponse('No encontrado', { status: 404 });
  if (!esId(t)) return noEncontrado;
  const admin = supabaseAdmin();
  const sesion = await getSesion();
  if (!admin || !sesion) return noEncontrado;
  if (sesion.perfil?.rol !== 'admin') {
    const { data } = await admin.from('tickets').select('id').eq('id', t).eq('usuario_id', sesion.id).maybeSingle();
    if (!data) return noEncontrado;
  }
  const url = await enlaceAdjunto(admin, t, a);
  if (!url) return noEncontrado;
  return NextResponse.redirect(url, { headers: { 'Cache-Control': 'private, no-store' } });
}
