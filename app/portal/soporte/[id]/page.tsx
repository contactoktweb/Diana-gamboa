import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ChevronRight, Lock, Tag } from 'lucide-react';
import Conversacion from '@/components/soporte/Conversacion';
import EncuestaAtencion from '@/components/soporte/EncuestaAtencion';
import ResponderTicket from '@/components/soporte/ResponderTicket';
import Refrescar from '@/components/soporte/Refrescar';
import Hora from '@/components/soporte/Hora';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import { adjuntosDeTicket } from '@/lib/soporte-adjuntos';
import { encuestaDeTicket } from '@/lib/soporte-encuestas';
import { CATEGORIAS_TICKET, ESTADO_TICKET_ALUMNO, type MensajeTicket, type Ticket } from '@/lib/soporte';

export const metadata: Metadata = { title: 'Consulta de soporte | Portal del Alumno' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

export default async function TicketPage({ params, searchParams }: Props) {
  const { id } = await params;
  const q = await searchParams;
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  if (!sesion || !admin || !esId(id)) notFound();
  // Solo las consultas de esta persona.
  const { data: t } = await admin.from('tickets').select('*').eq('id', id).eq('usuario_id', sesion.id).maybeSingle();
  if (!t) notFound();
  const ticket = t as Ticket;
  const { data: m } = await admin.from('tickets_mensajes').select('id, autor, texto, creado_en').eq('ticket_id', id).order('creado_en');
  const mensajes = (m ?? []) as MensajeTicket[];
  const adjuntos = await adjuntosDeTicket(admin, id);
  const cerrado = ticket.estado === 'cerrado';
  const encuesta = cerrado ? <EncuestaAtencion ticketId={ticket.id} previa={await encuestaDeTicket(admin, id)} /> : null;
  // Desde el correo de cierre se llega con ?encuesta=1: la encuesta va primero.
  const encuestaPrimero = q.encuesta === '1';

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal/soporte" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Soporte</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Consulta #{ticket.numero}</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow">Consulta #{ticket.numero}</p><h1>{ticket.asunto}</h1></div></div>
        <ul className="evento-datos">
          <li><Tag size={18} aria-hidden="true" /> {CATEGORIAS_TICKET[ticket.categoria]}</li>
          <li>{cerrado ? <Lock size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />} {ESTADO_TICKET_ALUMNO[ticket.estado]}</li>
        </ul>
      </div>
    </section>

    <div className="wrap lesson-body soporte-portal">
      {q.nueva === '1' && !cerrado && <p className="auth-ok" role="status"><CheckCircle2 size={18} aria-hidden="true" /> Recibimos tu consulta. Te avisaremos por correo cuando respondamos (revisa también la carpeta de spam).</p>}
      {encuestaPrimero && encuesta}
      <Conversacion mensajes={mensajes} yo="alumno" nombreAlumno={ticket.nombre} adjuntos={adjuntos} />
      {cerrado
        ? <>
        {!encuestaPrimero && encuesta}
        <div className="soporte-cerrado" role="status">
          <p><Lock size={18} aria-hidden="true" /> <span>Esta consulta se cerró{ticket.cerrado_en ? <> el <Hora iso={ticket.cerrado_en} /></> : ''}: el chat queda solo para leer.</span></p>
          <Link href="/portal/soporte" className="btn btn-outline btn-sm">Abrir una consulta nueva</Link>
        </div>
        </>
        : <>
          <ResponderTicket ticketId={ticket.id} />
          <Refrescar segundos={20} />
        </>}
    </div>
  </>;
}
