import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, LifeBuoy, MessageCircle } from 'lucide-react';
import NuevoTicket from '@/components/soporte/NuevoTicket';
import Hora from '@/components/soporte/Hora';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { faltaMigracion } from '@/lib/bd';
import { CATEGORIAS_TICKET, ESTADO_TICKET_ALUMNO, MAX_TICKETS_ABIERTOS, esCategoria, type Ticket } from '@/lib/soporte';

export const metadata: Metadata = { title: 'Soporte | Portal del Alumno' };
export const dynamic = 'force-dynamic';

export default async function SoportePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  let tickets: Ticket[] = [];
  let disponible = Boolean(admin);
  if (sesion && admin) {
    const { data, error } = await admin.from('tickets').select('*').eq('usuario_id', sesion.id).order('actualizado_en', { ascending: false }).limit(50);
    if (error) { disponible = false; if (!faltaMigracion(error)) console.error('Soporte: no se pudieron leer las consultas', error.message); }
    tickets = (data ?? []) as Ticket[];
  }
  const abiertos = tickets.filter(t => t.estado !== 'cerrado').length;
  // Enlaces desde otras páginas pueden traer el tema y el asunto ya escritos (por ejemplo, «Soy miembro del canal de YouTube»).
  const categoria = esCategoria(q.tema) ? q.tema : 'otro';
  const asunto = (q.asunto ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Soporte</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow"><LifeBuoy size={14} aria-hidden="true" /> Estamos para ayudarte</p><h1>Soporte técnico</h1></div></div>
        <p className="lead-sm">¿Algo no funciona, tienes una duda con un pago o no pudiste entrar a una clase? Escríbenos: te respondemos aquí y te avisamos por correo. La respuesta puede tardar desde unos minutos hasta 2 días. Este espacio es para problemas técnicos; las preguntas de trading se resuelven en las clases, los lives y los talleres.</p>
      </div>
    </section>

    <div className="wrap lesson-body soporte-portal">
      {!disponible ? <p className="evento-acceso">El soporte por chat se habilita muy pronto. Mientras tanto, escríbenos a <a href="mailto:hola@dianagamboa.com">hola@dianagamboa.com</a>.</p> : <>
        {tickets.length > 0 && <section aria-labelledby="consultas-titulo">
          <h2 id="consultas-titulo">Tus consultas</h2>
          <ul className="soporte-lista">{tickets.map(t => <li key={t.id}>
            <Link href={`/portal/soporte/${t.id}`} className={`soporte-ticket es-${t.estado}`}>
              <MessageCircle size={22} aria-hidden="true" />
              <span>
                <strong>{t.asunto}</strong>
                <small>#{t.numero} · {CATEGORIAS_TICKET[t.categoria]} · <Hora iso={t.actualizado_en} /></small>
              </span>
              <span className={`admin-insignia soporte-estado es-${t.estado}`}>{ESTADO_TICKET_ALUMNO[t.estado]}</span>
            </Link>
          </li>)}</ul>
        </section>}

        <section aria-labelledby="nueva-titulo" className="soporte-nueva-seccion">
          <h2 id="nueva-titulo">{tickets.length ? 'Abrir una consulta nueva' : 'Escríbenos'}</h2>
          {abiertos >= MAX_TICKETS_ABIERTOS
            ? <p className="evento-nota">Tienes {abiertos} consultas abiertas. Escribe en una de ellas (o cierra las que ya se resolvieron) para abrir otra.</p>
            : <NuevoTicket categoria={categoria} asunto={asunto} />}
        </section>
      </>}
    </div>
  </>;
}
