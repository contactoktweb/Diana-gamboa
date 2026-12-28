'use server';

import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId, faltaMigracion } from '@/lib/bd';
import { ajustesPrivadas } from '@/lib/ajustes';
import { limpiarTelefono, telefonoValido, AVISO_TELEFONO, enlaceWhatsApp } from '@/lib/telefono';
import { nombreZona, zonaValida } from '@/lib/clases-privadas';
import { esc } from '@/lib/correo/plantillas';
import {
  OPCIONES_AREAS, OPCIONES_EXPERIENCIA, OPCIONES_INSTRUMENTOS, OPCIONES_NIVEL, OPCIONES_OPERATIVA, PREGUNTAS_ABIERTAS, type Cuestionario,
} from '@/lib/mentorias';
import { avisarAdministradora, conSaltos } from '@/lib/mentorias-servidor';
import { precioTexto } from '@/lib/eventos/formato';
import { stripe } from '@/lib/stripe';
import { urlDelSitio } from '@/lib/sitio';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_SESION = { ok: false as const, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
const PRONTO = 'Las mentorías se habilitan muy pronto. Mientras tanto, escríbenos desde Soporte.';
const NO_RECIBE = 'Por ahora no estamos recibiendo solicitudes de mentoría.';
const texto = (s: unknown, max: number) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const unaDe = (v: unknown, opciones: string[]) => (typeof v === 'string' && opciones.includes(v) ? v : '');
const variasDe = (v: unknown, opciones: string[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && opciones.includes(x)))] : []);

function refrescar() {
  revalidatePath('/portal/clases-privadas');
  revalidatePath('/admin', 'layout');
}

async function contexto() {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  return sesion && admin ? { sesion, admin } : null;
}

/** Solicitud activa del alumno (la que no está finalizada ni cerrada). */
async function solicitudActiva(admin: NonNullable<ReturnType<typeof supabaseAdmin>>, usuarioId: string) {
  return admin.from('solicitudes_privadas').select('id, etapa, cuestionario_completo, nombre, correo, sesion_evento_id')
    .eq('usuario_id', usuarioId).not('etapa', 'in', '(finalizada,cerrada)').order('creado_en', { ascending: false }).limit(1).maybeSingle();
}

/**
 * Envía el cuestionario de solicitud. Si el alumno ya tenía una solicitud en revisión (por ejemplo, del formulario anterior),
 * se completa esa misma en lugar de crear otra: así no hay registros duplicados.
 */
