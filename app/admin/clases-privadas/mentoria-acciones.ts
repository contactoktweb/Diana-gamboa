'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import { esc } from '@/lib/correo/plantillas';
import { nombreZona } from '@/lib/clases-privadas';
import { precioTexto } from '@/lib/eventos/formato';
import { primerNombre } from '@/lib/eventos/pago';
import { SESION_INICIAL, estadoLegado, type Etapa } from '@/lib/mentorias';
import { avisarAlumno, conSaltos } from '@/lib/mentorias-servidor';
import { aCentavos, crearClasePrivada, cuandoEnZona, validarHorario } from '@/lib/clases-privadas-servidor';

/* Acciones de «Gestionar mentoría»: evaluar, programar la sesión inicial, propuestas y clases. */

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const texto = (s: unknown, max: number) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? supabaseAdmin() : null;
}

function refrescar(id?: string) {
  revalidatePath('/admin', 'layout');
  revalidatePath('/portal', 'layout');
  if (id) revalidatePath(`/admin/clases-privadas/${id}`);
}

type Admin = NonNullable<ReturnType<typeof supabaseAdmin>>;
async function leerSolicitud(admin: Admin, id: string) {
  if (!esId(id)) return null;
  const { data } = await admin.from('solicitudes_privadas').select('*').eq('id', id).maybeSingle();
  return data as (Record<string, unknown> & { id: string; usuario_id: string; nombre: string; correo: string; zona: string; etapa: Etapa; sesion_evento_id: string | null }) | null;
}

async function cambiarEtapa(admin: Admin, id: string, etapa: Etapa, extra: Record<string, unknown> = {}) {
  return admin.from('solicitudes_privadas').update({ etapa, estado: estadoLegado(etapa), actualizado_en: new Date().toISOString(), ...extra }).eq('id', id);
}

/* ---------------------------- Evaluación ---------------------------- */

/** Pide información adicional al alumno (le llega un correo y responde desde su portal). */
export async function pedirInformacion(id: string, pregunta: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const t = texto(pregunta, 2000);
  if (t.length < 5) return { ok: false, error: 'Escribe qué información necesitas.' };
  if (!['recibida', 'evaluacion', 'informacion'].includes(s.etapa)) return { ok: false, error: 'Esta solicitud ya no está en evaluación.' };
  const { error } = await cambiarEtapa(admin, id, 'informacion', { info_pedida: t, info_respuesta: '' });
  if (error) return { ok: false, error: errorBd(error) };
  const enviado = await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Diana necesita un dato más para tu mentoría', titulo: 'Diana necesita un dato más',
    parrafos: ['Para evaluar tu solicitud de mentoría, Diana te hace esta pregunta:', `<em>${conSaltos(t)}</em>`, 'Responde desde tu academia con el botón de abajo.'],
    boton: 'Responder a Diana',
  });
  refrescar(id);
  return { ok: true, aviso: enviado ? 'Listo. Le enviamos tu pregunta al alumno por correo.' : 'Pregunta guardada, pero el correo no salió. El alumno la verá al entrar a su portal.' };
}

/** Rechaza o cierra la solicitud. El alumno la ve como «Solicitud cerrada». */
export async function cerrarSolicitud(id: string, mensaje: string, avisar: boolean): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const t = texto(mensaje, 1000);
  const { error } = await cambiarEtapa(admin, id, 'cerrada', { motivo_cierre: t });
  if (error) return { ok: false, error: errorBd(error) };
  if (avisar) await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Sobre tu solicitud de mentoría', titulo: 'Tu solicitud de mentoría',
    parrafos: [t ? conSaltos(t) : 'Gracias por tu interés en las mentorías 1:1. Por ahora no podemos continuar con tu solicitud.', 'Puedes seguir aprendiendo con las clases y los talleres de tu academia.'],
    boton: 'Ir a mi academia', destino: '/portal',
  });
  refrescar(id);
  return { ok: true, aviso: 'Solicitud cerrada.' };
}

/** Vuelve a abrir una solicitud cerrada (queda en evaluación). */
export async function reabrirSolicitud(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const { error } = await cambiarEtapa(admin, id, 'evaluacion', { motivo_cierre: '' });
  if (error) return { ok: false, error: error.code === '23505' ? 'Este alumno ya tiene otra solicitud activa.' : errorBd(error) };
  refrescar(id);
  return { ok: true, aviso: 'Solicitud abierta de nuevo.' };
}

