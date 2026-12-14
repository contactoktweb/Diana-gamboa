import { NextResponse } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';

export const dynamic = 'force-dynamic';

/** PDF de una propuesta de mentoría: solo para el alumno a quien va dirigida y para la administración. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  if (!esId(id)) return new NextResponse('Archivo no encontrado', { status: 404 });
  const sesion = await getSesion();
  if (!sesion) return NextResponse.redirect(new URL(`/ingresar?next=${encodeURIComponent(url.pathname)}`, url));
  const admin = supabaseAdmin();
  if (!admin) return new NextResponse('No disponible', { status: 503 });
  const { data: p } = await admin.from('mentoria_propuestas').select('solicitud_id, pdf_ruta, pdf_nombre').eq('id', id).maybeSingle();
  if (!p?.pdf_ruta) return new NextResponse('Archivo no encontrado', { status: 404 });
  if (sesion.perfil?.rol !== 'admin') {
    const { data: s } = await admin.from('solicitudes_privadas').select('id').eq('id', p.solicitud_id).eq('usuario_id', sesion.id).maybeSingle();
    if (!s) return new NextResponse('Este documento es solo para el alumno de la propuesta.', { status: 403 });
  }
  const { data, error } = await admin.storage.from('materiales').createSignedUrl(p.pdf_ruta as string, 120, { download: (p.pdf_nombre as string) || true });
  if (error || !data?.signedUrl) return new NextResponse('No se pudo preparar la descarga. Inténtalo de nuevo.', { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'no-store' } });
}