export async function enviarSolicitudMentoria(d: Cuestionario): Promise<Simple> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;

  const nombre = linea(d.nombre, 120);
  const telefono = limpiarTelefono(String(d.telefono ?? ''));
  const r = {
    disponibilidad: texto(d.disponibilidad, 1000),
    zona: zonaValida(d.zona) ? d.zona : 'America/New_York',
    experiencia_tiempo: unaDe(d.experiencia_tiempo, OPCIONES_EXPERIENCIA),
    nivel: unaDe(d.nivel, OPCIONES_NIVEL),
    instrumentos: variasDe(d.instrumentos, OPCIONES_INSTRUMENTOS),
    operativa: unaDe(d.operativa, OPCIONES_OPERATIVA),
    plataformas: linea(d.plataformas, 300),
    areas: variasDe(d.areas, OPCIONES_AREAS),
    areas_otro: linea(d.areas_otro, 300),
    dificultad: texto(d.dificultad, 2000),
    objetivo: texto(d.objetivo, 2000),
    autonomia: texto(d.autonomia, 2000),
  };
  if (nombre.length < 2) return { ok: false, error: 'Escribe tu nombre completo.' };
  if (!telefonoValido(telefono)) return { ok: false, error: AVISO_TELEFONO };
  if (r.disponibilidad.length < 3) return { ok: false, error: 'Cuéntanos qué días y horarios te quedan bien.' };
  if (!r.experiencia_tiempo) return { ok: false, error: 'Elige cuánto tiempo llevas operando en el mercado.' };
  if (!r.nivel) return { ok: false, error: 'Elige tu nivel de conocimiento.' };
  if (!r.instrumentos.length) return { ok: false, error: 'Elige al menos un instrumento (o «Todavía no opero»).' };
  if (!r.operativa) return { ok: false, error: 'Elige tu tipo de operativa.' };
  if (!r.areas.length) return { ok: false, error: 'Elige al menos un área en la que quieras formarte.' };
  if (r.areas.includes('Otros') && !r.areas_otro) return { ok: false, error: 'Cuéntanos qué otra área te interesa.' };
  for (const p of PREGUNTAS_ABIERTAS) if (r[p.campo].length < 5) return { ok: false, error: `Responde: ${p.texto}` };

  const ajustes = await ajustesPrivadas();
  const { data: activa, error: e1 } = await solicitudActiva(admin, sesion.id);
  const correo = (sesion.perfil?.correo || sesion.correo).toLowerCase();
  if (e1) {
    if (!faltaMigracion(e1) && !/column|etapa/i.test(e1.message ?? '')) return { ok: false, error: errorBd(e1) };
    if (!ajustes.activas) return { ok: false, error: NO_RECIBE };
    // Aún no se ejecutó supabase/mentorias.sql: se guarda como antes, con todas las respuestas en el texto de la solicitud.
    const resumen = [
      `Experiencia: ${r.experiencia_tiempo}`, `Nivel: ${r.nivel}`, `Instrumentos: ${r.instrumentos.join(', ')}`, `Operativa: ${r.operativa}`,
      `Plataformas: ${r.plataformas || '—'}`, `Áreas: ${r.areas.join(', ')}${r.areas_otro ? ` (${r.areas_otro})` : ''}`,
      ...PREGUNTAS_ABIERTAS.map(p => `${p.texto}\n${r[p.campo]}`),
    ].join('\n\n');
    const { error: e2 } = await admin.from('solicitudes_privadas').insert({ usuario_id: sesion.id, nombre, correo, telefono, tema: resumen, disponibilidad: r.disponibilidad, zona: r.zona });
    if (e2) return { ok: false, error: faltaMigracion(e2) ? PRONTO : errorBd(e2) };
    await avisarAdministradora({ asunto: `Nueva solicitud de mentoría: ${nombre}`, titulo: 'Nueva solicitud de mentoría 1:1',
      parrafos: [`<strong>${esc(nombre)}</strong> (${esc(correo)}) · ${esc(telefono)}`, conSaltos(resumen)] });
    refrescar();
    return { ok: true, aviso: 'Recibimos tu solicitud. Diana la evaluará personalmente y te escribiremos por correo.' };
  }
  if (activa && (activa.cuestionario_completo || !['recibida', 'evaluacion', 'informacion'].includes(activa.etapa as string))) {
    return { ok: false, error: 'Ya tienes una solicitud en curso. Puedes ver su estado en esta misma página.' };
  }
  if (!activa && !(ajustes.activas && ajustes.abiertas)) return { ok: false, error: NO_RECIBE };

  const tema = r.objetivo.slice(0, 2000);
  const ahora = new Date().toISOString();
  const fila = { ...r, nombre, telefono, tema, cuestionario_completo: true, actualizado_en: ahora };
  const { data: guardada, error } = activa
    ? await admin.from('solicitudes_privadas').update(fila).eq('id', activa.id).select('id').single()
    : await admin.from('solicitudes_privadas').insert({ ...fila, usuario_id: sesion.id, correo, estado: 'pendiente', etapa: 'recibida' }).select('id').single();
  if (error || !guardada) {
    if (error?.code === '23505') return { ok: false, error: 'Ya tienes una solicitud en curso. Recarga la página para verla.' };
    return { ok: false, error: errorBd(error ?? {}) };
  }
  // Datos de su cuenta que aún no tenía.
  const cambios: Record<string, string> = {};
  if (!sesion.perfil?.telefono) cambios.telefono = telefono;
  if (!sesion.perfil?.nombre) cambios.nombre = nombre;
  if (Object.keys(cambios).length) await admin.from('perfiles').update(cambios).eq('id', sesion.id).then(() => null, () => null);

  await avisarAdministradora({
    solicitudId: guardada.id as string,
    asunto: `${activa ? 'Solicitud completada' : 'Nueva solicitud de mentoría'}: ${nombre}`,
    titulo: activa ? 'Un alumno completó su solicitud de mentoría' : 'Nueva solicitud de mentoría 1:1',
    parrafos: [
      `<strong>${esc(nombre)}</strong> (${esc(correo)}) · <a href="${enlaceWhatsApp(telefono)}" style="color:#176244">${esc(telefono)}</a> · ${esc(nombreZona(r.zona))}`,
      `<strong>Experiencia:</strong> ${esc(r.experiencia_tiempo)} · <strong>Nivel:</strong> ${esc(r.nivel)}`,
      `<strong>Objetivo:</strong><br>\n${conSaltos(r.objetivo)}`,
    ],
  });
  refrescar();
  return { ok: true, aviso: 'Recibimos tu solicitud. Diana la evaluará personalmente y te escribiremos por correo.' };
}

