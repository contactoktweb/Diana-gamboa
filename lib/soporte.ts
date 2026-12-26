/* Soporte técnico: tipos y textos que comparten el portal y la administración. */

export type CategoriaTicket = 'pago' | 'acceso' | 'clase' | 'reembolso' | 'otro';
export type EstadoTicket = 'abierto' | 'respondido' | 'cerrado';
export type AutorMensaje = 'alumno' | 'soporte';

export interface Ticket {
  id: string; numero: number; usuario_id: string | null; correo: string; nombre: string;
  asunto: string; categoria: CategoriaTicket; estado: EstadoTicket;
  creado_en: string; actualizado_en: string; cerrado_en: string | null;
}

export interface MensajeTicket { id: string; autor: AutorMensaje; texto: string; creado_en: string }

export const CATEGORIAS_TICKET: Record<CategoriaTicket, string> = {
  pago: 'Un pago o un cobro',
  acceso: 'Entrar a mi cuenta o al portal',
  clase: 'Una clase, Zoom o una grabación',
  reembolso: 'Una devolución o saldo a favor',
  otro: 'Otro tema',
};

/** Cómo ve el alumno el estado de su consulta. */
export const ESTADO_TICKET_ALUMNO: Record<EstadoTicket, string> = { abierto: 'Esperando respuesta', respondido: 'Respondida', cerrado: 'Cerrada' };
/** Cómo lo ve la administración. */
export const ESTADO_TICKET_ADMIN: Record<EstadoTicket, string> = { abierto: 'Por responder', respondido: 'Respondida', cerrado: 'Cerrada' };

/** Consultas abiertas a la vez por alumno. */
export const MAX_TICKETS_ABIERTOS = 5;
/** Largo máximo de un mensaje (igual que en la base de datos). */
export const MAX_MENSAJE = 5000;

export const esCategoria = (v: unknown): v is CategoriaTicket => typeof v === 'string' && v in CATEGORIAS_TICKET;

/* ---------------------------------------------------------------------
 * Fotos y videos adjuntos (bucket privado «soporte» de Supabase Storage).
 * --------------------------------------------------------------------- */

/** Archivos por mensaje. */
export const MAX_ADJUNTOS = 4;
/** Tamaño máximo de una foto (las grandes del celular se reducen antes de subir). */
export const MAX_MB_IMAGEN = 10;
/** Tamaño máximo de un video (el plan de Supabase no deja subir más de 50 MB por archivo). */
export const MAX_MB_VIDEO = 50;
/** Texto que se guarda cuando el mensaje solo lleva archivos (no se muestra en el chat). */
export const SOLO_ADJUNTOS = '(Archivos adjuntos)';

export type TipoAdjunto = 'imagen' | 'video';
export interface AdjuntoTicket { nombre: string; tipo: TipoAdjunto; url: string }
export interface ArchivoPorSubir { nombre: string; tipo: string; tamano: number }

export const tipoAdjunto = (mime: string): TipoAdjunto | null => mime.startsWith('image/') ? 'imagen' : mime.startsWith('video/') ? 'video' : null;

/** Revisa un archivo antes de subirlo. Devuelve el error para mostrar, o null si sirve. */
export function errorAdjunto(a: ArchivoPorSubir): string | null {
  const tipo = tipoAdjunto(a.tipo);
  if (!tipo) return `«${a.nombre}» no se puede adjuntar: solo fotos o videos.`;
  const max = tipo === 'imagen' ? MAX_MB_IMAGEN : MAX_MB_VIDEO;
  if (a.tamano > max * 1024 * 1024) return tipo === 'video'
    ? `El video «${a.nombre}» pesa más de ${MAX_MB_VIDEO} MB. Graba uno más corto (menos de un minuto) o envía una foto de la pantalla.`
    : `La foto «${a.nombre}» pesa más de ${MAX_MB_IMAGEN} MB.`;
  if (a.tamano <= 0) return `«${a.nombre}» está vacío.`;
  return null;
}

/* ---------------------------------------------------------------------
 * Encuesta al cerrar una consulta: cómo estuvo la atención y qué mejorar.
 * --------------------------------------------------------------------- */

/** Largo máximo de «¿Qué podemos mejorar?». */
export const MAX_MEJORAR = 1000;
/** Etiqueta de cada calificación (la posición es el número de estrellas). */
export const ETIQUETAS_ATENCION = ['', 'Mala', 'Regular', 'Buena', 'Muy buena', '¡Excelente!'];
export interface EncuestaSoporte { calificacion: number; mejorar: string; respondida_en: string }
