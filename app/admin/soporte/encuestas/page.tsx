import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { encuestasRecientes, type EncuestaConTicket } from '@/lib/soporte-encuestas';
import { promedio } from '@/lib/resenas';
import Estrellas from '@/components/resenas/Estrellas';
import Hora from '@/components/soporte/Hora';

export const metadata: Metadata = { title: 'Encuestas de atención | Administración' };
export const dynamic = 'force-dynamic';

export default async function EncuestasSoportePage() {
  const admin = supabaseAdmin();
  if (!admin) return <p className="admin-vacio">Supabase no está conectado.</p>;
  let encuestas: EncuestaConTicket[] = [];
  let fallo = false;
  try { encuestas = await encuestasRecientes(admin); }
  catch (e) { console.error('Encuestas de soporte', e); fallo = true; }
  const semana = Date.now() - 7 * 86400000;
  const total = promedio(encuestas);
  const reciente = promedio(encuestas.filter(e => new Date(e.respondida_en).getTime() >= semana));

  return <>
    <p><Link href="/admin/soporte" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Soporte</Link></p>
    <header className="admin-cabecera">
      <h1>Encuestas de atención</h1>
      <p>Lo que opinan los alumnos cuando se cierra su consulta. Solo se ve aquí: no se publica en la web.</p>
    </header>
    {fallo ? <p className="auth-error" role="alert">No se pudieron leer las encuestas. Recarga la página en un momento.</p>
      : encuestas.length === 0 ? <p className="admin-vacio">Todavía no hay respuestas. Al cerrar una consulta, el alumno recibe la encuesta por correo y la ve en su portal.</p>
        : <>
          <div className="admin-panel">
            <p>Últimos 7 días: {reciente.total ? <><strong>{reciente.valor.toFixed(1)} de 5</strong> ({reciente.total} {reciente.total === 1 ? 'respuesta' : 'respuestas'})</> : 'sin respuestas'}</p>
            <p>En total: <strong>{total.valor.toFixed(1)} de 5</strong> ({total.total} {total.total === 1 ? 'respuesta' : 'respuestas'})</p>
          </div>
          <div className="admin-tabla-contenedor"><table className="admin-tabla soporte-tabla">
            <thead><tr><th>Consulta</th><th>Atención</th><th>Qué mejorar</th><th>Fecha</th></tr></thead>
            <tbody>{encuestas.map(e => <tr key={e.ticket_id}>
              <td data-titulo="Consulta"><Link href={`/admin/soporte/${e.ticket_id}`}><strong>#{e.numero} · {e.asunto}</strong></Link><small>{e.nombre || 'Alumno'} · {e.tema}</small></td>
              <td data-titulo="Atención"><Estrellas valor={e.calificacion} /></td>
              <td data-titulo="Qué mejorar">{e.mejorar || '—'}</td>
              <td data-titulo="Fecha"><Hora iso={e.respondida_en} /></td>
            </tr>)}</tbody>
          </table></div>
        </>}
  </>;
}