/** El alumno responde la información adicional que pidió Diana. */
export async function responderInformacion(id: string, respuesta: string): Promise<Simple> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  const t = texto(respuesta, 3000);
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  if (t.length < 2) return { ok: false, error: 'Escribe tu respuesta.' };
  const { data, error } = await admin.from('solicitudes_privadas').update({ info_respuesta: t, etapa: 'evaluacion', actualizado_en: new Date().toISOString() })
    .eq('id', id).eq('usuario_id', sesion.id).eq('etapa', 'informacion').select('id, nombre, info_pedida').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!data) return { ok: false, error: 'Esta solicitud ya no espera información. Recarga la página.' };
  await avisarAdministradora({
    solicitudId: id, asunto: `Respuesta de ${data.nombre || 'un alumno'} a tu pregunta`, titulo: 'El alumno respondió tu pregunta',
    parrafos: [`<strong>Tu pregunta:</strong><br>\n${conSaltos(String(data.info_pedida ?? ''))}`, `<strong>Su respuesta:</strong><br>\n${conSaltos(t)}`],
  });
  refrescar();
  return { ok: true, aviso: 'Enviamos tu respuesta a Diana.' };
}

/** El alumno confirma el horario propuesto para la sesión inicial. */
export async function confirmarHorario(id: string): Promise<Simple> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  const { data, error } = await admin.from('solicitudes_privadas').update({ horario_confirmado_en: new Date().toISOString(), otro_horario: '' })
    .eq('id', id).eq('usuario_id', sesion.id).eq('etapa', 'aprobada').select('id, nombre').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!data) return { ok: false, error: 'No se pudo confirmar. Recarga la página.' };
  refrescar();
  return { ok: true, aviso: 'Horario confirmado. Ahora puedes realizar el pago.' };
}

/** El alumno no puede a la hora propuesta: le cuenta a Diana qué horarios le sirven. */
export async function pedirOtroHorario(id: string, propuesta: string): Promise<Simple> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  const t = texto(propuesta, 1000);
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  if (t.length < 3) return { ok: false, error: 'Cuéntanos qué días y horas te quedan bien.' };
  const { data, error } = await admin.from('solicitudes_privadas').update({ otro_horario: t, horario_confirmado_en: null, actualizado_en: new Date().toISOString() })
    .eq('id', id).eq('usuario_id', sesion.id).eq('etapa', 'aprobada').select('id, nombre').maybeSingle();
  if (error) return { ok: false, error: errorBd(error) };
  if (!data) return { ok: false, error: 'No se pudo enviar. Recarga la página.' };
  await avisarAdministradora({
    solicitudId: id, asunto: `${data.nombre || 'Un alumno'} necesita otro horario`, titulo: 'El alumno pide otro horario para su sesión inicial',
    parrafos: [`<strong>Horarios que le sirven:</strong><br>\n${conSaltos(t)}`, 'Desde «Gestionar mentoría» puedes cambiar la fecha y la hora: le llega un correo con el nuevo horario.'],
  });
  refrescar();
  return { ok: true, aviso: 'Le enviamos tus horarios a Diana. Te avisaremos por correo cuando cambie la fecha.' };
}

/** El alumno acepta o declina la propuesta de formación. */
export async function responderPropuesta(id: string, acepta: boolean): Promise<Simple & { enlace?: string }> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  if (!esId(id)) return { ok: false, error: 'Propuesta no válida.' };
  const { data: p } = await admin.from('mentoria_propuestas').select('id, solicitud_id, estado, programa, precio_centavos').eq('id', id).maybeSingle();
  if (!p) return { ok: false, error: 'No se encontró la propuesta.' };
  const { data: s } = await admin.from('solicitudes_privadas').select('id, nombre, etapa').eq('id', p.solicitud_id).eq('usuario_id', sesion.id).maybeSingle();
  if (!s) return { ok: false, error: 'No se encontró la propuesta.' };
  if (p.estado !== 'enviada' && !(acepta && p.estado === 'aceptada')) return { ok: false, error: 'Esta propuesta ya fue respondida. Recarga la página.' };
  const ahora = new Date().toISOString();
  const { error } = await admin.from('mentoria_propuestas').update({ estado: acepta ? 'aceptada' : 'rechazada', respondida_en: ahora, actualizado_en: ahora }).eq('id', id);
  if (error) return { ok: false, error: errorBd(error) };
  if (!acepta) await admin.from('solicitudes_privadas').update({ etapa: 'cerrada', estado: 'descartada', motivo_cierre: 'Decidiste no continuar por ahora.', actualizado_en: ahora }).eq('id', s.id);
  await avisarAdministradora({
    solicitudId: s.id as string,
    asunto: acepta ? `${s.nombre || 'Un alumno'} aceptó tu propuesta` : `${s.nombre || 'Un alumno'} no continuará por ahora`,
    titulo: acepta ? 'Propuesta aceptada' : 'El alumno no desea continuar por ahora',
    parrafos: acepta
      ? [`Aceptó «${esc(String(p.programa))}» (${precioTexto(Number(p.precio_centavos))}) y pasó al pago dentro de la academia.`, 'Cuando pague, la mentoría quedará contratada sola. Si el pago no se registra, pulsa «Confirmar pago del programa» en su ficha.']
      : [`Respondió «No deseo continuar por ahora» a «${esc(String(p.programa))}». La solicitud quedó cerrada.`],
  });
  refrescar();
  if (acepta) {
    const pago = await pagarPropuesta(id);
    return pago.ok ? { ok: true, aviso: 'Te llevamos al pago seguro con tarjeta.', enlace: pago.enlace } : pago;
  }
  return { ok: true, aviso: 'Entendido. Gracias por tu tiempo; aquí estaremos cuando quieras retomar.' };
}

