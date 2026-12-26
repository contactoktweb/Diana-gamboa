import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Mail, MessageCircle } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esId } from '@/lib/bd';
import { adjuntosDeTicket } from '@/lib/soporte-adjuntos';
import { encuestaDeTicket } from '@/lib/soporte-encuestas';
import { saldoDe } from '@/lib/creditos';
import { precioTexto } from '@/lib/eventos/formato';
import { enlaceWhatsApp } from '@/lib/telefono';
import { CATEGORIAS_TICKET, ESTADO_TICKET_ADMIN, type MensajeTicket, type Ticket } from '@/lib/soporte';
import Estrellas from '@/components/resenas/Estrellas';
import Conversacion from '@/components/soporte/Conversacion';
import Refrescar from '@/components/soporte/Refrescar';
import Hora from '@/components/soporte/Hora';
import ResponderSoporte from '@/components/admin/ResponderSoporte';
import DarCredito from '@/components/admin/DarCredito';

export const metadata: Metadata = { title: 'Consulta de soporte | Administración' };
export const dynamic = 'force-dynamic';

const ESTADO_COMPRA: Record<string, string> = {
  pagada: 'Pagada', verificacion: 'Pago por verificar', reembolsada: 'Reembolsada', pendiente: 'Sin pagar', cancelada: 'Cancelada', preinscrita: 'Preinscrita', espera: 'Lista de espera',
};

interface Compra { clave: string; titulo: string; enlace: string; estado: string; monto: number; fecha: string }

export default async function TicketAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = supabaseAdmin();
  if (!admin || !esId(id)) notFound();
  const { data: t } = await admin.from('tickets').select('*').eq('id', id).maybeSingle();
  if (!t) notFound();
  const ticket = t as Ticket;
  const usuario = ticket.usuario_id;

  const [{ data: m }, { data: perfil }, saldo, inscripciones, compras, adjuntos, encuesta] = await Promise.all([
    admin.from('tickets_mensajes').select('id, autor, texto, creado_en').eq('ticket_id', id).order('creado_en'),
    usuario ? admin.from('perfiles').select('*').eq('id', usuario).maybeSingle() : Promise.resolve({ data: null }),
    usuario ? saldoDe(usuario) : 0,
    usuario ? admin.from('inscripciones').select('id, evento_id, estado, monto_centavos, creado_en').eq('usuario_id', usuario).in('estado', ['pagada', 'verificacion', 'reembolsada']).order('creado_en', { ascending: false }).limit(8).then(r => r.data ?? []) : [],
    usuario ? admin.from('compras_talleres').select('id, taller_id, estado, monto_centavos, credito_centavos, creado_en').eq('usuario_id', usuario).in('estado', ['pagada', 'reembolsada']).order('creado_en', { ascending: false }).limit(8).then(r => r.data ?? []) : [],
    adjuntosDeTicket(admin, id),
    ticket.estado === 'cerrado' ? encuestaDeTicket(admin, id) : null,
  ]);
  const mensajes = (m ?? []) as MensajeTicket[];
  const telefono = (perfil?.telefono as string | null | undefined) ?? null;

  // Lo que ha comprado el alumno (para decidir entre devolución y saldo a favor).
  const eventosIds = [...new Set(inscripciones.map(i => i.evento_id as string))];
  const talleresIds = [...new Set(compras.map(c => c.taller_id as string))];
  const [{ data: ev }, { data: ta }] = await Promise.all([
    eventosIds.length ? admin.from('eventos_privados').select('*').in('id', eventosIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    talleresIds.length ? admin.from('talleres').select('id, titulo').in('id', talleresIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const titulos = new Map<string, string>([
    ...(ev ?? []).map(e => [e.id as string, e.privada ? 'Clase privada 1 a 1' : (e.titulo as string)] as [string, string]),
    ...(ta ?? []).map(x => [x.id as string, `Taller: ${x.titulo as string}`] as [string, string]),
  ]);
  const historial: Compra[] = [
    ...inscripciones.map(i => ({ clave: `i${i.id as string}`, titulo: titulos.get(i.evento_id as string) ?? 'Evento', enlace: `/admin/eventos/${i.evento_id as string}`, estado: i.estado as string, monto: Number(i.monto_centavos ?? 0), fecha: i.creado_en as string })),
    ...compras.map(c => ({ clave: `c${c.id as string}`, titulo: titulos.get(c.taller_id as string) ?? 'Taller', enlace: `/admin/talleres/${c.taller_id as string}`, estado: c.estado as string, monto: Number(c.monto_centavos ?? 0) + Number(c.credito_centavos ?? 0), fecha: c.creado_en as string })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);

  return <>
    <p><Link href={`/admin/soporte?estado=${ticket.estado}`} className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Soporte</Link></p>
    <header className="admin-cabecera">
      <h1>#{ticket.numero} · {ticket.asunto}</h1>
      <p>{CATEGORIAS_TICKET[ticket.categoria]} · <span className={`admin-insignia soporte-estado es-${ticket.estado}`}>{ESTADO_TICKET_ADMIN[ticket.estado]}</span> · abierta el <Hora iso={ticket.creado_en} /></p>
    </header>

    <div className="soporte-admin">
      <div className="soporte-admin-chat">
        <Conversacion mensajes={mensajes} yo="soporte" nombreAlumno={ticket.nombre} adjuntos={adjuntos} />
        {encuesta && <section className="admin-panel">
          <h2>Encuesta de atención</h2>
          <p><Estrellas valor={encuesta.calificacion} /></p>
          <p>{encuesta.mejorar ? <><strong>Qué mejorar:</strong> {encuesta.mejorar}</> : 'No escribió qué mejorar.'}</p>
        </section>}
        <ResponderSoporte ticketId={ticket.id} cerrado={ticket.estado === 'cerrado'} />
      </div>

      <aside className="soporte-admin-alumno" aria-label="Datos del alumno">
        <section className="admin-panel">
          <h2>{ticket.nombre || 'Alumno'}</h2>
          <p><a href={`mailto:${ticket.correo}`}><Mail size={14} aria-hidden="true" /> {ticket.correo}</a></p>
          {telefono && <p><a href={enlaceWhatsApp(telefono)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} aria-hidden="true" /> {telefono} (WhatsApp)</a></p>}
          {usuario && <p>Saldo a favor: <strong>{precioTexto(saldo)}</strong></p>}
          {!usuario && <p className="admin-nota">La cuenta de este alumno ya no existe.</p>}
        </section>

        {usuario && <section className="admin-panel">
          <h2>Sus compras</h2>
          {historial.length === 0
            ? <p className="admin-nota">Todavía no ha comprado nada.</p>
            : <ul className="soporte-compras">{historial.map(c => <li key={c.clave}>
              <Link href={c.enlace}>{c.titulo}</Link>
              <small>{ESTADO_COMPRA[c.estado] ?? c.estado} · {c.monto ? precioTexto(c.monto) : 'sin costo'} · <Hora iso={c.fecha} /></small>
            </li>)}</ul>}
          <p className="admin-nota">Las devoluciones de dinero se hacen desde Stripe. Si el alumno prefiere, dale saldo a favor:</p>
          <DarCredito ticketId={ticket.id} abierto={ticket.categoria === 'reembolso'} />
        </section>}
      </aside>
    </div>
    {ticket.estado !== 'cerrado' && <Refrescar segundos={30} />}
  </>;
}
