import 'server-only';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorAdjunto, MAX_ADJUNTOS, MAX_MB_VIDEO, tipoAdjunto, type AdjuntoTicket, type ArchivoPorSubir } from './soporte';

/**
 * Fotos y videos de las consultas de soporte. Viven en un bucket privado («soporte») que se crea solo
 * la primera vez (no hace falta ejecutar SQL). El navegador sube cada archivo directo a Supabase con un
 * permiso firmado (así un video no pasa por el servidor de la web) a una carpeta temporal del alumno;
 * al enviar el mensaje se mueve a la carpeta de la consulta:
 *   tickets/{consulta}/{mensaje}__{n}-{nombre}
 * Solo el alumno dueño de la consulta y la administración pueden verlos (ver /api/soporte/adjunto).
 */
export const BUCKET_SOPORTE = 'soporte';
const SEPARADOR = '__';

let bucketListo = false;
async function asegurarBucket(admin: SupabaseClient) {
  if (bucketListo) return;
  const { data } = await admin.storage.getBucket(BUCKET_SOPORTE);
  if (!data) {
    const opciones = { public: false, allowedMimeTypes: ['image/*', 'video/*'] };
    const { error } = await admin.storage.createBucket(BUCKET_SOPORTE, { ...opciones, fileSizeLimit: `${MAX_MB_VIDEO}MB` });
    // Si el proyecto tiene un límite general menor, se crea sin límite propio (manda el general).
    if (error && !/exist/i.test(error.message)) {
      const { error: e2 } = await admin.storage.createBucket(BUCKET_SOPORTE, opciones);
      if (e2 && !/exist/i.test(e2.message)) throw e2;
    }
  }
  bucketListo = true;
}

/** Nombre seguro para la ruta, conservando la extensión. */
function nombreSeguro(nombre: string) {
  const ext = (nombre.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? '').toLowerCase();
  const base = nombre.replace(/\.[^.]*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'archivo';
  return ext ? `${base}.${ext}` : base;
}

const carpetaPendiente = (usuarioId: string) => `pendientes/${usuarioId}/`;

/** Permisos firmados para que el navegador suba los archivos a la carpeta temporal de la persona. */
export async function prepararSubidas(admin: SupabaseClient, usuarioId: string, archivos: ArchivoPorSubir[]):
  Promise<{ ok: true; subidas: { ruta: string; token: string }[] } | { ok: false; error: string }> {
  if (!Array.isArray(archivos) || !archivos.length) return { ok: true, subidas: [] };
  if (archivos.length > MAX_ADJUNTOS) return { ok: false, error: `Puedes adjuntar hasta ${MAX_ADJUNTOS} archivos por mensaje.` };
  for (const a of archivos) {
    const e = errorAdjunto({ nombre: String(a?.nombre ?? ''), tipo: String(a?.tipo ?? ''), tamano: Number(a?.tamano ?? 0) });
    if (e) return { ok: false, error: e };
  }
  try { await asegurarBucket(admin); }
  catch (e) { console.error('Bucket de soporte', e); return { ok: false, error: 'No se pudieron preparar los archivos. Envía el mensaje sin ellos o inténtalo más tarde.' }; }
  const lote = randomUUID();
  const subidas = [];
  for (const [i, a] of archivos.entries()) {
    const ruta = `${carpetaPendiente(usuarioId)}${lote}/${i + 1}-${nombreSeguro(a.nombre)}`;
    const { data, error } = await admin.storage.from(BUCKET_SOPORTE).createSignedUploadUrl(ruta);
    if (error || !data) { console.error('Subida de soporte', error); return { ok: false, error: 'No se pudieron preparar los archivos. Inténtalo de nuevo.' }; }
    subidas.push({ ruta, token: data.token });
  }
  return { ok: true, subidas };
}

/** Solo rutas temporales de esta persona (nadie puede adjuntar archivos ajenos). */
export function rutasValidas(usuarioId: string, rutas: unknown): string[] {
  if (!Array.isArray(rutas)) return [];
  const pre = carpetaPendiente(usuarioId);
  return rutas.filter((r): r is string => typeof r === 'string' && r.startsWith(pre) && !r.includes('..') && r.split('/').length === 4).slice(0, MAX_ADJUNTOS);
}

/** Pasa los archivos subidos a la carpeta de la consulta, unidos al mensaje. Devuelve cuántos quedaron. */
export async function guardarAdjuntos(admin: SupabaseClient, ticketId: string, mensajeId: string, rutas: string[]) {
  let n = 0;
  for (const ruta of rutas) {
    const nombre = ruta.split('/').pop()!;
    const { error } = await admin.storage.from(BUCKET_SOPORTE).move(ruta, `tickets/${ticketId}/${mensajeId}${SEPARADOR}${nombre}`);
    if (error) console.error('Adjunto de soporte no guardado', ruta, error);
    else n++;
  }
  return n;
}

const TIPO_POR_EXTENSION: Record<string, string> = { mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', '3gp': 'video/3gpp', avi: 'video/x-msvideo', mkv: 'video/x-matroska' };

/** Los adjuntos de una consulta, agrupados por mensaje. Los enlaces pasan por /api/soporte/adjunto (revisa permisos). */
export async function adjuntosDeTicket(admin: SupabaseClient, ticketId: string): Promise<Record<string, AdjuntoTicket[]>> {
  const { data, error } = await admin.storage.from(BUCKET_SOPORTE).list(`tickets/${ticketId}`, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
  if (error || !data) return {};
  const grupos: Record<string, AdjuntoTicket[]> = {};
  for (const o of data) {
    const [mensajeId, resto] = o.name.split(SEPARADOR);
    if (!mensajeId || !resto) continue;
    const mime = (o.metadata as { mimetype?: string } | null)?.mimetype ?? '';
    const ext = resto.split('.').pop()?.toLowerCase() ?? '';
    const tipo = tipoAdjunto(mime) ?? (TIPO_POR_EXTENSION[ext] ? 'video' : 'imagen');
    (grupos[mensajeId] ??= []).push({
      nombre: resto.replace(/^\d+-/, ''),
      tipo,
      url: `/api/soporte/adjunto?t=${ticketId}&a=${encodeURIComponent(o.name)}`,
    });
  }
  return grupos;
}

/** Enlace temporal (5 minutos) a un adjunto, o null si el nombre no es válido. */
export async function enlaceAdjunto(admin: SupabaseClient, ticketId: string, nombre: string) {
  if (!nombre || nombre.includes('/') || nombre.includes('..') || !nombre.includes(SEPARADOR)) return null;
  const { data } = await admin.storage.from(BUCKET_SOPORTE).createSignedUrl(`tickets/${ticketId}/${nombre}`, 300);
  return data?.signedUrl ?? null;
}

/** Línea para el correo de aviso. */
export const textoConAdjuntos = (texto: string, n: number) => n
  ? `${texto}\n\n📎 ${n === 1 ? 'Adjuntó 1 archivo' : `Adjuntó ${n} archivos`} (míralos en la conversación).`
  : texto;
