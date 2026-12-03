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