/* ---------------------------- Sesión inicial ---------------------------- */

export interface DatosSesion { fecha: string; hora: string; zona: string; duracion: number; precio: string; enlacePago: string; crearZoom: boolean; nota: string }

/** Aprueba la solicitud y programa la sesión inicial de evaluación. Al alumno le llega la invitación. */
export async function aprobarYProgramarSesion(id: string, d: DatosSesion): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  if (!['recibida', 'evaluacion', 'informacion'].includes(s.etapa)) return { ok: false, error: 'Esta solicitud ya fue aprobada o cerrada.' };
  const precio = aCentavos(d.precio);
  if (!(precio > 0)) return { ok: false, error: 'Escribe el precio de la sesión inicial en dólares.' };
  const r = await crearClasePrivada(admin, {
    alumno: { id: s.usuario_id, correo: s.correo, nombre: s.nombre }, titulo: SESION_INICIAL,
    subtitulo: 'Por Zoom con Diana Gamboa: para conocerte, escuchar tus necesidades y definir tu formación', etiqueta: 'MENTORÍA 1:1',
    tema: 'Conocerte, escuchar tus necesidades, evaluar tus conocimientos y definir qué formación es la adecuada para ti.',
    nota: texto(d.nota, 2000), fecha: d.fecha, hora: d.hora, zona: d.zona, duracion: Math.round(Number(d.duracion)), precio,
    crearZoom: d.crearZoom, enlacePago: d.enlacePago, solicitudId: id, tipo: 'sesion_inicial',
  });
  if (!r.ok) return r;
  const { error } = await cambiarEtapa(admin, id, 'aprobada', { sesion_evento_id: r.eventoId, evento_id: r.eventoId, horario_confirmado_en: null, otro_horario: '' });
  if (error) return { ok: false, error: errorBd(error) };
  const zonaAlumno = s.zona || r.zona;
  const enviado = await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Tu solicitud de mentoría fue aprobada', titulo: 'Tienes una invitación de Diana',
    parrafos: [
      'Tu solicitud de mentoría fue aprobada. Tienes una invitación disponible dentro de la academia:',
      `<strong>${SESION_INICIAL}</strong><br>${esc(cuandoEnZona(r.inicio, zonaAlumno))} (hora de ${esc(nombreZona(zonaAlumno))})<br>${Math.round(Number(d.duracion))} minutos · ${precioTexto(precio)}`,
      'Entra para confirmar el horario y realizar el pago.',
    ],
    boton: 'Ver mi invitación',
  });
  refrescar(id);
  return { ok: true, aviso: ['Solicitud aprobada y sesión inicial programada.', enviado ? 'Le enviamos la invitación por correo.' : 'Ojo: el correo no salió; el alumno verá la invitación en su portal.', ...r.avisos].join(' ') };
}

/** Confirma a mano el pago de una clase (por ejemplo, pagada con el enlace de Stripe). */
export async function confirmarPagoClase(eventoId: string, solicitudId: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(eventoId)) return { ok: false, error: 'Clase no válida.' };
  const s = await leerSolicitud(admin, solicitudId);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const { data: ev } = await admin.from('eventos_privados').select('id, titulo, precio_centavos, hora_inicio').eq('id', eventoId).maybeSingle();
  if (!ev) return { ok: false, error: 'No se encontró la clase.' };
  const ahora = new Date().toISOString();
  const { data: actual } = await admin.from('inscripciones').select('id, estado').eq('evento_id', eventoId).in('estado', ['pagada', 'verificacion']).limit(1).maybeSingle();
  if (actual?.estado === 'pagada') return { ok: false, error: 'Este pago ya estaba confirmado.' };
  const { error } = actual
    ? await admin.from('inscripciones').update({ estado: 'pagada', pagado_en: ahora, actualizado_en: ahora }).eq('id', actual.id)
    : await admin.from('inscripciones').insert({ evento_id: eventoId, usuario_id: s.usuario_id, nombre: s.nombre, correo: s.correo, estado: 'pagada', monto_centavos: ev.precio_centavos, pagado_en: ahora });
  if (error) return { ok: false, error: errorBd(error) };
  // Si confirma el pago, el horario también queda confirmado.
  if (s.sesion_evento_id === eventoId) await admin.from('solicitudes_privadas').update({ horario_confirmado_en: (s.horario_confirmado_en as string | null) ?? ahora }).eq('id', s.id);
  await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Tu sesión está confirmada', titulo: 'Tu sesión está confirmada',
    parrafos: [
      `Recibimos tu pago. <strong>${esc(String(ev.titulo))}</strong> quedó confirmada${ev.hora_inicio && s.zona ? ` para el ${esc(cuandoEnZona(String(ev.hora_inicio), s.zona))} (hora de ${esc(nombreZona(s.zona))})` : ''}.`,
      'El día de la sesión, entra a tu academia y pulsa «Unirme a mi sesión por Zoom».',
    ],
    boton: 'Ver mi sesión',
  });
  refrescar(solicitudId);
  return { ok: true, aviso: 'Pago confirmado. Le avisamos al alumno y ya puede entrar a la sesión por Zoom.' };
}

