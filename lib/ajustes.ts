import 'server-only';
import { cache } from 'react';
import { supabaseAdmin } from '@/lib/supabase/admin';

/*
 * Ajustes editables desde la administración (tabla «ajustes»). Si la tabla aún no existe,
 * se usan los valores predeterminados: todo apagado y sin precios inventados.
 */

export interface AjustesMembresia {
  /** Se puede comprar desde el portal. */
  activa: boolean;
  nombre: string;
  /** Precio de cada periodo (centavos de dólar). */
  precio_centavos: number;
  intervalo: 'month' | 'year';
  /** Un beneficio por línea. */
  beneficios: string;
  /** % de descuento para miembros en las clases privadas 1 a 1. */
  descuento_privadas: number;
  /** % de descuento para miembros en los talleres grabados. */
  descuento_talleres: number;
  /** Miembros del canal de YouTube: se activan a mano mientras se define la conexión con YouTube. */
  youtube_activo: boolean;
  youtube_texto: string;
}

export interface AjustesPrivadas {
  /** Interruptor general: apagadas, los alumnos no ven las mentorías (salvo quien ya tiene una). Solo se enciende desde la administración. */
  activas: boolean;
  /** Los alumnos pueden pedir una clase 1 a 1 desde su portal. */
  abiertas: boolean;
  /** Precio de referencia que ven los alumnos (0 = «a convenir»). */
  precio_centavos: number;
  duracion_min: number;
  descripcion: string;
  /** Pantalla de bienvenida de las mentorías (la ve el alumno antes de solicitar). */
  bienvenida_titulo: string;
  bienvenida_texto: string;
  /** Un paso por línea («¿Cómo funciona?»). */
  bienvenida_pasos: string;
  bienvenida_nota: string;
  /** Sesión inicial de evaluación: valores que se proponen al aprobar una solicitud. */
  sesion_precio_centavos: number;
  sesion_duracion_min: number;
  sesion_descripcion: string;
}

export const MEMBRESIA_PREDETERMINADA: AjustesMembresia = {
  activa: false, nombre: 'Membresía Diana Gamboa', precio_centavos: 0, intervalo: 'month',
  beneficios: 'Material exclusivo para miembros\nDescuento en las clases privadas 1 a 1\nDescuento en los talleres grabados',
  descuento_privadas: 0, descuento_talleres: 0, youtube_activo: false, youtube_texto: '',
};

export const PRIVADAS_PREDETERMINADO: AjustesPrivadas = {
  activas: false, abiertas: true, precio_centavos: 0, duracion_min: 60,
  descripcion: 'Una clase solo para ti, por Zoom, sobre el tema que necesites: revisar tu plan, resolver dudas de opciones o practicar el análisis de un gráfico. Cuéntanos qué te gustaría trabajar y cuándo te queda bien; Diana te propone la fecha y la hora.',
  bienvenida_titulo: 'Bienvenido a las mentorías personalizadas 1:1 con Diana',
  bienvenida_texto: 'Un espacio de formación individual diseñado de acuerdo con tus conocimientos, necesidades y objetivos de aprendizaje.',
  bienvenida_pasos: [
    'Completa el cuestionario de solicitud.',
    'Diana evaluará personalmente tu información.',
    'Si tu solicitud es aprobada, recibirás una invitación para una sesión inicial de evaluación por Zoom, con costo.',
    'Después de esta conversación, recibirás una propuesta de formación personalizada con los contenidos, número de clases, duración y precio.',
    'Si aceptas la propuesta, podrás realizar el pago y comenzar tu mentoría.',
  ].join('\n'),
  bienvenida_nota: 'Completar la solicitud es gratuito y no implica ningún compromiso de contratación.',
  sesion_precio_centavos: 5000, sesion_duracion_min: 45,
  sesion_descripcion: 'Una conversación por Zoom para conocerte, escuchar tus necesidades, evaluar tus conocimientos y definir qué formación es la adecuada para ti.',
};

const porcentaje = (v: unknown) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
const centavos = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
const texto = (v: unknown, def: string, max: number) => (typeof v === 'string' ? v.slice(0, max) : def);

/** Lee un ajuste (sin caché entre visitas: los cambios se ven al instante). */
const leer = cache(async (clave: string): Promise<Record<string, unknown> | null> => {
  const admin = supabaseAdmin();
  if (!admin) return null;
  const { data, error } = await admin.from('ajustes').select('valor').eq('clave', clave).maybeSingle();
  if (error || !data) return null;
  return (data.valor ?? null) as Record<string, unknown> | null;
});

export async function ajustesMembresia(): Promise<AjustesMembresia> {
  const v = await leer('membresia');
  const d = MEMBRESIA_PREDETERMINADA;
  if (!v) return d;
  return {
    activa: Boolean(v.activa), nombre: texto(v.nombre, d.nombre, 80) || d.nombre,
    precio_centavos: centavos(v.precio_centavos), intervalo: v.intervalo === 'year' ? 'year' : 'month',
    beneficios: texto(v.beneficios, d.beneficios, 2000), descuento_privadas: porcentaje(v.descuento_privadas),
    descuento_talleres: porcentaje(v.descuento_talleres), youtube_activo: Boolean(v.youtube_activo), youtube_texto: texto(v.youtube_texto, '', 600),
  };
}

export async function ajustesPrivadas(): Promise<AjustesPrivadas> {
  const v = await leer('clases_privadas');
  const d = PRIVADAS_PREDETERMINADO;
  if (!v) return d;
  return {
    activas: v.activas === true, abiertas: v.abiertas !== false, precio_centavos: centavos(v.precio_centavos),
    duracion_min: Math.min(600, Math.max(15, Math.round(Number(v.duracion_min) || d.duracion_min))),
    descripcion: texto(v.descripcion, d.descripcion, 2000) || d.descripcion,
    bienvenida_titulo: texto(v.bienvenida_titulo, d.bienvenida_titulo, 160) || d.bienvenida_titulo,
    bienvenida_texto: texto(v.bienvenida_texto, d.bienvenida_texto, 1000) || d.bienvenida_texto,
    bienvenida_pasos: texto(v.bienvenida_pasos, d.bienvenida_pasos, 2000) || d.bienvenida_pasos,
    bienvenida_nota: texto(v.bienvenida_nota, d.bienvenida_nota, 500),
    sesion_precio_centavos: v.sesion_precio_centavos === undefined ? d.sesion_precio_centavos : centavos(v.sesion_precio_centavos),
    sesion_duracion_min: Math.min(600, Math.max(15, Math.round(Number(v.sesion_duracion_min) || d.sesion_duracion_min))),
    sesion_descripcion: texto(v.sesion_descripcion, d.sesion_descripcion, 1000) || d.sesion_descripcion,
  };
}

/** «month» → «mes». */
export const periodoTexto = (i: 'month' | 'year') => (i === 'year' ? 'año' : 'mes');
