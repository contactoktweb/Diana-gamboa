/* Clases privadas 1 a 1: textos y zonas horarias que comparten el portal y la administración. */

/** Zonas horarias que puede elegir el alumno al pedir su clase (la de su dispositivo se agrega sola si no está). */
export const ZONAS_ALUMNO: { zona: string; nombre: string }[] = [
  { zona: 'America/Bogota', nombre: 'Colombia, Perú, Ecuador y Panamá' },
  { zona: 'America/Mexico_City', nombre: 'México (centro) y Centroamérica' },
  { zona: 'America/Caracas', nombre: 'Venezuela y Bolivia' },
  { zona: 'America/Santo_Domingo', nombre: 'República Dominicana y Puerto Rico' },
  { zona: 'America/Santiago', nombre: 'Chile' },
  { zona: 'America/Argentina/Buenos_Aires', nombre: 'Argentina y Uruguay' },
  { zona: 'America/Asuncion', nombre: 'Paraguay' },
  { zona: 'America/New_York', nombre: 'EE. UU. (hora del Este)' },
  { zona: 'America/Chicago', nombre: 'EE. UU. (hora del Centro)' },
  { zona: 'America/Denver', nombre: 'EE. UU. (hora de la Montaña)' },
  { zona: 'America/Los_Angeles', nombre: 'EE. UU. (hora del Pacífico)' },
  { zona: 'Europe/Madrid', nombre: 'España' },
];

/** «America/Bogota» → «Colombia, Perú, Ecuador y Panamá» (o el nombre de la zona si no está en la lista). */
export const nombreZona = (z: string) => ZONAS_ALUMNO.find(x => x.zona === z)?.nombre ?? z.split('/').pop()?.replace(/_/g, ' ') ?? z;

/** ¿Es una zona horaria que el navegador y el servidor reconocen? */
export function zonaValida(z: unknown): z is string {
  if (typeof z !== 'string' || !/^[A-Za-z]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(z)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; }
}

export type EstadoSolicitud = 'pendiente' | 'programada' | 'descartada';
export const ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = { pendiente: 'En revisión', programada: 'Programada', descartada: 'No se programó' };

/** Solicitudes en revisión a la vez por alumno. */
export const MAX_SOLICITUDES_PENDIENTES = 3;

export const AVISO_CLASE_PRIVADA = 'Esta clase es educativa y no es una recomendación de inversión ni asesoría financiera. Invertir tiene riesgos y puedes perder dinero. Cada persona es responsable de sus propias decisiones.';
