import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Film, FileText, ShoppingBag } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import { precioTexto } from '@/lib/eventos/formato';
import type { Taller } from '@/lib/talleres';
import FormTaller, { VideoTaller } from '@/components/admin/FormTaller';
import MaterialAdmin, { type MaterialFila } from '@/components/admin/MaterialAdmin';
import CopiarTexto from '@/components/admin/CopiarTexto';
import { urlDelSitio } from '@/lib/sitio';

export const dynamic = 'force-dynamic';

const fecha = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(d));

export default async function TallerAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = supabaseAdmin();
  if (!admin || !esId(id)) notFound();
  const [{ data: t }, { data: materiales }, { data: compras }, sitio] = await Promise.all([
    admin.from('talleres').select('*').eq('id', id).maybeSingle<Taller>(),
    admin.from('materiales').select('id, titulo, nombre_archivo, tamano').eq('taller_id', id).order('orden').order('creado_en'),
    admin.from('compras_talleres').select('id, nombre, correo, monto_centavos, credito_centavos, pagado_en, estado').eq('taller_id', id).in('estado', ['pagada', 'reembolsada']).order('pagado_en', { ascending: false }),
    urlDelSitio(),
  ]);
  if (!t) notFound();
  const pagadas = (compras ?? []).filter(c => c.estado === 'pagada');
  const total = pagadas.reduce((s, c) => s + Number(c.monto_centavos ?? 0), 0);
  const enlace = `${sitio}/portal/talleres/${t.slug}`;

  return <>
    <p><Link href="/admin/talleres" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Talleres grabados</Link></p>
    <header className="admin-cabecera"><h1>{t.titulo}</h1>
      <div className="enlace-compartir">
        <span>Enlace para compartir:</span>
        <a href={enlace} target="_blank" rel="noopener noreferrer"><strong>{enlace}</strong></a>
        <CopiarTexto texto={enlace} etiqueta="Copiar enlace" pequeno />
      </div>
    </header>

    <section className="cifras" aria-label="Cifras del taller">
      <div className="cifra"><span>Ventas</span><strong>{pagadas.length}</strong><small>{t.visible ? 'Publicado' : 'Oculto'}</small></div>
      <div className="cifra"><span>Ingresos con tarjeta</span><strong>{precioTexto(total)}</strong><small>Antes de la comisión de Stripe</small></div>
    </section>

    <section className="admin-panel">
      <h2><Film size={20} aria-hidden="true" /> Video del taller</h2>
      <VideoTaller tallerId={t.id} ruta={t.video_ruta} />
      {t.video_url && !t.video_ruta && <p className="admin-nota">Ahora se muestra el video del enlace: <a href={t.video_url} target="_blank" rel="noopener noreferrer">{t.video_url}</a></p>}
      {!t.video_url && !t.video_ruta && <p className="auth-error">Este taller todavía no tiene video: súbelo aquí o pega su enlace en el formulario.</p>}
    </section>

    <section className="admin-panel">
      <h2><FileText size={20} aria-hidden="true" /> PDF y archivos descargables</h2>
      <MaterialAdmin tallerId={t.id} materiales={(materiales ?? []) as MaterialFila[]} texto="El PDF del taller y otros archivos. Solo los descargan quienes tienen acceso, desde su portal (con enlaces que vencen a los pocos minutos)." />
    </section>

    <section className="admin-panel">
      <h2><ShoppingBag size={20} aria-hidden="true" /> Compras ({pagadas.length})</h2>
      {!compras?.length ? <p className="admin-vacio">Todavía nadie lo ha comprado.</p>
        : <div className="admin-tabla-contenedor"><table className="admin-tabla">
          <thead><tr><th>Nombre</th><th>Correo</th><th>Fecha (hora del Este)</th><th>Pago</th></tr></thead>
          <tbody>{compras.map(c => <tr key={c.id as string}>
            <td data-titulo="Nombre"><strong>{(c.nombre as string) || '—'}</strong>{c.estado === 'reembolsada' && <small className="admin-tenue">Reembolsada</small>}</td>
            <td data-titulo="Correo"><a href={`mailto:${c.correo}`}>{c.correo as string}</a></td>
            <td data-titulo="Fecha">{c.pagado_en ? fecha(c.pagado_en as string) : '—'}</td>
            <td data-titulo="Pago">{precioTexto(Number(c.monto_centavos ?? 0))}{Number(c.credito_centavos) > 0 && <small>+ {precioTexto(Number(c.credito_centavos))} de saldo a favor</small>}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>

    <FormTaller inicial={{ id: t.id, slug: t.slug, titulo: t.titulo, resumen: t.resumen, contenido: t.contenido, portada: t.portada, video_url: t.video_url, duracion: t.duracion, acceso: t.acceso, visible: t.visible, orden: t.orden, precio: t.precio_centavos ? (t.precio_centavos / 100).toFixed(2) : '' }} />
  </>;
}
