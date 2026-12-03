import { NextResponse } from 'next/server';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import type { Adjunto } from '@/lib/resenas';

export const dynamic = 'force-dynamic';

/**
 * Archivo adjunto de una reseña. Si la reseña está aprobada lo ve cualquiera (está publicada);
 * si no, solo su autor y la administración. Se entrega con un enlace que vence en 5 minutos.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const i = Number(n);
  if (!esId(id) || !Number.isInteger(i) || i < 0 || i > 9) return new NextResponse('No encontrado', { status: 404 });
  const admin = supabaseAdmin();
  if (!admin) return new NextResponse('No disponible', { status: 503 });
  const { data: r } = await admin.from('resenas').select('usuario_id, estado, adjuntos').eq('id', id).maybeSingle();
  const adjunto = (r?.adjuntos as Adjunto[] | undefined)?.[i];
  if (!r || !adjunto) return new NextResponse('No encontrado', { status: 404 });
  if (r.estado !== 'aprobada') {
    const sesion = await getSesion();
    if (!sesion || (sesion.id !== r.usuario_id && sesion.perfil?.rol !== 'admin')) return new NextResponse('No encontrado', { status: 404 });
  }
  const { data } = await admin.storage.from('resenas').createSignedUrl(adjunto.ruta, 300);
  if (!data?.signedUrl) return new NextResponse('No disponible', { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'private, no-store' } });
}
