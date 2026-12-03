import { NextResponse } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { accesoEvento, accesoTaller, type TallerAcceso } from '@/lib/acceso';
import { esId } from '@/lib/bd';

export const dynamic = 'force-dynamic';

/**
 * Descarga de un archivo de una clase o de un taller. Solo para quien tiene acceso:
 * se comprueba aquí y se entrega un enlace firmado que vence en 2 minutos.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  if (!esId(id)) return new NextResponse('Archivo no encontrado', { status: 404 });
  const sesion = await getSesion();
  if (!sesion) return NextResponse.redirect(new URL(`/ingresar?next=${encodeURIComponent(url.pathname)}`, url));
  const admin = supabaseAdmin();
  if (!admin) return new NextResponse('No disponible', { status: 503 });
  const { data: m } = await admin.from('materiales').select('evento_id, taller_id, ruta, nombre_archivo').eq('id', id).maybeSingle();
  if (!m) return new NextResponse('Archivo no encontrado', { status: 404 });

  let permitido = false;
  if (m.evento_id) permitido = await accesoEvento(m.evento_id as string, sesion);
  else if (m.taller_id) {
    const { data: t } = await admin.from('talleres').select('id, acceso, visible').eq('id', m.taller_id).maybeSingle<TallerAcceso>();
    permitido = Boolean(t && (await accesoTaller(t, sesion)).acceso);
  }
  if (!permitido) return new NextResponse('Este archivo es solo para quienes tienen acceso a la clase.', { status: 403 });

  const { data, error } = await admin.storage.from('materiales').createSignedUrl(m.ruta as string, 120, { download: (m.nombre_archivo as string) || true });
  if (error || !data?.signedUrl) return new NextResponse('No se pudo preparar la descarga. Inténtalo de nuevo.', { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
}
