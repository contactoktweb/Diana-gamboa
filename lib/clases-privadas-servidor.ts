import 'server-only';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorBd } from '@/lib/bd';
import { aInstante, ZONAS } from '@/lib/eventos/formato';
import { crearReunionZoom, zoomApiActiva } from '@/lib/zoom';
import { AVISO_CLASE_PRIVADA, zonaValida } from '@/lib/clases-privadas';

/*
 * Crea una clase privada 1 a 1: un evento privado de un cupo (solo lo ven el alumno y la administración),
 * con su sala de Zoom si se pide. La usan «Programar esta clase» y las mentorías (sesión inicial y clases).
 */

const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export interface NuevaClase {
  alumno: { id: string | null; correo: string; nombre: string };
  titulo: string; subtitulo?: string; etiqueta?: string;
  tema: string; nota: string; fecha: string; hora: string; zona: string;
  duracion: number; precio: number; crearZoom: boolean; enlacePago?: string;
  solicitudId?: string | null; tipo?: 'clase' | 'sesion_inicial'; numero?: number | null;
}

/** Valida fecha, hora, zona y duración. Devuelve el instante de inicio o un error para la persona. */
export function validarHorario(d: { fecha: string; hora: string; zona: string; duracion?: number }): { ok: true; inicio: string; zona: string } | { ok: false; error: string } {
  const zona = ZONAS.some(z => z.zona === d.zona) || zonaValida(d.zona) ? d.zona : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha ?? '')) return { ok: false, error: 'Elige la fecha.' };
  if (!/^\d{2}:\d{2}$/.test(d.hora ?? '')) return { ok: false, error: 'Elige la hora.' };
  if (!zona) return { ok: false, error: 'Elige la zona horaria de la hora que escribiste.' };
  if (d.duracion !== undefined && !(d.duracion >= 15 && d.duracion <= 600)) return { ok: false, error: 'La duración debe ser de 15 a 600 minutos.' };
  const inicio = aInstante(d.fecha, d.hora, zona);
  if (new Date(inicio).getTime() < Date.now() - 60 * 60000) return { ok: false, error: 'La fecha y la hora ya pasaron. Revisa el día.' };
  return { ok: true, inicio, zona };
}

/** «25», «25.50», «US$ 25,50» → centavos (NaN si no es un número). */
export const aCentavos = (v: unknown) => Math.round(Number(String(v || '0').replace(/\s|US\$|\$/g, '').replace(',', '.')) * 100);

export async function crearClasePrivada(admin: SupabaseClient, d: NuevaClase):
  Promise<{ ok: true; eventoId: string; slug: string; inicio: string; zona: string; avisos: string[] } | { ok: false; error: string }> {
  const duracion = Math.round(Number(d.duracion));
  const h = validarHorario({ fecha: d.fecha, hora: d.hora, zona: d.zona, duracion });
  if (!h.ok) return h;
  const precio = Math.round(Number(d.precio));
  if (!Number.isFinite(precio) || precio < 0 || (precio > 0 && precio < 50)) return { ok: false, error: 'Escribe el valor en dólares: 0 si es sin costo, o desde 0.50.' };
  const enlacePago = linea(d.enlacePago, 300);
  if (enlacePago && !/^https:\/\/\S+$/.test(enlacePago)) return { ok: false, error: 'El enlace de pago debe empezar por https://' };
  const { inicio, zona } = h;
  const titulo = linea(d.titulo, 160);
  const tema = String(d.tema ?? '').trim().slice(0, 2000);
  const nota = String(d.nota ?? '').trim().slice(0, 2000);

  const slug = `clase-privada-${randomBytes(4).toString('hex')}`;
  const contenido = [tema ? `## Lo que vamos a trabajar\n\n${tema}` : '', nota ? `## Antes de la clase\n\n${nota}` : ''].filter(Boolean).join('\n\n');
  const { data: ev, error: e1 } = await admin.from('eventos_privados').insert({
    slug, titulo, subtitulo: d.subtitulo ?? 'Clase privada 1 a 1 por Zoom con Diana Gamboa', detalles: '', resumen: '', contenido, acceso: '', aviso: AVISO_CLASE_PRIVADA,
    fecha_tipo: 'exacta', fecha: d.fecha, fecha_fin: null, hora_inicio: inicio, fecha_periodo: null, fecha_mes: null, fecha_anio: null,
    horario: `${duracion} minutos`, precio_centavos: precio, cupos: 1, inscripcion_abierta: true, visible: true, recordatorios: true,
    enlace_pago: enlacePago, etiqueta: d.etiqueta ?? 'CLASE PRIVADA 1 A 1', en_lista: false, solo_lista_espera: false, lista_de: null, privada: true,
  }).select('id').single();
  if (e1 || !ev) return { ok: false, error: errorBd(e1 ?? {}) };
  const eventoId = ev.id as string;

  const fila: Record<string, unknown> = {
    evento_id: eventoId, usuario_id: d.alumno.id, correo: d.alumno.correo, nombre: d.alumno.nombre, tema, duracion_min: duracion, solicitud_id: d.solicitudId ?? null,
  };
  // Columnas de las mentorías (supabase/mentorias.sql): solo se envían cuando se usan.
  if (d.tipo && d.tipo !== 'clase') fila.tipo = d.tipo;
  if (d.numero) fila.numero = d.numero;
  const { error: e2 } = await admin.from('clases_privadas').insert(fila);
  if (e2) {
    await admin.from('eventos_privados').delete().eq('id', eventoId);
    return { ok: false, error: errorBd(e2) };
  }

  // Sin costo: queda confirmada de una vez (si aún no tiene cuenta, se une a ella al registrarse con ese correo).
  if (precio === 0) {
    await admin.from('inscripciones').insert({
      evento_id: eventoId, usuario_id: d.alumno.id, nombre: d.alumno.nombre, correo: d.alumno.correo, estado: 'pagada', monto_centavos: 0, pagado_en: new Date().toISOString(),
    });
  }

  const avisos: string[] = [];
  if (d.crearZoom) {
    if (!zoomApiActiva) avisos.push('La sala de Zoom no se creó: falta la app de Zoom en Vercel. Pégala desde «Sala de Zoom» en la clase.');
    else {
      try {
        const { reunion, clave } = await crearReunionZoom({ titulo, inicio, dias: 1, duracionMin: duracion });
        const { error } = await admin.from('eventos_zoom').upsert({ evento_id: eventoId, reunion, clave, actualizado_en: new Date().toISOString() });
        if (error) throw new Error(error.message);
      } catch (e) {
        avisos.push(`La sala de Zoom no se creó (${(e as Error).message}). Créala desde «Sala de Zoom» en la clase.`);
      }
    }
  }
  return { ok: true, eventoId, slug, inicio, zona, avisos };
}

/** «martes 16 de diciembre, 6:00 p. m.» en la zona dada. */
export const cuandoEnZona = (iso: string, zona: string) =>
  new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: zona }).format(new Date(iso));