/** Cambia la fecha y la hora de una clase de la mentoría y le avisa al alumno. */
export async function reprogramarClase(eventoId: string, solicitudId: string, d: { fecha: string; hora: string; zona: string }): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(eventoId)) return { ok: false, error: 'Clase no válida.' };
  const s = await leerSolicitud(admin, solicitudId);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const h = validarHorario(d);
  if (!h.ok) return h;
  const { data: ev, error } = await admin.from('eventos_privados').update({ fecha: d.fecha, hora_inicio: h.inicio, actualizado_en: new Date().toISOString() })
    .eq('id', eventoId).eq('privada', true).select('id, titulo').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!ev) return { ok: false, error: 'No se encontró la clase.' };
  // Los recordatorios ya enviados se reinician para la nueva fecha.
  await admin.from('recordatorios_enviados').delete().eq('evento_id', eventoId).then(() => null, () => null);
  const esSesion = s.sesion_evento_id === eventoId;
  if (esSesion) await admin.from('solicitudes_privadas').update({ horario_confirmado_en: null, otro_horario: '' }).eq('id', s.id);
  const zonaAlumno = s.zona || h.zona;
  const enviado = await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Cambio de horario en tu mentoría', titulo: 'Cambió el horario de tu clase',
    parrafos: [
      `<strong>${esc(String(ev.titulo))}</strong> ahora es el <strong>${esc(cuandoEnZona(h.inicio, zonaAlumno))}</strong> (hora de ${esc(nombreZona(zonaAlumno))}).`,
      esSesion ? 'Entra a tu academia para confirmar el nuevo horario.' : 'El enlace de Zoom sigue siendo el mismo.',
    ],
    boton: esSesion ? 'Confirmar el nuevo horario' : 'Ver mis clases',
  });
  refrescar(solicitudId);
  return { ok: true, aviso: `Horario cambiado. ${enviado ? 'Le avisamos al alumno por correo.' : 'Ojo: el correo no salió.'} Si la sala de Zoom tiene fecha, cámbiala también en Zoom.` };
}

/* ---------------------------- Observaciones privadas ---------------------------- */

export async function agregarNota(id: string, nota: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const t = texto(nota, 5000);
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  if (!t) return { ok: false, error: 'Escribe la observación.' };
  const { error } = await admin.from('mentoria_notas').insert({ solicitud_id: id, texto: t });
  if (error) return { ok: false, error: errorBd(error) };
  refrescar(id);
  return { ok: true, aviso: 'Observación guardada. Solo tú la ves.' };
}

export async function borrarNota(notaId: string, id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(notaId)) return { ok: false, error: 'Observación no válida.' };
  const { error } = await admin.from('mentoria_notas').delete().eq('id', notaId);
  if (error) return { ok: false, error: errorBd(error) };
  refrescar(id);
  return { ok: true, aviso: 'Observación borrada.' };
}

/* ---------------------------- Propuesta personalizada ---------------------------- */

export interface DatosPropuesta {
  programa: string; objetivo: string; contenidos: string; num_clases: number; duracion_min: number; precio: string; enlace_pago: string;
  pdf_ruta?: string; pdf_nombre?: string;
}

