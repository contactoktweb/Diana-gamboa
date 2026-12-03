import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, Clock3, Crown, UserRound } from 'lucide-react';
import SolicitarClase, { RetirarSolicitud } from '@/components/clases-privadas/SolicitarClase';
import Hora from '@/components/soporte/Hora';
import { Parrafos } from '@/lib/contenido/texto';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ajustesMembresia, ajustesPrivadas } from '@/lib/ajustes';
import { conDescuento, esMiembro } from '@/lib/membresia';
import { fechaEvento, precioTexto, type Evento } from '@/lib/eventos/formato';
import { ESTADO_SOLICITUD, MAX_SOLICITUDES_PENDIENTES, type EstadoSolicitud } from '@/lib/clases-privadas';

export const metadata: Metadata = { title: 'Clases privadas 1 a 1 | Portal del Alumno' };
export const dynamic = 'force-dynamic';

interface Solicitud { id: string; tema: string; estado: EstadoSolicitud; creado_en: string; evento_id: string | null }
interface Clase { evento_id: string; tema: string; duracion_min: number }

export default async function ClasesPrivadasPage() {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  const correo = (sesion?.perfil?.correo || sesion?.correo || '').toLowerCase();
  const [ajustes, membresia, miembro] = await Promise.all([ajustesPrivadas(), ajustesMembresia(), sesion ? esMiembro(sesion.id) : false]);

  // Sus clases (por cuenta o por correo) y sus solicitudes. Si las tablas aún no existen, todo queda vacío.
  let clases: (Clase & { evento: Evento; confirmada: boolean })[] = [];
  let solicitudes: Solicitud[] = [];
  if (sesion && admin) {
    const [porCuenta, porCorreo, sol] = await Promise.all([
      admin.from('clases_privadas').select('evento_id, tema, duracion_min').eq('usuario_id', sesion.id),
      correo ? admin.from('clases_privadas').select('evento_id, tema, duracion_min').eq('correo', correo) : Promise.resolve({ data: [] as Clase[] }),
      admin.from('solicitudes_privadas').select('id, tema, estado, creado_en, evento_id').eq('usuario_id', sesion.id).order('creado_en', { ascending: false }).limit(20),
    ]);
    solicitudes = (sol.data ?? []) as Solicitud[];
    const filas = new Map<string, Clase>([...(porCuenta.data ?? []), ...(porCorreo.data ?? [])].map(c => [c.evento_id as string, c as Clase]));
    const ids = [...filas.keys()];
    if (ids.length) {
      const [{ data: eventos }, { data: pagadas }] = await Promise.all([
        admin.from('eventos_privados').select('*').in('id', ids).eq('visible', true),
        // Una clase privada tiene un solo cupo y solo la puede tomar esta persona.
        admin.from('inscripciones').select('evento_id').in('evento_id', ids).in('estado', ['pagada', 'verificacion']),
      ]);
      const confirmadas = new Set((pagadas ?? []).map(p => p.evento_id as string));
      clases = ((eventos ?? []) as Evento[]).map(e => ({ ...filas.get(e.id)!, evento: e, confirmada: confirmadas.has(e.id) }))
        .sort((a, b) => (a.evento.hora_inicio ?? a.evento.fecha ?? '').localeCompare(b.evento.hora_inicio ?? b.evento.fecha ?? ''));
    }
  }
  const ahora = new Date().toISOString();
  const pasada = (e: Evento) => Boolean(e.hora_inicio ? e.hora_inicio < ahora : e.fecha && e.fecha < ahora.slice(0, 10));
  const proximas = clases.filter(c => !pasada(c.evento));
  const anteriores = clases.filter(c => pasada(c.evento)).reverse();
  const pendientes = solicitudes.filter(s => s.estado === 'pendiente').length;
  const pct = membresia.descuento_privadas;

  const tarjeta = (c: (typeof clases)[number], anterior: boolean) => <li key={c.evento.id} className={`privada-tarjeta ${c.confirmada ? 'es-confirmada' : 'es-por-confirmar'}`}>
    <div>
      <h3>{c.evento.titulo}</h3>
      <p className="evento-fecha"><CalendarDays size={16} aria-hidden="true" /> {c.evento.hora_inicio ? <Hora iso={c.evento.hora_inicio} tipo="larga" /> : fechaEvento(c.evento)}</p>
      <p className="evento-fecha"><Clock3 size={16} aria-hidden="true" /> {c.duracion_min} minutos</p>
      {c.tema && <p className="privada-tema">{c.tema.length > 180 ? `${c.tema.slice(0, 180)}…` : c.tema}</p>}
    </div>
    <div className="privada-tarjeta-pie">
      <span className={`admin-insignia ${c.confirmada ? 'es-aprobada' : 'es-pendiente'}`}>{c.confirmada ? (anterior ? 'Tomada' : 'Confirmada') : anterior ? 'Sin confirmar' : 'Falta confirmar'}</span>
      <Link href={`/portal/eventos/${c.evento.slug}`} className={`btn btn-sm ${c.confirmada ? 'btn-outline' : 'btn-green'}`}>
        {c.confirmada ? (anterior ? 'Grabación y material' : 'Ver mi clase') : 'Confirmar mi clase'} <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  </li>;

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Clases privadas</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow"><UserRound size={14} aria-hidden="true" /> Clases privadas 1 a 1</p><h1>Una clase solo para ti</h1></div></div>
        <p className="lead-sm">Por Zoom, con Diana, sobre el tema que necesites. Queda grabada en tu portal junto con el material.</p>
      </div>
    </section>

    <div className="wrap lesson-body soporte-portal">
      {proximas.length > 0 && <section aria-labelledby="proximas-titulo">
        <h2 id="proximas-titulo">Tus próximas clases</h2>
        <ul className="privada-lista">{proximas.map(c => tarjeta(c, false))}</ul>
      </section>}

      <section className="soporte-nueva-seccion" aria-labelledby="pedir-titulo">
        <h2 id="pedir-titulo">Pide tu clase</h2>
        <div className="privada-descripcion"><Parrafos texto={ajustes.descripcion} /></div>
        <ul className="privada-precio">
          {ajustes.precio_centavos > 0
            ? <li><CheckCircle2 size={18} aria-hidden="true" /> Valor de referencia: <strong>{precioTexto(ajustes.precio_centavos)}</strong> por una clase de {ajustes.duracion_min} minutos.</li>
            : <li><CheckCircle2 size={18} aria-hidden="true" /> El valor depende del tema y la duración: Diana te lo confirma al programar la clase.</li>}
          {pct > 0 && (miembro
            ? <li><Crown size={18} aria-hidden="true" /> Como miembro tienes {pct} % de descuento{ajustes.precio_centavos > 0 ? <>: pagas <strong>{precioTexto(conDescuento(ajustes.precio_centavos, pct))}</strong></> : ''}.</li>
            : membresia.activa && <li><Crown size={18} aria-hidden="true" /> Los miembros tienen {pct} % de descuento. <Link href="/portal/membresia">Conoce la membresía</Link></li>)}
        </ul>
        {!ajustes.abiertas
          ? <p className="evento-nota">Por ahora no estamos recibiendo solicitudes. Si quieres que te avisemos cuando abran, escríbenos desde <Link href="/portal/soporte">Soporte</Link>.</p>
          : pendientes >= MAX_SOLICITUDES_PENDIENTES
            ? <p className="evento-nota">Ya tienes solicitudes en revisión. Diana te escribirá muy pronto para acordar la fecha.</p>
            : <SolicitarClase telefono={sesion?.perfil?.telefono ?? ''} />}
      </section>

      {solicitudes.length > 0 && <section aria-labelledby="solicitudes-titulo">
        <h2 id="solicitudes-titulo">Tus solicitudes</h2>
        <ul className="privada-solicitudes">{solicitudes.map(s => <li key={s.id}>
          <span>
            <strong>{s.tema.length > 120 ? `${s.tema.slice(0, 120)}…` : s.tema}</strong>
            <small>Enviada el <Hora iso={s.creado_en} />{s.estado === 'pendiente' ? ' · Diana te escribirá para acordar la fecha' : s.estado === 'programada' ? ' · la clase está arriba, en tus clases' : ''}</small>
          </span>
          <span className="privada-solicitud-acciones">
            <span className={`admin-insignia ${s.estado === 'programada' ? 'es-aprobada' : s.estado === 'pendiente' ? 'es-pendiente' : 'es-rechazada'}`}>{ESTADO_SOLICITUD[s.estado]}</span>
            {s.estado === 'pendiente' && <RetirarSolicitud id={s.id} />}
          </span>
        </li>)}</ul>
      </section>}

      {anteriores.length > 0 && <section aria-labelledby="anteriores-titulo">
        <h2 id="anteriores-titulo">Clases anteriores</h2>
        <ul className="privada-lista">{anteriores.map(c => tarjeta(c, true))}</ul>
      </section>}
    </div>
  </>;
}
