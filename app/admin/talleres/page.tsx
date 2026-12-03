import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { precioTexto } from '@/lib/eventos/formato';
import { ACCESO_TALLER, type Taller } from '@/lib/talleres';

export const metadata: Metadata = { title: 'Talleres grabados | Administración' };
export const dynamic = 'force-dynamic';

export default async function TalleresAdminPage() {
  const admin = supabaseAdmin();
  const [{ data, error }, { data: compras }] = admin ? await Promise.all([
    admin.from('talleres').select('*').order('orden').order('creado_en', { ascending: false }),
    admin.from('compras_talleres').select('taller_id, monto_centavos, credito_centavos').eq('estado', 'pagada'),
  ]) : [{ data: null, error: null }, { data: null }];
  const talleres = (data as Taller[]) ?? [];
  const ventas = new Map<string, { n: number; total: number }>();
  for (const c of compras ?? []) {
    const v = ventas.get(c.taller_id as string) ?? { n: 0, total: 0 };
    ventas.set(c.taller_id as string, { n: v.n + 1, total: v.total + Number(c.monto_centavos ?? 0) });
  }

  return <>
    <header className="admin-cabecera">
      <h1>Talleres grabados</h1>
      <p>Videos cortos editados con su PDF, que se compran una vez y quedan para siempre en el portal del alumno. También pueden ser gratis o exclusivos para miembros.</p>
    </header>
    {faltaMigracion(error) && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}
    <div className="admin-barra-tabla">
      <p><strong>{talleres.length}</strong> {talleres.length === 1 ? 'taller' : 'talleres'}</p>
      <Link href="/admin/talleres/nuevo" className="btn btn-green btn-sm"><Plus size={16} aria-hidden="true" /> Nuevo taller</Link>
    </div>
    {talleres.length === 0 ? <p className="admin-vacio">Aún no hay talleres. Crea el primero con el video que edita Beto y su PDF.</p>
      : <div className="admin-tabla-contenedor"><table className="admin-tabla">
        <thead><tr><th>Taller</th><th>Acceso</th><th>Valor</th><th>Ventas</th><th>Estado</th></tr></thead>
        <tbody>{talleres.map(t => {
          const v = ventas.get(t.id) ?? { n: 0, total: 0 };
          return <tr key={t.id}>
            <td data-titulo="Taller"><Link href={`/admin/talleres/${t.id}`}><strong>{t.titulo}</strong></Link><small>/portal/talleres/{t.slug}{t.duracion ? ` · ${t.duracion}` : ''}</small></td>
            <td data-titulo="Acceso">{ACCESO_TALLER[t.acceso]}</td>
            <td data-titulo="Valor">{t.acceso === 'venta' ? precioTexto(t.precio_centavos) : '—'}</td>
            <td data-titulo="Ventas"><strong>{v.n}</strong>{v.total ? <small>{precioTexto(v.total)} con tarjeta</small> : null}</td>
            <td data-titulo="Estado">{t.visible ? 'Publicado' : <span className="admin-tenue">Oculto</span>}{!t.video_ruta && !t.video_url && <small className="admin-tenue">Sin video todavía</small>}</td>
          </tr>;
        })}</tbody>
      </table></div>}
  </>;
}