/** Envía la propuesta de formación. Si había otra sin responder, la reemplaza. */
export async function enviarPropuesta(id: string, d: DatosPropuesta): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  if (!['aprobada', 'propuesta'].includes(s.etapa)) return { ok: false, error: 'La propuesta se envía después de la sesión inicial.' };
  const programa = linea(d.programa, 160);
  const objetivo = texto(d.objetivo, 2000);
  const contenidos = texto(d.contenidos, 5000);
  const numClases = Math.round(Number(d.num_clases));
  const duracion = Math.round(Number(d.duracion_min));
  const precio = aCentavos(d.precio);
  const enlace = linea(d.enlace_pago, 300);
  const ruta = d.pdf_ruta && d.pdf_ruta.startsWith(`propuestas/${id}/`) && !d.pdf_ruta.includes('..') ? d.pdf_ruta : null;
  if (programa.length < 3) return { ok: false, error: 'Escribe el nombre del programa.' };
  if (objetivo.length < 5) return { ok: false, error: 'Escribe el objetivo de la formación.' };
  if (contenidos.length < 5) return { ok: false, error: 'Escribe los contenidos y módulos.' };
  if (!(numClases >= 1 && numClases <= 100)) return { ok: false, error: 'El número de clases debe ser de 1 a 100.' };
  if (!(duracion >= 15 && duracion <= 600)) return { ok: false, error: 'La duración de cada clase debe ser de 15 a 600 minutos.' };
  if (!(precio >= 50)) return { ok: false, error: 'Escribe el precio total en dólares.' };
  if (enlace && !/^https:\/\/\S+$/.test(enlace)) return { ok: false, error: 'El enlace de pago debe empezar por https://' };
  const ahora = new Date().toISOString();
  await admin.from('mentoria_propuestas').update({ estado: 'retirada', actualizado_en: ahora }).eq('solicitud_id', id).eq('estado', 'enviada');
  const { error } = await admin.from('mentoria_propuestas').insert({
    solicitud_id: id, programa, objetivo, contenidos, num_clases: numClases, duracion_min: duracion, precio_centavos: precio, enlace_pago: enlace,
    pdf_ruta: ruta, pdf_nombre: ruta ? linea(d.pdf_nombre, 200) || 'propuesta.pdf' : null,
  });
  if (error) return { ok: false, error: errorBd(error) };
  const { error: e2 } = await cambiarEtapa(admin, id, 'propuesta');
  if (e2) return { ok: false, error: errorBd(e2) };
  const enviado = await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Tu propuesta de formación está disponible', titulo: 'Tu propuesta está lista',
    parrafos: [`Diana preparó una propuesta de formación solo para ti: <strong>${esc(programa)}</strong>.`, 'Revísala con calma en tu academia. Tú decides si quieres continuar.'],
    boton: 'Ver mi propuesta',
  });
  refrescar(id);
  return { ok: true, aviso: enviado ? 'Propuesta enviada. Le avisamos al alumno por correo.' : 'Propuesta guardada, pero el correo no salió. El alumno la verá en su portal.' };
}

/** Confirma el pago del programa: la mentoría queda contratada. */
export async function confirmarPagoPropuesta(propuestaId: string, id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s || !esId(propuestaId)) return { ok: false, error: 'No se encontró la propuesta.' };
  const ahora = new Date().toISOString();
  const { data: p, error } = await admin.from('mentoria_propuestas').update({ estado: 'pagada', pagada_en: ahora, actualizado_en: ahora })
    .eq('id', propuestaId).eq('solicitud_id', id).in('estado', ['enviada', 'aceptada']).select('programa').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!p) return { ok: false, error: 'Esta propuesta ya fue pagada o retirada.' };
  // Si había otra propuesta sin responder, queda retirada.
  await admin.from('mentoria_propuestas').update({ estado: 'retirada', actualizado_en: ahora }).eq('solicitud_id', id).eq('estado', 'enviada');
  const { error: e2 } = await cambiarEtapa(admin, id, 'contratada');
  if (e2) return { ok: false, error: errorBd(e2) };
  await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: 'Tu mentoría está contratada', titulo: '¡Bienvenido a tu mentoría!',
    parrafos: [`Recibimos tu pago de <strong>${esc(String(p.programa))}</strong>.`, 'Diana programará tus clases. Te avisaremos por correo cada vez que haya una nueva.'],
    boton: 'Ver mi mentoría',
  });
  refrescar(id);
  return { ok: true, aviso: 'Pago confirmado: la mentoría quedó contratada. Ahora puedes programar las clases.' };
}

