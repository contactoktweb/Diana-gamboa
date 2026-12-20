import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, FileDown, Lock, Mail, MessageCircle, Video } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ajustesPrivadas } from '@/lib/ajustes';
import { zoomApiActiva } from '@/lib/zoom';
import { enlaceWhatsApp } from '@/lib/telefono';
import { esId } from '@/lib/bd';
import { precioTexto } from '@/lib/eventos/formato';
import { nombreZona } from '@/lib/clases-privadas';
import { ETAPA_ADMIN, PREGUNTAS_ABIERTAS, SESION_INICIAL } from '@/lib/mentorias';
import { clasesDeSolicitud, type Propuesta, type SolicitudMentoria } from '@/lib/mentorias-servidor';
import Hora from '@/components/soporte/Hora';
import {
  AprobarSesion, BorrarNota, CancelarClase, CerrarSolicitud, ConfirmarPago, ConfirmarPagoPropuesta, Finalizar, FormPropuesta, NuevaNota,
  PedirInformacion, ProgramarClaseMentoria, Reabrir, Reprogramar,
} from '@/components/admin/MentoriaAdmin';

export const metadata: Metadata = { title: 'Gestionar mentoría | Administración' };
export const dynamic = 'force-dynamic';

const ESTADO_PROPUESTA: Record<Propuesta['estado'], string> = { enviada: 'Enviada, sin responder', aceptada: 'Aceptada, falta confirmar el pago', pagada: 'Pagada', rechazada: 'No desea continuar', retirada: 'Reemplazada' };