/**
 * Pago del programa dentro de la academia (Stripe Checkout). Al completarse, el aviso de Stripe
 * deja la mentoría contratada (lib/pagos/conciliar.ts → activarPropuestaPagada).
 */
export async function pagarPropuesta(id: string): Promise<{ ok: true; enlace: string } | { ok: false; error: string }> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  if (!esId(id)) return { ok: false, error: 'Propuesta no válida.' };
  const { data: p } = await admin.from('mentoria_propuestas').select('id, solicitud_id, estado, programa, precio_centavos').eq('id', id).maybeSingle();
  if (!p) return { ok: false, error: 'No se encontró la propuesta.' };
  const { data: s } = await admin.from('solicitudes_privadas').select('id').eq('id', p.solicitud_id).eq('usuario_id', sesion.id).maybeSingle();
  if (!s) return { ok: false, error: 'No se encontró la propuesta.' };
  if (p.estado === 'pagada') return { ok: false, error: 'Este programa ya está pagado. Recarga la página.' };
  if (p.estado !== 'aceptada') return { ok: false, error: 'Primero acepta la propuesta.' };
  const st = stripe();
  if (!st) return { ok: false, error: 'Los pagos con tarjeta aún no están disponibles. Escríbenos desde Soporte.' };
  const volver = `${await urlDelSitio()}/portal/clases-privadas`;
  try {
    const pago = await st.checkout.sessions.create({
      mode: 'payment',
      locale: 'es',
      customer_email: sesion.correo,
      client_reference_id: p.id as string,
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Number(p.precio_centavos), product_data: { name: `Mentoría 1:1 · ${String(p.programa)}` } } }],
      metadata: { mentoria_propuesta: p.id as string },
      payment_intent_data: { metadata: { mentoria_propuesta: p.id as string }, description: `Mentoría 1:1 · ${String(p.programa)}` },
      success_url: `${volver}?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${volver}?pago=cancelado`,
    });
    return { ok: true, enlace: pago.url! };
  } catch (e) {
    console.error('Stripe no creó la página de pago de la mentoría', e);
    return { ok: false, error: 'No se pudo abrir la página de pago. Inténtalo de nuevo en unos minutos.' };
  }
}

/** El alumno retira una solicitud que aún está en revisión. */
export async function retirarSolicitud(id: string): Promise<Simple> {
  const c = await contexto();
  if (!c) return SIN_SESION;
  const { sesion, admin } = c;
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  const ahora = new Date().toISOString();
  const { error } = await admin.from('solicitudes_privadas').update({ estado: 'descartada', etapa: 'cerrada', motivo_cierre: 'Retiraste esta solicitud.', actualizado_en: ahora })
    .eq('id', id).eq('usuario_id', sesion.id).in('etapa', ['recibida', 'evaluacion', 'informacion']);
  if (error) {
    // Antes de ejecutar supabase/mentorias.sql solo existe «estado».
    const { error: e2 } = await admin.from('solicitudes_privadas').update({ estado: 'descartada', actualizado_en: ahora }).eq('id', id).eq('usuario_id', sesion.id).eq('estado', 'pendiente');
    if (e2) return { ok: false, error: errorBd(e2) };
  }
  refrescar();
  return { ok: true, aviso: 'Solicitud retirada.' };
}
