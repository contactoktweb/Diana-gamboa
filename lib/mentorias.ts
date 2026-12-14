/* Mentorías 1:1: preguntas del cuestionario, etapas y textos que comparten el portal y la administración. */

export const OPCIONES_EXPERIENCIA = ['Todavía no he comenzado', 'Menos de 6 meses', 'Entre 6 meses y 1 año', 'Entre 1 y 3 años', 'Más de 3 años'];
export const OPCIONES_NIVEL = ['Principiante', 'Intermedio', 'Avanzado'];
export const OPCIONES_INSTRUMENTOS = ['Acciones', 'Opciones', 'Futuros', 'Otros', 'Todavía no opero'];
export const OPCIONES_OPERATIVA = ['Scalping', 'Intraday', 'Swing trading', 'Largo plazo', 'Todavía no tengo una operativa definida'];
export const OPCIONES_AREAS = [
  'Lectura y estructura del mercado', 'Identificación de tendencias', 'Afinación de entradas y salidas', 'Indicadores y temporalidades',
  'Selección de contratos CALL y PUT', 'Gestión del riesgo', 'Construcción de un plan de trading', 'Disciplina operativa', 'Manejo de plataformas', 'Otros',
];

/** Respuestas del cuestionario (lo que el alumno escribe o elige). */
export interface Cuestionario {
  nombre: string; telefono: string; disponibilidad: string; zona: string;
  experiencia_tiempo: string; nivel: string; instrumentos: string[]; operativa: string; plataformas: string;
  areas: string[]; areas_otro: string; dificultad: string; objetivo: string; autonomia: string;
}

export const PREGUNTAS_ABIERTAS: { campo: 'dificultad' | 'objetivo' | 'autonomia'; texto: string }[] = [
  { campo: 'dificultad', texto: '¿Cuál es la principal dificultad que enfrentas actualmente en el mercado?' },
  { campo: 'objetivo', texto: '¿Cuál es tu objetivo principal al solicitar una mentoría con Diana?' },
  { campo: 'autonomia', texto: '¿Qué te gustaría ser capaz de hacer de manera autónoma al finalizar tu formación?' },
];

export type Etapa = 'recibida' | 'evaluacion' | 'informacion' | 'aprobada' | 'propuesta' | 'contratada' | 'finalizada' | 'cerrada';
export const ETAPAS_ACTIVAS: Etapa[] = ['recibida', 'evaluacion', 'informacion', 'aprobada', 'propuesta', 'contratada'];
export const esActiva = (e: string) => ETAPAS_ACTIVAS.includes(e as Etapa);

/** Nombre de la etapa para la administración. */
export const ETAPA_ADMIN: Record<Etapa, string> = {
  recibida: 'Nueva', evaluacion: 'En evaluación', informacion: 'Esperando información', aprobada: 'Sesión inicial',
  propuesta: 'Propuesta enviada', contratada: 'Mentoría contratada', finalizada: 'Finalizada', cerrada: 'Cerrada',
};

/**
 * Estado que ve el alumno. Algunos dependen del pago de la sesión inicial o de si ya hay clases,
 * por eso se calcula con esos datos y no solo con la etapa guardada.
 */
export type EstadoAlumno =
  | 'recibida' | 'evaluacion' | 'informacion' | 'pendiente_pago' | 'confirmada' | 'propuesta'
  | 'contratada' | 'en_curso' | 'finalizada' | 'cerrada';

export const ESTADO_ALUMNO: Record<EstadoAlumno, { titulo: string; texto: string }> = {
  recibida: { titulo: 'Solicitud recibida', texto: 'Recibimos tu solicitud. Diana la revisará personalmente.' },
  evaluacion: { titulo: 'Solicitud en evaluación', texto: 'Diana está revisando tu información. Te avisaremos por correo.' },
  informacion: { titulo: 'Diana necesita un dato más', texto: 'Responde la pregunta de Diana para continuar con tu solicitud.' },
  pendiente_pago: { titulo: 'Sesión inicial pendiente de pago', texto: 'Tu solicitud fue aprobada. Revisa tu invitación y confirma tu sesión.' },
  confirmada: { titulo: 'Sesión inicial confirmada', texto: 'Tu sesión está confirmada. Entra por Zoom el día y la hora indicados.' },
  propuesta: { titulo: 'Propuesta de formación disponible', texto: 'Diana preparó una propuesta solo para ti. Revísala con calma.' },
  contratada: { titulo: 'Mentoría contratada', texto: 'Tu mentoría está contratada. Diana programará tus clases.' },
  en_curso: { titulo: 'Mentoría en curso', texto: 'Aquí tienes tus próximas clases y las que ya realizaste.' },
  finalizada: { titulo: 'Mentoría finalizada', texto: 'Completaste tu mentoría. Tus clases y grabaciones siguen aquí.' },
  cerrada: { titulo: 'Solicitud cerrada', texto: 'Esta solicitud está cerrada.' },
};

/** Pasos que se muestran arriba para que el alumno sepa dónde está. */
export const PASOS_ALUMNO = ['Solicitud', 'Evaluación', 'Sesión inicial', 'Propuesta', 'Mentoría'];
export function pasoActual(e: EstadoAlumno): number {
  switch (e) {
    case 'recibida': return 0;
    case 'evaluacion': case 'informacion': return 1;
    case 'pendiente_pago': case 'confirmada': return 2;
    case 'propuesta': return 3;
    default: return 4;
  }
}

/** «estado» de la tabla anterior que acompaña a cada etapa (lo usan los contadores que ya existían). */
export const estadoLegado = (e: Etapa) => (e === 'recibida' || e === 'evaluacion' || e === 'informacion' ? 'pendiente' : e === 'cerrada' ? 'descartada' : 'programada');

export const SESION_INICIAL = 'Sesión inicial de evaluación 1:1';
