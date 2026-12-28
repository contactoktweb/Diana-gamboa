import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, Clock3, CreditCard, FileDown, Globe2, MessageCircleQuestion, PlayCircle, UserRound, Video } from 'lucide-react';
import Hora from '@/components/soporte/Hora';
import CuestionarioMentoria from '@/components/mentorias/CuestionarioMentoria';
import { BotonSolicitar, ConfirmarHorario, PagarPropuesta, ResponderInformacion, ResponderPropuesta, RetirarSolicitud } from '@/components/mentorias/AccionesMentoria';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ajustesPrivadas } from '@/lib/ajustes';
import { fechaEvento, precioTexto, type Evento } from '@/lib/eventos/formato';
import { nombreZona } from '@/lib/clases-privadas';
import { ESTADO_ALUMNO, PASOS_ALUMNO, SESION_INICIAL, esActiva, pasoActual, type Cuestionario, type EstadoAlumno } from '@/lib/mentorias';
import { clasesDeSolicitud, estadoAlumno, type ClaseMentoria, type Propuesta, type SolicitudMentoria } from '@/lib/mentorias-servidor';
import { cuandoEnZona } from '@/lib/clases-privadas-servidor';
import { stripe } from '@/lib/stripe';
import { conciliarSesion } from '@/lib/pagos/conciliar';

export const metadata: Metadata = { title: 'Mentorías 1:1 | Portal del Alumno' };
export const dynamic = 'force-dynamic';

interface Clase { evento_id: string; tema: string; duracion_min: number; solicitud_id: string | null }

