import { NextResponse } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import { accesoTaller, type TallerAcceso } from '@/lib/acceso';

export const dynamic = 'force-dynamic';

/**
 * Video subido de un taller grabado. Solo para quien tiene acceso (compra, membresía o taller gratis);
 * se entrega con un enlace temporal (3 horas) para que no se pueda compartir.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!esId(id)) return new NextResponse('No encontrado', { status: 404 });
  const [sesion, admin] = [await getSesion(), supabaseAdmin()];
  if (!admin) return new NextResponse('No disponible', { status: 503 });
  if (!sesion) return new NextResponse('Inicia sesión para ver el taller.', { status: 401 });
  const { data: t } = await admin.from('talleres').select('id, acceso, visible, video_ruta').eq('id', id).maybeSingle();
  if (!t?.video_ruta) return new NextResponse('No encontrado', { status: 404 });
  if (!(await accesoTaller(t as TallerAcceso, sesion)).acceso) return new NextResponse('No tienes acceso a este taller.', { status: 403 });
  const { data } = await admin.storage.from('materiales').createSignedUrl(t.video_ruta as string, 3 * 3600);
  if (!data?.signedUrl) return new NextResponse('No disponible', { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'private, no-store' } });
}
