import { NextResponse } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { accesoEvento } from '@/lib/acceso';
import { esId } from '@/lib/bd';
import { urlReproduccion, zoomApiActiva } from '@/lib/zoom';

export const dynamic = 'force-dynamic';

/**
 * Video de una grabación de la clase. Solo para los inscritos con pago aprobado (y el equipo).
 * Las de la nube de Zoom se entregan con la dirección temporal y firmada de Zoom: el reproductor
 * de la web la abre sin que el alumno vea el enlace de la reunión ni las credenciales.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  if (!esId(id)) return new NextResponse('Grabación no encontrada', { status: 404 });
  const sesion = await getSesion();
  if (!sesion) return NextResponse.redirect(new URL(`/ingresar?next=${encodeURIComponent(url.pathname)}`, url));
  const admin = supabaseAdmin();
  if (!admin) return new NextResponse('No disponible', { status: 503 });
  const { data: g } = await admin.from('grabaciones').select('evento_id, origen, reunion_uuid, archivo_id, enlace, visible').eq('id', id).maybeSingle();
  if (!g || (!g.visible && sesion.perfil?.rol !== 'admin')) return new NextResponse('Grabación no encontrada', { status: 404 });
  if (!(await accesoEvento(g.evento_id as string, sesion))) return new NextResponse('Esta grabación es solo para los inscritos de la clase.', { status: 403 });

  const sinCache = { 'Cache-Control': 'private, no-store' };
  if (g.origen === 'enlace') return NextResponse.redirect(g.enlace as string, { headers: sinCache });
  if (!zoomApiActiva || !g.reunion_uuid || !g.archivo_id) return new NextResponse('La grabación no está disponible en este momento.', { status: 503 });
  try {
    return NextResponse.redirect(await urlReproduccion(g.reunion_uuid as string, g.archivo_id as string), { headers: sinCache });
  } catch (e) {
    console.error('Grabación de Zoom no disponible', id, e);
    return new NextResponse((e as Error).message || 'La grabación no está disponible en este momento.', { status: 502, headers: sinCache });
  }
}
