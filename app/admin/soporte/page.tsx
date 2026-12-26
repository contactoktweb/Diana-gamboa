import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { CATEGORIAS_TICKET, ESTADO_TICKET_ADMIN, type EstadoTicket, type Ticket } from '@/lib/soporte';
import Hora from '@/components/soporte/Hora';
import Refrescar from '@/components/soporte/Refrescar';

export const metadata: Metadata = { title: 'Soporte | Administración' };
export const dynamic = 'force-dynamic';

const PESTANAS: { estado: EstadoTicket; texto: string; vacio: string }[] = [
  { estado: 'abierto', texto: 'Por responder', vacio: 'No hay consultas por responder. Cuando un alumno escriba, te llega un correo y aparece aquí.' },
  { estado: 'respondido', texto: 'Respondidas', vacio: 'No hay consultas esperando al alumno.' },
  { estado: 'cerrado', texto: 'Cerradas', vacio: 'Todavía no hay consultas cerradas.' },
];

export default async function SoporteAdminPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const q = await searchParams;
  const estado: EstadoTicket = PESTANAS.some(p => p.estado === q.estado) ? (q.estado as EstadoTicket) : 'abierto';
  const admin = supabaseAdmin();
  if (!admin) return <p className="admin-vacio">Supabase no está conectado.</p>;

  const [lista, ...conteos] = await Promise.all([
    admin.from('tickets').select('*').eq('estado', estado).order('actualizado_en', { ascending: false }).limit(200),
    ...PESTANAS.map(p => admin.from('tickets').select('id', { count: 'exact', head: true }).eq('estado', p.estado)),
  ]);
  const sinTabla = faltaMigracion(lista.error);
  const tickets = (lista.data ?? []) as Ticket[];

  return <>
    <header className="admin-cabecera">
      <h1>Soporte</h1>
      <p>Las consultas de los alumnos. Cada respuesta tuya les llega por correo y la ven en su portal; cuando ellos escriben, te llega un correo a ti. Al cerrar una consulta, el chat queda solo para leer.</p>
    </header>

    {sinTabla && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}

    <nav className="admin-pestanas" aria-label="Estado de las consultas">
      {PESTANAS.map((p, i) => <Link key={p.estado} href={`/admin/soporte?estado=${p.estado}`} aria-current={p.estado === estado ? 'page' : undefined}>
        {p.texto} <span>{conteos[i].count ?? 0}</span></Link>)}
      <Link href="/admin/soporte/encuestas" className="admin-pestanas-externo">Encuestas</Link>
      <Link href="/admin/creditos" className="admin-pestanas-externo">Saldo a favor</Link>
    </nav>

    {!sinTabla && (tickets.length === 0
      ? <p className="admin-vacio">{PESTANAS.find(p => p.estado === estado)!.vacio}</p>
      : <div className="admin-tabla-contenedor"><table className="admin-tabla soporte-tabla">
        <thead><tr><th>Consulta</th><th>Alumno</th><th>Tema</th><th>{estado === 'abierto' ? 'Esperando desde' : 'Última actividad'}</th><th></th></tr></thead>
        <tbody>{tickets.map(t => <tr key={t.id}>
          <td data-titulo="Consulta"><Link href={`/admin/soporte/${t.id}`}><strong>#{t.numero} · {t.asunto}</strong></Link></td>
          <td data-titulo="Alumno">{t.nombre || '—'}<small>{t.correo}</small></td>
          <td data-titulo="Tema">{CATEGORIAS_TICKET[t.categoria]}</td>
          <td data-titulo="Fecha"><Hora iso={t.actualizado_en} /><small>{ESTADO_TICKET_ADMIN[t.estado]}</small></td>
          <td><Link href={`/admin/soporte/${t.id}`} className="btn btn-outline btn-sm btn-mini">{estado === 'abierto' ? 'Responder' : 'Abrir'}</Link></td>
        </tr>)}</tbody>
      </table></div>)}
    <Refrescar segundos={60} />
  </>;
}
