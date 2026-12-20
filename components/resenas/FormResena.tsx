'use client';

import { useState, useTransition } from 'react';
import { Paperclip, Send, Star, X } from 'lucide-react';
import { supabaseNavegador } from '@/lib/supabase/cliente';
import { AVISO_MIGRACION } from '@/lib/bd';
import { enviarResena } from '@/app/portal/resenas/acciones';
import { negrilla } from '@/lib/contenido/texto';

const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX = 3;
const MAX_MB = 5;
const ETIQUETAS = ['', 'No me gustó', 'Regular', 'Buena', 'Muy buena', '¡Excelente!'];

/** Reduce las fotos grandes del celular antes de subirlas (máximo 2000 px, JPEG). */
async function preparar(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/') || archivo.size < 1.5 * 1024 * 1024) return archivo;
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

export type EstadoResena = 'pendiente' | 'aprobada' | 'rechazada';

/** Formulario de reseña con estrellas, comentario y hasta 3 archivos (fotos o PDF). */
export default function FormResena({ usuarioId, eventoId, tallerId, previa }: {
  usuarioId: string; eventoId?: string; tallerId?: string; previa?: { calificacion: number; texto: string; estado: EstadoResena; adjuntos: number } | null;
}) {
  const [abierto, setAbierto] = useState(!previa);
  const [estrellas, setEstrellas] = useState(previa?.calificacion ?? 0);
  const [encima, setEncima] = useState(0);
  const [texto, setTexto] = useState(previa?.texto ?? '');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  function agregar(lista: FileList | null) {
    setMensaje(null);
    const nuevos = [...(lista ?? [])].filter(f => {
      if (!TIPOS.includes(f.type) && !f.type.startsWith('image/')) { setMensaje({ ok: false, texto: `«${f.name}» no se puede adjuntar: solo fotos (JPG, PNG, WEBP) o PDF.` }); return false; }
      return true;
    });
    setArchivos(a => [...a, ...nuevos].slice(0, MAX));
  }

  function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!estrellas) { setMensaje({ ok: false, texto: 'Elige de 1 a 5 estrellas.' }); return; }
    setMensaje(null);
    iniciar(async () => {
      const sb = supabaseNavegador();
      if (!sb) { setMensaje({ ok: false, texto: 'No se pudo conectar. Inténtalo más tarde.' }); return; }
      const adjuntos = [];
      for (const [i, original] of archivos.entries()) {
        const archivo = await preparar(original);
        if (!TIPOS.includes(archivo.type)) { setMensaje({ ok: false, texto: `«${original.name}» no se puede adjuntar: usa una foto JPG o PNG.` }); return; }
        if (archivo.size > MAX_MB * 1024 * 1024) { setMensaje({ ok: false, texto: `«${original.name}» pesa más de ${MAX_MB} MB.` }); return; }
        const limpio = archivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9.]+/g, '-').toLowerCase().slice(-60);
        const ruta = `${usuarioId}/${Date.now()}-${i}-${limpio}`;
        const { error } = await sb.storage.from('resenas').upload(ruta, archivo, { contentType: archivo.type });
        if (error) { setMensaje({ ok: false, texto: /bucket/i.test(error.message) ? AVISO_MIGRACION : `No se pudo subir «${original.name}». Inténtalo de nuevo.` }); return; }
        adjuntos.push({ ruta, nombre: original.name, tipo: archivo.type, tamano: archivo.size });
      }
      try {
        const r = await enviarResena({ eventoId, tallerId, calificacion: estrellas, texto, adjuntos, conservarAdjuntos: true });
        setMensaje({ ok: r.ok, texto: r.ok ? r.aviso : r.error });
        if (r.ok) { setAbierto(false); setArchivos([]); }
      } catch {
        setMensaje({ ok: false, texto: 'Se perdió la conexión. Inténtalo de nuevo.' });
      }
    });
  }

  if (!abierto) return <div className="resena-form-estado">
    {mensaje?.ok ? <p className="auth-ok" role="status">{negrilla(mensaje.texto)}</p>
      : previa?.estado === 'aprobada' ? <p className="auth-ok">Tu reseña está publicada. ¡Gracias por compartir tu experiencia!</p>
        : previa?.estado === 'rechazada' ? <p className="evento-nota">Tu reseña anterior no se publicó. Puedes escribir una nueva.</p>
          : <p className="evento-nota">Tu reseña está en revisión. Te avisaremos en la web cuando se publique.</p>}
    <button type="button" className="btn btn-outline btn-sm" onClick={() => { setAbierto(true); setMensaje(null); }}>{previa || mensaje?.ok ? 'Editar mi reseña' : 'Escribir una reseña'}</button>
  </div>;

  const mostrar = encima || estrellas;
  return <form className="resena-form" onSubmit={enviar}>
    <fieldset className="resena-estrellas">
      <legend>¿Cómo calificas la clase?</legend>
      <div onMouseLeave={() => setEncima(0)}>
        {[1, 2, 3, 4, 5].map(i => <label key={i} onMouseEnter={() => setEncima(i)} className={i <= mostrar ? 'es-llena' : ''}>
          <input type="radio" name="estrellas" value={i} checked={estrellas === i} onChange={() => setEstrellas(i)} />
          <Star size={32} fill={i <= mostrar ? 'currentColor' : 'none'} aria-hidden="true" />
          <span className="sr-only">{i} {i === 1 ? 'estrella' : 'estrellas'}</span>
        </label>)}
        <span className="resena-etiqueta" aria-hidden="true">{ETIQUETAS[mostrar]}</span>
      </div>
    </fieldset>
    <label className="field"><span>Cuéntanos tu experiencia (opcional)</span>
      <textarea rows={4} maxLength={3000} value={texto} onChange={e => setTexto(e.target.value)} placeholder="¿Qué aprendiste? ¿Qué fue lo que más te sirvió?" /></label>
    <div className="resena-archivos">
      {archivos.map((a, i) => <span key={i} className="resena-archivo"><Paperclip size={14} aria-hidden="true" /> {a.name}
        <button type="button" aria-label={`Quitar ${a.name}`} onClick={() => setArchivos(x => x.filter((_, k) => k !== i))}><X size={14} /></button></span>)}
      {archivos.length < MAX && <label className="evento-archivo">
        <Paperclip size={18} aria-hidden="true" />
        <span>Adjuntar fotos o PDF (opcional, hasta {MAX})</span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,image/*" onChange={e => { agregar(e.target.files); e.target.value = ''; }} />
      </label>}
    </div>
    {previa && previa.adjuntos > 0 && <p className="evento-nota">Tus {previa.adjuntos === 1 ? 'archivo anterior se conserva' : `${previa.adjuntos} archivos anteriores se conservan`}; si adjuntas nuevos, los reemplazan.</p>}
    <p className="evento-nota">Tu reseña se publica con tu nombre y la inicial de tu apellido cuando la aprobemos.</p>
    <div className="evento-pago-botones">
      <button type="submit" className="btn btn-green" disabled={pendiente}>{pendiente ? 'Enviando…' : 'Enviar reseña'} <Send size={18} aria-hidden="true" /></button>
      {previa && <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbierto(false)} disabled={pendiente}>Cancelar</button>}
    </div>
    {mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{negrilla(mensaje.texto)}</p>}
  </form>;
}
