import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';
import { urlDelSitio } from '@/lib/sitio';
import { primerNombre } from '@/lib/eventos/pago';
import type { Etapa, EstadoAlumno } from '@/lib/mentorias';

/* Mentorías 1:1: datos de una solicitud y correos cortos con un botón a la sección correspondiente. */

export interface SolicitudMentoria {
  id: string; usuario_id: string; nombre: string; correo: string; telefono: string | null;
  tema: string; disponibilidad: string; zona: string; estado: string; evento_id: string | null; creado_en: string; actualizado_en: string;
  experiencia_tiempo: string; nivel: string; instrumentos: string[]; operativa: string; plataformas: string;
  areas: string[]; areas_otro: string; dificultad: string; objetivo: string; autonomia: string; cuestionario_completo: boolean;
  etapa: Etapa; info_pedida: string; info_respuesta: string; sesion_evento_id: string | null;
  horario_confirmado_en: string | null; otro_horario: string; motivo_cierre: string;
}

export interface Propuesta {
  id: string; solicitud_id: string; programa: string; objetivo: string; contenidos: string; num_clases: number; duracion_min: number;
  precio_centavos: number; pdf_ruta: string | null; pdf_nombre: string | null; enlace_pago: string;
  estado: 'enviada' | 'aceptada' | 'pagada' | 'rechazada' | 'retirada'; respondida_en: string | null; pagada_en: string | null; creado_en: string;
}

export interface ClaseMentoria {
  evento_id: string; tema: string; duracion_min: number; tipo: 'clase' | 'sesion_inicial'; numero: number | null; cancelada: boolean;
  slug: string; titulo: string; hora_inicio: string | null; fecha: string | null; precio_centavos: number; enlace_pago: string;
  pagada: boolean; verificacion: boolean; sala: boolean;
}

/** Clases (y sesión inicial) de una solicitud, en orden cronológico, con su estado de pago y sala. */
export async function clasesDeSolicitud(admin: SupabaseClient, solicitudId: string): Promise<ClaseMentoria[]> {
  const { data: filas } = await admin.from('clases_privadas').select('evento_id, tema, duracion_min, tipo, numero, cancelada').eq('solicitud_id', solicitudId);
  const ids = (filas ?? []).map(f => f.evento_id as string);
  if (!ids.length) return [];
  const [{ data: eventos }, { data: inscripciones }, { data: salas }] = await Promise.all([
    admin.from('eventos_privados').select('id, slug, titulo, hora_inicio, fecha, precio_centavos, enlace_pago').in('id', ids),
    admin.from('inscripciones').select('evento_id, estado').in('evento_id', ids).in('estado', ['pagada', 'verificacion']),
    admin.from('eventos_zoom').select('evento_id').in('evento_id', ids),
  ]);
  const ev = new Map((eventos ?? []).map(e => [e.id as string, e]));
  const pagadas = new Set((inscripciones ?? []).filter(i => i.estado === 'pagada').map(i => i.evento_id as string));
  const enVerificacion = new Set((inscripciones ?? []).filter(i => i.estado === 'verificacion').map(i => i.evento_id as string));
  const conSala = new Set((salas ?? []).map(s => s.evento_id as string));
  return (filas ?? []).filter(f => ev.has(f.evento_id as string)).map(f => {
    const e = ev.get(f.evento_id as string)!;
    return {
      evento_id: f.evento_id as string, tema: (f.tema as string) ?? '', duracion_min: Number(f.duracion_min), tipo: (f.tipo as 'clase' | 'sesion_inicial') ?? 'clase',
      numero: (f.numero as number | null) ?? null, cancelada: Boolean(f.cancelada),
      slug: e.slug as string, titulo: e.titulo as string, hora_inicio: (e.hora_inicio as string | null) ?? null, fecha: (e.fecha as string | null) ?? null,
      precio_centavos: Number(e.precio_centavos ?? 0), enlace_pago: (e.enlace_pago as string) ?? '',
      pagada: pagadas.has(f.evento_id as string), verificacion: enVerificacion.has(f.evento_id as string), sala: conSala.has(f.evento_id as string),
    };
  }).sort((a, b) => (a.hora_inicio ?? a.fecha ?? '').localeCompare(b.hora_inicio ?? b.fecha ?? ''));
}

/** Estado que ve el alumno, según la etapa y lo que ya pasó con la sesión inicial y las clases. */
export function estadoAlumno(s: Pick<SolicitudMentoria, 'etapa'>, clases: ClaseMentoria[]): EstadoAlumno {
  switch (s.etapa) {
    case 'recibida': return 'recibida';
    case 'evaluacion': return 'evaluacion';
    case 'informacion': return 'informacion';
    case 'aprobada': {
      const sesion = clases.find(c => c.tipo === 'sesion_inicial' && !c.cancelada);
      return sesion?.pagada ? 'confirmada' : 'pendiente_pago';
    }
    case 'propuesta': return 'propuesta';
    case 'contratada': return clases.some(c => c.tipo === 'clase' && !c.cancelada) ? 'en_curso' : 'contratada';
    case 'finalizada': return 'finalizada';
    default: return 'cerrada';
  }
}

/** Correo breve al alumno con un botón a su sección de mentorías. */
export async function avisarAlumno(d: { correo: string; nombre: string; asunto: string; titulo: string; parrafos: string[]; boton: string; destino?: string }) {
  try {
    const sitio = await urlDelSitio();
    const nombre = primerNombre(d.nombre);
    await enviarCorreo({ para: d.correo, ...correoGenerico({
      sitio, asunto: d.asunto, previa: d.parrafos[0]?.replace(/<[^>]+>/g, '').slice(0, 120) ?? d.asunto,
      etiqueta: 'Mentorías 1:1', titulo: d.titulo,
      parrafos: [`Hola${nombre ? `, ${esc(nombre)}` : ''}.`, ...d.parrafos], boton: { texto: d.boton, enlace: `${sitio}${d.destino ?? '/portal/clases-privadas'}` },
    }) });
    return true;
  } catch (e) {
    console.error('Correo de mentoría no enviado:', e);
    return false;
  }
}

/** Aviso a Diana con un botón a la ficha de la mentoría. */
export async function avisarAdministradora(d: { solicitudId?: string; asunto: string; titulo: string; parrafos: string[] }) {
  try {
    const sitio = await urlDelSitio();
    await enviarCorreo({ para: CORREO_ADMINISTRADORA, ...correoGenerico({
      sitio, asunto: d.asunto, previa: d.titulo, etiqueta: 'Mentorías 1:1', titulo: d.titulo, parrafos: d.parrafos,
      boton: { texto: 'Gestionar mentoría', enlace: `${sitio}/admin/clases-privadas${d.solicitudId ? `/${d.solicitudId}` : ''}` },
    }) });
  } catch (e) {
    console.error('Aviso de mentoría a la administración no enviado:', e);
  }
}

export const conSaltos = (s: string) => esc(s).replace(/\n/g, '<br>\n');