export default async function GestionarMentoriaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = supabaseAdmin();
  if (!admin || !esId(id)) notFound();
  const { data } = await admin.from('solicitudes_privadas').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  let s = data as SolicitudMentoria;
  if (s.etapa === undefined) return <>
    <p><Link href="/admin/clases-privadas" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Mentorías 1:1</Link></p>
    <p className="auth-error" role="alert">Falta ejecutar el archivo supabase/mentorias.sql en Supabase (SQL Editor → pegar → Run). Hasta entonces no se pueden gestionar las mentorías.</p>
  </>;
  // Al abrir la ficha, una solicitud nueva pasa a «en evaluación» (así la ve el alumno).
  if (s.etapa === 'recibida' && s.cuestionario_completo) {
    await admin.from('solicitudes_privadas').update({ etapa: 'evaluacion' }).eq('id', id).eq('etapa', 'recibida');
    s = { ...s, etapa: 'evaluacion' };
  }

  const [ajustes, clases, { data: notas }, { data: propuestas }] = await Promise.all([
    ajustesPrivadas(),
    clasesDeSolicitud(admin, id),
    admin.from('mentoria_notas').select('id, texto, creado_en').eq('solicitud_id', id).order('creado_en', { ascending: false }),
    admin.from('mentoria_propuestas').select('*').eq('solicitud_id', id).order('creado_en', { ascending: false }),
  ]);
  const listaPropuestas = (propuestas ?? []) as Propuesta[];
  const vigente = listaPropuestas.find(p => p.estado === 'enviada' || p.estado === 'aceptada' || p.estado === 'pagada') ?? null;
  const sesion = clases.find(c => c.tipo === 'sesion_inicial') ?? null;
  const clasesPrograma = clases.filter(c => c.tipo === 'clase');
  const siguienteNumero = Math.max(0, ...clasesPrograma.map(c => c.numero ?? 0)) + 1;
  const enEvaluacion = ['recibida', 'evaluacion', 'informacion'].includes(s.etapa);
  const zona = s.zona || 'America/New_York';
  const ahora = Date.now();
  const realizada = (c: { hora_inicio: string | null; duracion_min: number }) => Boolean(c.hora_inicio && new Date(c.hora_inicio).getTime() + c.duracion_min * 60000 < ahora);

  const dato = (titulo: string, valor: string | string[] | null | undefined) => {
    const v = Array.isArray(valor) ? valor.join(', ') : valor;
    return <><dt>{titulo}</dt><dd>{v && v.trim() ? v : '—'}</dd></>;
  };

  return <>
    <p><Link href="/admin/clases-privadas" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Mentorías 1:1</Link></p>
    <header className="admin-cabecera">
      <h1>{s.nombre || s.correo}</h1>
      <p className="mentoria-admin-contacto">
        <a href={`mailto:${s.correo}`}><Mail size={15} aria-hidden="true" /> {s.correo}</a>
        {s.telefono && <a href={enlaceWhatsApp(s.telefono)} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden="true" /> {s.telefono}</a>}
        <span>Zona horaria: {nombreZona(zona)}</span>
        <span>Recibida el <Hora iso={s.creado_en} /></span>
      </p>
      <p><span className={`admin-insignia ${s.etapa === 'cerrada' ? 'es-rechazada' : 'es-aprobada'}`}>{ETAPA_ADMIN[s.etapa]}</span></p>
    </header>

    {/* 1. Qué hacer ahora, según la etapa. */}
    {enEvaluacion && <section className="admin-panel" aria-labelledby="evaluar-titulo">
      <h2 id="evaluar-titulo">Evaluar la solicitud</h2>
      {s.etapa === 'informacion' && <p className="admin-aviso">Le preguntaste: <strong>{s.info_pedida}</strong>. Esperando su respuesta.</p>}
      {s.info_respuesta && s.etapa !== 'informacion' && <div className="admin-aviso"><strong>Tu pregunta:</strong> {s.info_pedida}<br /><strong>Su respuesta:</strong> {s.info_respuesta}</div>}
      {!s.cuestionario_completo && <p className="admin-aviso">Esta solicitud llegó con el formulario anterior. El alumno ve un aviso para completar las preguntas nuevas; puedes esperar o evaluarla así.</p>}
      <details className="agregar-inscrito" open>
        <summary>Aprobar y programar la sesión inicial</summary>
        <p className="admin-nota">Al alumno le llega un correo con la invitación: confirma el horario y paga desde su portal. Valores predeterminados en <strong>Ajustes</strong> de Mentorías.</p>
        <AprobarSesion id={id} zonaAlumno={s.zona} duracion={ajustes.sesion_duracion_min} precio={ajustes.sesion_precio_centavos} zoom={zoomApiActiva} />
      </details>
      <details className="agregar-inscrito">
        <summary>Solicitar información adicional</summary>
        <PedirInformacion id={id} />
      </details>
      <details className="agregar-inscrito">
        <summary>Rechazar la solicitud</summary>
        <CerrarSolicitud id={id} />
      </details>
    </section>}

    {sesion && <section className="admin-panel" aria-labelledby="sesion-titulo">
      <h2 id="sesion-titulo">{SESION_INICIAL}</h2>
      <ul className="mentoria-admin-datos">
        <li><CalendarDays size={16} aria-hidden="true" /> {sesion.hora_inicio ? <><Hora iso={sesion.hora_inicio} tipo="larga" /> (tu hora)</> : 'Sin fecha'}</li>
        <li>{sesion.duracion_min} minutos · {precioTexto(sesion.precio_centavos)}</li>
        <li>Horario: {s.horario_confirmado_en ? 'confirmado por el alumno' : 'el alumno aún no lo confirma'}</li>
        <li>Pago: <strong>{sesion.pagada ? 'confirmado' : sesion.verificacion ? 'el alumno avisó que pagó: verifícalo en Stripe' : 'pendiente'}</strong></li>
        <li><Video size={16} aria-hidden="true" /> {sesion.sala ? 'Sala de Zoom lista' : 'Sin sala de Zoom todavía'}</li>
      </ul>
      {s.otro_horario && <p className="admin-aviso">El alumno pide otro horario: <strong>{s.otro_horario}</strong></p>}
      <div className="admin-botones">
        {!sesion.pagada && <ConfirmarPago eventoId={sesion.evento_id} id={id} />}
        <Link href={`/admin/eventos/${sesion.evento_id}`} className="btn btn-outline btn-sm">Enlace de Zoom, grabación y material</Link>
      </div>
      {!realizada(sesion) && <Reprogramar eventoId={sesion.evento_id} id={id} zonaAlumno={s.zona} />}
    </section>}

    {(s.etapa === 'aprobada' || s.etapa === 'propuesta') && <section className="admin-panel" aria-labelledby="propuesta-titulo">
      <h2 id="propuesta-titulo">Propuesta personalizada de formación</h2>
      {vigente && <PropuestaResumen p={vigente} />}
      {vigente?.estado !== 'pagada' && <div className="admin-botones">{vigente && <ConfirmarPagoPropuesta propuestaId={vigente.id} id={id} />}</div>}
      <details className="agregar-inscrito" open={!vigente}>
        <summary>{vigente ? 'Enviar una propuesta nueva (reemplaza la anterior)' : 'Crear y enviar la propuesta'}</summary>
        <FormPropuesta id={id} duracion={ajustes.duracion_min} />
      </details>
    </section>}

    {(s.etapa === 'contratada' || s.etapa === 'finalizada') && <section className="admin-panel" aria-labelledby="clases-titulo">
      <h2 id="clases-titulo">Clases de la mentoría</h2>
      {vigente && <PropuestaResumen p={vigente} />}
      {clasesPrograma.length === 0 ? <p className="admin-vacio">Todavía no hay clases programadas.</p>
        : <div className="admin-tabla-contenedor"><table className="admin-tabla">
          <thead><tr><th>#</th><th>Tema</th><th>Fecha</th><th>Estado</th><th></th></tr></thead>
          <tbody>{clasesPrograma.map(c => <tr key={c.evento_id}>
            <td data-titulo="#">{c.numero ?? '—'}</td>
            <td data-titulo="Tema">{c.tema}<small>{c.duracion_min} min · {c.sala ? 'Zoom listo' : 'sin Zoom'}</small></td>
            <td data-titulo="Fecha">{c.hora_inicio ? <Hora iso={c.hora_inicio} tipo="larga" /> : '—'}</td>
            <td data-titulo="Estado"><span className={`admin-insignia ${c.cancelada ? 'es-rechazada' : realizada(c) ? 'es-aprobada' : 'es-pendiente'}`}>{c.cancelada ? 'Cancelada' : realizada(c) ? 'Realizada' : 'Programada'}</span></td>
            <td><div className="admin-botones">
              <Link href={`/admin/eventos/${c.evento_id}`} className="btn btn-outline btn-sm btn-mini">Zoom, grabación y material</Link>
              <CancelarClase eventoId={c.evento_id} id={id} cancelada={c.cancelada} />
            </div>{!c.cancelada && !realizada(c) && <Reprogramar eventoId={c.evento_id} id={id} zonaAlumno={s.zona} />}</td>
          </tr>)}</tbody>
        </table></div>}
      {s.etapa === 'contratada' && <>
        <details className="agregar-inscrito" open={clasesPrograma.length === 0}>
          <summary>Programar la clase {siguienteNumero}</summary>
          <ProgramarClaseMentoria id={id} numero={siguienteNumero} duracion={vigente?.duracion_min ?? ajustes.duracion_min} zonaAlumno={s.zona} zoom={zoomApiActiva} />
        </details>
        <p className="admin-nota">La grabación de cada clase solo la ve el alumno cuando tú la publicas en <strong>Zoom, grabación y material</strong>.</p>
        <div className="admin-botones"><Finalizar id={id} /></div>
      </>}
    </section>}

    {(s.etapa === 'cerrada' || s.etapa === 'finalizada') && <section className="admin-panel">
      <h2>{s.etapa === 'cerrada' ? 'Solicitud cerrada' : 'Mentoría finalizada'}</h2>
      {s.motivo_cierre && <p className="admin-nota">{s.motivo_cierre}</p>}
      <div className="admin-botones"><Reabrir id={id} /></div>
    </section>}

    {/* 2. Respuestas del cuestionario. */}
    <section className="admin-panel" aria-labelledby="respuestas-titulo">
      <h2 id="respuestas-titulo">Respuestas del cuestionario</h2>
      <dl className="privada-admin-datos">
        {dato('Disponibilidad', s.disponibilidad)}
        {dato('Tiempo operando', s.experiencia_tiempo)}
        {dato('Nivel', s.nivel)}
        {dato('Instrumentos', s.instrumentos)}
        {dato('Operativa', s.operativa)}
        {dato('Plataformas', s.plataformas)}
        {dato('Áreas de formación', [...(s.areas ?? []).filter(a => a !== 'Otros'), ...(s.areas_otro ? [`Otros: ${s.areas_otro}`] : [])])}
        {PREGUNTAS_ABIERTAS.map(p => <span key={p.campo} className="mentoria-admin-par">{dato(p.texto, s[p.campo])}</span>)}
        {!s.cuestionario_completo && dato('Solicitud anterior', s.tema)}
      </dl>
    </section>

    {/* 3. Observaciones privadas. */}
    <section className="admin-panel" aria-labelledby="notas-titulo">
      <h2 id="notas-titulo"><Lock size={18} aria-hidden="true" /> Observaciones privadas</h2>
      <p className="admin-nota">Solo las ves tú. El alumno nunca tiene acceso a ellas.</p>
      {(notas ?? []).length > 0 && <ul className="mentoria-notas">{(notas ?? []).map(n => <li key={n.id as string}>
        <p>{n.texto as string}</p>
        <small><Hora iso={n.creado_en as string} /> <BorrarNota notaId={n.id as string} id={id} /></small>
      </li>)}</ul>}
      <NuevaNota id={id} />
    </section>

    {listaPropuestas.length > 1 && <section className="admin-panel">
      <details><summary><h2 className="privada-historial-titulo">Propuestas anteriores</h2></summary>
        {listaPropuestas.filter(p => p !== vigente).map(p => <PropuestaResumen key={p.id} p={p} />)}
      </details>
    </section>}
  </>;
}

function PropuestaResumen({ p }: { p: Propuesta }) {
  return <div className="mentoria-admin-propuesta">
    <p><strong>{p.programa}</strong> · {p.num_clases} clases de {p.duracion_min} min · {precioTexto(p.precio_centavos)}</p>
    <p className="admin-nota">Estado: <strong>{ESTADO_PROPUESTA[p.estado]}</strong> · enviada el <Hora iso={p.creado_en} />
      {p.pdf_ruta && <> · <a href={`/api/propuesta/${p.id}`}><FileDown size={14} aria-hidden="true" /> PDF</a></>}</p>
  </div>;
}