export default async function MentoriasPage({ searchParams }: { searchParams: Promise<{ pago?: string; session_id?: string }> }) {
  const sesion = await getSesion();
  // Regreso del pago del programa: si el aviso de Stripe aún no llegó, el pago se registra ahora.
  const q = await searchParams;
  const st = stripe();
  if (sesion && st && q.pago === 'ok' && /^cs_[A-Za-z0-9_]+$/.test(q.session_id ?? '')) {
    try {
      const pago = await st.checkout.sessions.retrieve(q.session_id!);
      if (pago.metadata?.mentoria_propuesta) await conciliarSesion(pago);
    } catch (e) { console.error('No se pudo revisar el pago de la mentoría', e); }
  }
  const admin = supabaseAdmin();
  const correo = (sesion?.perfil?.correo || sesion?.correo || '').toLowerCase();
  const ajustes = await ajustesPrivadas();

  // Solicitudes del alumno. Antes de ejecutar supabase/mentorias.sql no existe «etapa»: se tratan como en revisión.
  let solicitudes: SolicitudMentoria[] = [];
  if (sesion && admin) {
    const { data } = await admin.from('solicitudes_privadas').select('*').eq('usuario_id', sesion.id).order('creado_en', { ascending: false }).limit(20);
    solicitudes = ((data ?? []) as SolicitudMentoria[]).map(s => ({
      ...s, etapa: s.etapa ?? (s.estado === 'pendiente' ? 'recibida' : s.estado === 'descartada' ? 'cerrada' : 'finalizada'),
      instrumentos: s.instrumentos ?? [], areas: s.areas ?? [],
    }));
  }
  const activa = solicitudes.find(s => esActiva(s.etapa)) ?? null;
  const anteriores = solicitudes.filter(s => s !== activa).slice(0, 10);

  // Clases, propuesta y estado de la mentoría activa.
  let clasesMentoria: ClaseMentoria[] = [];
  let propuesta: Propuesta | null = null;
  if (activa && admin) {
    [clasesMentoria, propuesta] = await Promise.all([
      clasesDeSolicitud(admin, activa.id).catch(() => []),
      admin.from('mentoria_propuestas').select('*').eq('solicitud_id', activa.id).in('estado', ['enviada', 'aceptada', 'pagada']).order('creado_en', { ascending: false }).limit(1).maybeSingle()
        .then(r => (r.data as Propuesta | null) ?? null, () => null),
    ]);
  }
  const estado: EstadoAlumno | null = activa ? estadoAlumno(activa, clasesMentoria) : null;

  // Clases privadas que no son de la mentoría activa (las de antes, o de mentorías ya terminadas).
  let otrasClases: (Clase & { evento: Evento; confirmada: boolean })[] = [];
  if (sesion && admin) {
    const [porCuenta, porCorreo] = await Promise.all([
      admin.from('clases_privadas').select('evento_id, tema, duracion_min, solicitud_id').eq('usuario_id', sesion.id),
      correo ? admin.from('clases_privadas').select('evento_id, tema, duracion_min, solicitud_id').eq('correo', correo) : Promise.resolve({ data: [] as Clase[] }),
    ]);
    const filas = new Map<string, Clase>([...(porCuenta.data ?? []), ...(porCorreo.data ?? [])]
      .filter(c => !activa || c.solicitud_id !== activa.id).map(c => [c.evento_id as string, c as Clase]));
    const ids = [...filas.keys()];
    if (ids.length) {
      const [{ data: eventos }, { data: pagadas }] = await Promise.all([
        admin.from('eventos_privados').select('*').in('id', ids).eq('visible', true),
        admin.from('inscripciones').select('evento_id').in('evento_id', ids).in('estado', ['pagada', 'verificacion']),
      ]);
      const confirmadas = new Set((pagadas ?? []).map(p => p.evento_id as string));
      otrasClases = ((eventos ?? []) as Evento[]).map(e => ({ ...filas.get(e.id)!, evento: e, confirmada: confirmadas.has(e.id) }))
        .sort((a, b) => (b.evento.hora_inicio ?? b.evento.fecha ?? '').localeCompare(a.evento.hora_inicio ?? a.evento.fecha ?? ''));
    }
  }

  // Mentorías apagadas: solo entra quien ya tiene una solicitud activa o clases privadas.
  if (!ajustes.activas && !activa && !otrasClases.length) redirect('/portal');

  const ahora = new Date().toISOString();
  const yaPaso = (c: { hora_inicio: string | null; fecha: string | null; duracion_min?: number }) =>
    c.hora_inicio ? new Date(c.hora_inicio).getTime() + (c.duracion_min ?? 60) * 60000 < Date.now() : Boolean(c.fecha && c.fecha < ahora.slice(0, 10));
  const zona = activa?.zona || 'America/New_York';
  const cuando = (iso: string | null) => (iso ? `${cuandoEnZona(iso, zona)} (hora de ${nombreZona(zona)})` : 'Fecha por definir');

  const sesionInicial = clasesMentoria.find(c => c.tipo === 'sesion_inicial' && !c.cancelada) ?? null;
  const clasesPrograma = clasesMentoria.filter(c => c.tipo === 'clase');
  const proximas = clasesPrograma.filter(c => !c.cancelada && !yaPaso(c));
  const realizadas = clasesPrograma.filter(c => c.cancelada || yaPaso(c)).reverse();

  const datosCuenta: Partial<Cuestionario> = {
    nombre: activa?.nombre || sesion?.perfil?.nombre || '', telefono: activa?.telefono || sesion?.perfil?.telefono || '',
    disponibilidad: activa?.disponibilidad ?? '', ...(activa?.zona ? { zona: activa.zona } : {}),
  };

  const tarjetaClase = (c: ClaseMentoria) => {
    const paso = yaPaso(c);
    const estadoClase = c.cancelada ? 'Cancelada' : paso ? 'Realizada' : 'Programada';
    return <li key={c.evento_id} className={`privada-tarjeta ${c.cancelada ? 'es-cancelada' : paso ? 'es-confirmada' : 'es-por-confirmar'}`}>
      <div>
        <p className="mentoria-clase-num">{c.numero ? `Clase ${c.numero}` : 'Clase'}</p>
        <h3>{c.tema || c.titulo}</h3>
        <p className="evento-fecha"><CalendarDays size={18} aria-hidden="true" /> {cuando(c.hora_inicio)}</p>
        <p className="evento-fecha"><Clock3 size={18} aria-hidden="true" /> {c.duracion_min} minutos</p>
      </div>
      <div className="privada-tarjeta-pie">
        <span className={`admin-insignia ${c.cancelada ? 'es-rechazada' : paso ? 'es-aprobada' : 'es-pendiente'}`}>{estadoClase}</span>
        {!c.cancelada && (paso
          ? <Link href={`/portal/eventos/${c.slug}`} className="btn btn-outline btn-sm"><PlayCircle size={16} aria-hidden="true" /> Grabación y material</Link>
          : c.sala
            ? <Link href={`/portal/eventos/${c.slug}/sala`} className="btn btn-green btn-sm"><Video size={16} aria-hidden="true" /> Unirme a mi clase por Zoom</Link>
            : <small className="mentoria-nota">El botón de Zoom aparecerá aquí antes de la clase.</small>)}
      </div>
    </li>;
  };

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Mentorías 1:1</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow"><UserRound size={14} aria-hidden="true" /> Mentorías 1:1</p>
          <h1>{activa ? 'Tu mentoría con Diana' : ajustes.activas ? ajustes.bienvenida_titulo : 'Tus clases privadas con Diana'}</h1></div></div>
        {!activa && ajustes.activas && <p className="lead-sm">{ajustes.bienvenida_texto}</p>}
      </div>
    </section>

    <div className="wrap lesson-body mentoria">
      {/* Sin solicitud activa: bienvenida y cuestionario. */}
      {!activa && ajustes.activas && <section className="mentoria-bienvenida" aria-labelledby="como-titulo">
        <h2 id="como-titulo">¿Cómo funciona?</h2>
        <ol className="mentoria-pasos">{ajustes.bienvenida_pasos.split('\n').map(p => p.trim()).filter(Boolean).map(p => <li key={p}>{p}</li>)}</ol>
        {ajustes.bienvenida_nota && <p className="mentoria-gratis"><CheckCircle2 size={20} aria-hidden="true" /> {ajustes.bienvenida_nota}</p>}
        {!sesion
          ? <Link href="/ingresar?next=/portal/clases-privadas" className="btn btn-green btn-lg mentoria-cta">Ingresar para solicitar <ArrowRight size={18} aria-hidden="true" /></Link>
          : !ajustes.abiertas
            ? <p className="evento-nota">Por ahora no estamos recibiendo solicitudes. Si quieres que te avisemos cuando abran, escríbenos desde <Link href="/portal/soporte">Soporte</Link>.</p>
            : <BotonSolicitar><CuestionarioMentoria inicial={datosCuenta} correo={correo} /></BotonSolicitar>}
      </section>}

      {/* Con solicitud activa: dónde está, qué debe hacer y cuál es el siguiente paso. */}
      {activa && estado && <section className="mentoria-estado" aria-labelledby="estado-titulo">
        <ol className="mentoria-avance mentoria-avance-proceso" aria-label="Etapas de tu mentoría">
          {PASOS_ALUMNO.map((p, i) => {
            const actual = pasoActual(estado);
            return <li key={p} className={i < actual ? 'es-hecho' : i === actual ? 'es-actual' : ''} aria-current={i === actual ? 'step' : undefined}>
              <span className="mentoria-avance-num" aria-hidden="true">{i < actual ? '✓' : i + 1}</span><span>{p}</span>
            </li>;
          })}
        </ol>
        <p className="mentoria-paso-texto">Etapa {pasoActual(estado) + 1} de {PASOS_ALUMNO.length}: <strong>{PASOS_ALUMNO[pasoActual(estado)]}</strong></p>
        <div className="mentoria-tarjeta">
          <p className="mentoria-etiqueta">Estado de tu solicitud</p>
          <h2 id="estado-titulo">{ESTADO_ALUMNO[estado].titulo}</h2>
          <p className="mentoria-texto">{ESTADO_ALUMNO[estado].texto}</p>

          {/* Solicitud del formulario anterior: le faltan las preguntas nuevas. */}
          {(estado === 'recibida' || estado === 'evaluacion') && !activa.cuestionario_completo && <div className="mentoria-paso">
            <h3>Completa tu solicitud</h3>
            <p>Agregamos unas preguntas para conocerte mejor. Respóndelas y Diana evaluará tu solicitud.</p>
            <CuestionarioMentoria inicial={datosCuenta} correo={correo} completar />
          </div>}
          {(estado === 'recibida' || estado === 'evaluacion') && activa.cuestionario_completo && <div className="mentoria-paso">
            <p>Enviaste tu solicitud el <Hora iso={activa.creado_en} tipo="larga" />. No tienes que hacer nada más por ahora.</p>
            <RetirarSolicitud id={activa.id} />
          </div>}

          {estado === 'informacion' && <div className="mentoria-paso">
            <h3><MessageCircleQuestion size={22} aria-hidden="true" /> La pregunta de Diana</h3>
            <blockquote className="mentoria-cita">{activa.info_pedida}</blockquote>
            <ResponderInformacion id={activa.id} />
          </div>}

          {(estado === 'pendiente_pago' || estado === 'confirmada') && sesionInicial && <div className="mentoria-paso mentoria-invitacion">
            <h3>{SESION_INICIAL}</h3>
            <p>{ajustes.sesion_descripcion}</p>
            <ul className="mentoria-datos">
              <li><CalendarDays size={20} aria-hidden="true" /> <span><strong>Fecha y hora:</strong> {cuando(sesionInicial.hora_inicio)}</span></li>
              <li><Clock3 size={20} aria-hidden="true" /> <span><strong>Duración:</strong> {sesionInicial.duracion_min} minutos</span></li>
              <li><CreditCard size={20} aria-hidden="true" /> <span><strong>Precio:</strong> {precioTexto(sesionInicial.precio_centavos)} (dólares)</span></li>
              <li><Video size={20} aria-hidden="true" /> <span>Por Zoom, con Diana</span></li>
            </ul>
            {sesionInicial.hora_inicio && <p className="mentoria-nota"><Globe2 size={16} aria-hidden="true" /> En tu dispositivo: <Hora iso={sesionInicial.hora_inicio} tipo="larga" /></p>}

            {sesionInicial.pagada
              ? (sesionInicial.sala
                ? <div className="mentoria-botones"><Link href={`/portal/eventos/${sesionInicial.slug}/sala`} className="btn btn-green btn-lg"><Video size={18} aria-hidden="true" /> Unirme a mi sesión por Zoom</Link></div>
                : <p className="mentoria-aviso">El botón <strong>Unirme a mi sesión por Zoom</strong> aparecerá aquí antes de la sesión. También te avisaremos por correo.</p>)
              : sesionInicial.verificacion
                ? <p className="mentoria-aviso">Recibimos tu aviso de pago. Diana lo está verificando y te escribiremos al confirmarlo.</p>
                : !activa.horario_confirmado_en
                  ? <>
                    {activa.otro_horario && <p className="mentoria-aviso">Le enviaste a Diana estos horarios: <strong>{activa.otro_horario}</strong>. Te avisaremos por correo cuando cambie la fecha.</p>}
                    <p className="mentoria-siguiente"><strong>Paso 1 de 2:</strong> confirma que puedes a esa hora.</p>
                    <ConfirmarHorario id={activa.id} />
                  </>
                  : <>
                    <p className="mentoria-siguiente"><CheckCircle2 size={18} aria-hidden="true" /> Horario confirmado. <strong>Paso 2 de 2:</strong> realiza el pago.</p>
                    <div className="mentoria-botones"><Link href={`/portal/eventos/${sesionInicial.slug}#pagar`} className="btn btn-green btn-lg"><CreditCard size={18} aria-hidden="true" /> Realizar pago</Link></div>
                  </>}
          </div>}

          {estado === 'propuesta' && propuesta && <div className="mentoria-paso mentoria-propuesta">
            <h3>{propuesta.programa}</h3>
            <dl className="mentoria-propuesta-datos">
              <dt>Objetivo de la formación</dt><dd>{propuesta.objetivo}</dd>
              <dt>Contenidos y módulos</dt><dd>{propuesta.contenidos}</dd>
              <dt>Número de clases</dt><dd>{propuesta.num_clases}</dd>
              <dt>Duración de cada clase</dt><dd>{propuesta.duracion_min} minutos</dd>
              <dt>Precio total</dt><dd><strong>{precioTexto(propuesta.precio_centavos)}</strong> (dólares)</dd>
            </dl>
            {propuesta.pdf_ruta && <p><a href={`/api/propuesta/${propuesta.id}`} className="btn btn-outline btn-sm"><FileDown size={16} aria-hidden="true" /> Descargar la propuesta (PDF)</a></p>}
            {propuesta.estado === 'enviada'
              ? <ResponderPropuesta id={propuesta.id} />
              : <>
                <p className="mentoria-aviso">Aceptaste esta propuesta. Al completar el pago, tu mentoría quedará activa y te avisaremos por correo.</p>
                <PagarPropuesta id={propuesta.id} />
              </>}
            <p className="mentoria-nota">La contratación del programa es voluntaria e independiente del pago de la sesión inicial.</p>
          </div>}

          {(estado === 'contratada' || estado === 'en_curso') && <div className="mentoria-paso">
            {propuesta && <p><strong>Tu programa:</strong> {propuesta.programa} · {propuesta.num_clases} clases de {propuesta.duracion_min} minutos</p>}
            {estado === 'contratada' && <p className="mentoria-aviso">Diana programará tus clases. Te avisaremos por correo cada vez que haya una nueva.</p>}
          </div>}
        </div>
      </section>}

      {activa && proximas.length > 0 && <section aria-labelledby="proximas-titulo">
        <h2 id="proximas-titulo">Tus próximas clases</h2>
        <ul className="privada-lista">{proximas.map(tarjetaClase)}</ul>
      </section>}
      {activa && realizadas.length > 0 && <section aria-labelledby="realizadas-titulo">
        <h2 id="realizadas-titulo">Clases realizadas</h2>
        <ul className="privada-lista">{realizadas.map(tarjetaClase)}</ul>
      </section>}

      {otrasClases.length > 0 && <section aria-labelledby="otras-titulo">
        <h2 id="otras-titulo">{activa ? 'Otras clases privadas' : 'Tus clases privadas'}</h2>
        <ul className="privada-lista">{otrasClases.map(c => {
          const pasada = yaPaso({ hora_inicio: c.evento.hora_inicio, fecha: c.evento.fecha, duracion_min: c.duracion_min });
          return <li key={c.evento.id} className={`privada-tarjeta ${c.confirmada ? 'es-confirmada' : 'es-por-confirmar'}`}>
            <div>
              <h3>{c.evento.titulo}</h3>
              <p className="evento-fecha"><CalendarDays size={18} aria-hidden="true" /> {c.evento.hora_inicio ? <Hora iso={c.evento.hora_inicio} tipo="larga" /> : fechaEvento(c.evento)}</p>
              <p className="evento-fecha"><Clock3 size={18} aria-hidden="true" /> {c.duracion_min} minutos</p>
            </div>
            <div className="privada-tarjeta-pie">
              <span className={`admin-insignia ${c.confirmada ? 'es-aprobada' : 'es-pendiente'}`}>{c.confirmada ? (pasada ? 'Realizada' : 'Confirmada') : pasada ? 'Sin confirmar' : 'Falta confirmar'}</span>
              <Link href={`/portal/eventos/${c.evento.slug}`} className={`btn btn-sm ${c.confirmada ? 'btn-outline' : 'btn-green'}`}>
                {c.confirmada ? (pasada ? 'Grabación y material' : 'Ver mi clase') : 'Confirmar mi clase'} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </li>;
        })}</ul>
      </section>}

      {anteriores.length > 0 && <section aria-labelledby="anteriores-titulo">
        <h2 id="anteriores-titulo">Solicitudes anteriores</h2>
        <ul className="privada-solicitudes">{anteriores.map(s => <li key={s.id}>
          <span>
            <strong>Solicitud del <Hora iso={s.creado_en} /></strong>
            {s.motivo_cierre && <small>{s.motivo_cierre}</small>}
          </span>
          <span className={`admin-insignia ${s.etapa === 'finalizada' ? 'es-aprobada' : 'es-rechazada'}`}>{s.etapa === 'finalizada' ? 'Finalizada' : 'Solicitud cerrada'}</span>
        </li>)}</ul>
      </section>}

    </div>
  </>;
}
