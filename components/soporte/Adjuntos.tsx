'use client';

import { useEffect, useId, useMemo } from 'react';
import { ImagePlus, Film, X } from 'lucide-react';
import { supabaseNavegador } from '@/lib/supabase/cliente';
import { errorAdjunto, MAX_ADJUNTOS, MAX_MB_VIDEO, type ArchivoPorSubir } from '@/lib/soporte';

type Preparar = (archivos: ArchivoPorSubir[]) => Promise<{ ok: true; subidas: { ruta: string; token: string }[] } | { ok: false; error: string }>;

/** Reduce las fotos grandes del celular antes de subirlas (máximo 2000 px, JPEG). */
async function reducir(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/') || archivo.type === 'image/gif' || archivo.size < 1.5 * 1024 * 1024) return archivo;
  try {
    const img = await createImageBitmap(archivo);
    const escala = Math.min(1, 2000 / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala); lienzo.height = Math.round(img.height * escala);
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>(r => lienzo.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : archivo;
  } catch { return archivo; }
}

/** Algunos celulares no dicen el tipo del video: se deduce por la extensión. */
function tipoDe(f: File) {
  if (f.type) return f.type;
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  return ({ mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', '3gp': 'video/3gpp', heic: 'image/heic', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' } as Record<string, string>)[ext] ?? '';
}

/**
 * Sube los archivos elegidos directo a Supabase y devuelve sus rutas para enviarlas con el mensaje.
 * Nunca lanza error: lo devuelve para mostrarlo junto al botón.
 */
export async function subirAdjuntos(preparar: Preparar, archivos: File[], progreso: (texto: string) => void):
  Promise<{ ok: true; rutas: string[] } | { ok: false; error: string }> {
  if (!archivos.length) return { ok: true, rutas: [] };
  try {
    const listos = await Promise.all(archivos.map(reducir));
    const datos = listos.map(f => ({ nombre: f.name, tipo: tipoDe(f), tamano: f.size }));
    const p = await preparar(datos);
    if (!p.ok) return p;
    const sb = supabaseNavegador();
    if (!sb) return { ok: false, error: 'No se pudo conectar. Inténtalo más tarde.' };
    for (const [i, s] of p.subidas.entries()) {
      progreso(listos.length === 1 ? 'Subiendo el archivo…' : `Subiendo archivo ${i + 1} de ${listos.length}…`);
      const { error } = await sb.storage.from('soporte').uploadToSignedUrl(s.ruta, s.token, listos[i], { contentType: datos[i].tipo || undefined });
      if (error) {
        console.error(error);
        return { ok: false, error: /size|large|exceed/i.test(error.message)
          ? `«${listos[i].name}» es demasiado grande. Envía un video más corto o una foto.`
          : `No se pudo subir «${listos[i].name}». Revisa tu conexión e inténtalo de nuevo.` };
      }
    }
    return { ok: true, rutas: p.subidas.map(s => s.ruta) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: 'No se pudieron subir los archivos: revisa tu conexión e inténtalo de nuevo.' };
  }
}

/** Botón grande para elegir fotos o videos, con la lista de lo elegido y la opción de quitar cada uno. */
export default function ElegirAdjuntos({ archivos, onChange, onError, deshabilitado }: {
  archivos: File[]; onChange: (a: File[]) => void; onError: (e: string) => void; deshabilitado?: boolean;
}) {
  const id = useId();
  const vistas = useMemo(() => archivos.map(f => f.type.startsWith('image/') ? URL.createObjectURL(f) : null), [archivos]);
  useEffect(() => () => vistas.forEach(v => v && URL.revokeObjectURL(v)), [vistas]);

  function agregar(lista: FileList | null) {
    onError('');
    const nuevos: File[] = [];
    for (const f of [...(lista ?? [])]) {
      const e = errorAdjunto({ nombre: f.name, tipo: tipoDe(f), tamano: f.type.startsWith('image/') ? Math.min(f.size, 1) : f.size });
      if (e) { onError(e); continue; }
      nuevos.push(f);
    }
    const todos = [...archivos, ...nuevos];
    if (todos.length > MAX_ADJUNTOS) onError(`Puedes adjuntar hasta ${MAX_ADJUNTOS} archivos por mensaje.`);
    onChange(todos.slice(0, MAX_ADJUNTOS));
  }

  const lleno = archivos.length >= MAX_ADJUNTOS;
  return <div className="soporte-adjuntar">
    <input id={id} type="file" accept="image/*,video/*" multiple className="soporte-adjuntar-input" disabled={deshabilitado || lleno}
      onChange={e => { agregar(e.target.files); e.target.value = ''; }} />
    <label htmlFor={id} className={`btn btn-outline soporte-adjuntar-boton ${deshabilitado || lleno ? 'es-deshabilitado' : ''}`} aria-disabled={deshabilitado || lleno}>
      <ImagePlus size={20} aria-hidden="true" /> Adjuntar foto o video
    </label>
    <small className="soporte-adjuntar-ayuda">Opcional. Hasta {MAX_ADJUNTOS} archivos: fotos o capturas de pantalla, y videos cortos (máximo {MAX_MB_VIDEO} MB, menos de un minuto).</small>
    {archivos.length > 0 && <ul className="soporte-adjuntar-lista" aria-label="Archivos para enviar">
      {archivos.map((f, i) => <li key={`${f.name}-${i}`}>
        {vistas[i] ? <img src={vistas[i]!} alt="" /> : <span className="soporte-adjuntar-icono"><Film size={22} aria-hidden="true" /></span>}
        <span className="soporte-adjuntar-nombre">{f.name}<small>{(f.size / 1024 / 1024).toFixed(1)} MB</small></span>
        <button type="button" className="btn btn-outline btn-sm" disabled={deshabilitado} onClick={() => onChange(archivos.filter((_, j) => j !== i))}
          aria-label={`Quitar ${f.name}`}><X size={16} aria-hidden="true" /> Quitar</button>
      </li>)}
    </ul>}
  </div>;
}