/* ---------------------------- Clases de la mentoría ---------------------------- */

export interface DatosClaseMentoria { numero: number; tema: string; fecha: string; hora: string; zona: string; duracion: number; crearZoom: boolean; nota: string }

/** Programa una clase del programa contratado (sin cobro: ya está pagada en el programa). */
export async function programarClaseMentoria(id: string, d: DatosClaseMentoria): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  if (s.etapa !== 'contratada') return { ok: false, error: 'Las clases se programan cuando la mentoría está contratada.' };
  const numero = Math.round(Number(d.numero));
  const tema = linea(d.tema, 200);
  if (!(numero >= 1 && numero <= 200)) return { ok: false, error: 'Escribe el número de la clase.' };
  if (tema.length < 3) return { ok: false, error: 'Escribe el tema de la clase.' };
  const { data: prop } = await admin.from('mentoria_propuestas').select('programa').eq('solicitud_id', id).eq('estado', 'pagada').order('creado_en', { ascending: false }).limit(1).maybeSingle();
  const r = await crearClasePrivada(admin, {
    alumno: { id: s.usuario_id, correo: s.correo, nombre: s.nombre }, titulo: `Clase ${numero}: ${tema}`,
    subtitulo: prop?.programa ? `${prop.programa} · Mentoría 1:1 con Diana Gamboa` : 'Mentoría 1:1 por Zoom con Diana Gamboa', etiqueta: 'MENTORÍA 1:1',
    tema, nota: texto(d.nota, 2000), fecha: d.fecha, hora: d.hora, zona: d.zona, duracion: Math.round(Number(d.duracion)), precio: 0,
    crearZoom: d.crearZoom, solicitudId: id, tipo: 'clase', numero,
  });
  if (!r.ok) return r;
  const zonaAlumno = s.zona || r.zona;
  const enviado = await avisarAlumno({
    correo: s.correo, nombre: s.nombre, asunto: `Nueva clase programada: clase ${numero}`, titulo: 'Tienes una nueva clase',
    parrafos: [`<strong>Clase ${numero}: ${esc(tema)}</strong><br>${esc(cuandoEnZona(r.inicio, zonaAlumno))} (hora de ${esc(nombreZona(zonaAlumno))}) · ${Math.round(Number(d.duracion))} minutos`, 'El día de la clase, entra a tu academia y pulsa «Unirme a mi clase por Zoom».'],
    boton: 'Ver mis clases',
  });
  refrescar(id);
  return { ok: true, aviso: [`Clase ${numero} programada.`, enviado ? 'Le avisamos al alumno por correo.' : 'Ojo: el correo no salió.', ...r.avisos].join(' ') };
}

/** Marca una clase como cancelada (o la vuelve a activar). */
export async function cancelarClase(eventoId: string, id: string, cancelada: boolean): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  if (!esId(eventoId)) return { ok: false, error: 'Clase no válida.' };
  const { error } = await admin.from('clases_privadas').update({ cancelada }).eq('evento_id', eventoId).eq('solicitud_id', id);
  if (error) return { ok: false, error: errorBd(error) };
  await admin.from('eventos_privados').update({ recordatorios: !cancelada }).eq('id', eventoId);
  refrescar(id);
  return { ok: true, aviso: cancelada ? 'Clase cancelada. Ya no recibe recordatorios.' : 'Clase activa de nuevo.' };
}

/** Da por terminada la mentoría. Sus clases y grabaciones siguen en el portal del alumno. */
export async function finalizarMentoria(id: string): Promise<Simple> {
  const admin = await servidor();
  if (!admin) return SIN_PERMISO;
  const s = await leerSolicitud(admin, id);
  if (!s) return { ok: false, error: 'No se encontró la solicitud.' };
  const { error } = await cambiarEtapa(admin, id, 'finalizada');
  if (error) return { ok: false, error: errorBd(error) };
  refrescar(id);
  return { ok: true, aviso: `Mentoría de ${primerNombre(s.nombre) || 'el alumno'} finalizada.` };
}
