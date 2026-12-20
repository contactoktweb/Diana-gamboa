'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { ExternalLink, Film, Loader2, Save, Trash2, Upload, X } from 'lucide-react';
import { eliminarTaller, guardarTaller, quitarVideoTaller, registrarVideoTaller, type DatosTaller } from '@/app/admin/talleres/acciones';
import EditorTexto from '@/components/admin/EditorTexto';
import SubirArchivo from '@/components/admin/SubirArchivo';
import { supabaseNavegador } from '@/lib/supabase/cliente';
import { AVISO_MIGRACION } from '@/lib/bd';
import { useAccion } from './useAccion';
import { negrilla } from '@/lib/contenido/texto';

const slugDe = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
/** Límite por archivo del plan gratuito de Supabase. */
const MAX_MB_VIDEO = 50;

/** Formulario de un taller grabado (video corto + PDF). */
export default function FormTaller({ inicial }: { inicial: DatosTaller }) {
  const router = useRouter();
  const [d, setD] = useState<DatosTaller>(inicial);
  const [slugTocado, setSlugTocado] = useState(Boolean(inicial.id));
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();
  const nuevo = !inicial.id;
  const cambiar = (c: Partial<DatosTaller>) => { setD(x => ({ ...x, ...c })); setMensaje(null); };

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const r = await guardarTaller(d);
      if (!r.ok) { setMensaje({ ok: false, texto: r.error }); return; }
      setMensaje({ ok: true, texto: nuevo ? 'Taller creado. Ahora sube el video y el PDF.' : 'Guardado. Los alumnos ya ven los cambios.' });
      if (nuevo) router.push(`/admin/talleres/${r.id}`); else router.refresh();
    });
  }

  function eliminar() {
    if (!inicial.id || !confirm(`¿Eliminar «${inicial.titulo}»? No se puede deshacer.`)) return;
    iniciar(async () => {
      const r = await eliminarTaller(inicial.id!);
      if (!r.ok) { setMensaje({ ok: false, texto: r.error }); return; }
      router.push('/admin/talleres');
    });
  }

  return <form className="admin-panel form-evento" onSubmit={guardar}>
    <h2>Datos del taller</h2>
    <label className="editor-campo"><span className="editor-etiqueta">Nombre del taller</span>
      <input required value={d.titulo} placeholder="Ej.: Cómo leer una vela japonesa en 15 minutos" onChange={e => cambiar({ titulo: e.target.value, ...(slugTocado ? {} : { slug: slugDe(e.target.value) }) })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Descripción corta</span>
      <textarea rows={2} value={d.resumen} placeholder="Dos o tres líneas: es lo que se lee en la tarjeta del taller." onChange={e => cambiar({ resumen: e.target.value })} /></label>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Duración del video</span><input value={d.duracion} placeholder="Ej.: 18 min" onChange={e => cambiar({ duracion: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Orden en la lista</span><input type="number" value={d.orden} onChange={e => cambiar({ orden: Number(e.target.value) })} /></label>
    </div>
    <details className="form-evento-avanzado">
      <summary>Dirección del taller (opcional)</summary>
      <label className="editor-campo"><span className="editor-etiqueta">Dirección</span>
        <span className="form-evento-slug"><span>/portal/talleres/</span><input required value={d.slug} onChange={e => { setSlugTocado(true); cambiar({ slug: e.target.value.toLowerCase() }); }} /></span>
        <small className="editor-ayuda">Se crea sola a partir del nombre. No la cambies después de compartir el enlace.</small></label>
    </details>

    <div className="editor-campo"><span className="editor-etiqueta">Portada (imagen horizontal)</span>
      <SubirArchivo tipo="imagen" valor={d.portada} onChange={url => cambiar({ portada: url })} />
      <small className="editor-ayuda">Ideal 1280 × 720 px. Si no subes una, se usa un fondo con los colores de la marca.</small></div>

    <h2>¿Quién lo puede ver?</h2>
    <fieldset className="form-evento-publicacion">
      <legend className="editor-etiqueta">Acceso</legend>
      <label className="check"><input type="radio" name="acceso" checked={d.acceso === 'venta'} onChange={() => cambiar({ acceso: 'venta' })} /> <span><strong>Pago único:</strong> el alumno lo compra una vez y lo ve siempre (los miembros tienen su % de descuento)</span></label>
      <label className="check"><input type="radio" name="acceso" checked={d.acceso === 'miembros'} onChange={() => cambiar({ acceso: 'miembros' })} /> <span><strong>Solo para miembros:</strong> material exclusivo de la membresía</span></label>
      <label className="check"><input type="radio" name="acceso" checked={d.acceso === 'gratis'} onChange={() => cambiar({ acceso: 'gratis' })} /> <span><strong>Gratis:</strong> para todos los alumnos con cuenta</span></label>
    </fieldset>
    {d.acceso === 'venta' && <label className="editor-campo"><span className="editor-etiqueta">Valor (USD)</span>
      <input inputMode="decimal" value={d.precio} onChange={e => cambiar({ precio: e.target.value })} placeholder="Ej.: 19" />
      <small className="editor-ayuda">Se paga con tarjeta en Stripe. Si el alumno tiene saldo a favor, puede usarlo al pagar.</small></label>}
    <label className="check"><input type="checkbox" checked={d.visible} onChange={e => cambiar({ visible: e.target.checked })} /> <span><strong>Publicado:</strong> aparece en <strong>Talleres</strong> del portal (desmarcado, solo tú lo ves)</span></label>

    <h2>Página del taller</h2>
    <div className="editor-campo"><span className="editor-etiqueta">Qué aprenderán</span>
      <EditorTexto valor={d.contenido} onChange={t => cambiar({ contenido: t })} alto={260}
        placeholder="Cuenta de qué trata el taller, para quién es y qué se llevan. Usa «Título» y «Lista» para ordenarlo." /></div>
    <label className="editor-campo"><span className="editor-etiqueta">Enlace del video (si no lo subes aquí)</span>
      <input value={d.video_url} placeholder="https://youtu.be/… (oculto) o https://vimeo.com/…" onChange={e => cambiar({ video_url: e.target.value })} />
      <small className="editor-ayuda">Para videos de más de {MAX_MB_VIDEO} MB: súbelo a YouTube como <strong>oculto</strong> o a Vimeo y pega aquí el enlace. Se ve dentro de la web solo para quienes tienen acceso. Si subes el video aquí abajo, se usa ese.</small></label>

    {mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{negrilla(mensaje.texto)}</p>}
    <div className="form-evento-botones">
      <button className="btn btn-green" disabled={pendiente}><Save size={18} aria-hidden="true" /> {pendiente ? 'Guardando…' : nuevo ? 'Crear taller' : 'Guardar cambios'}</button>
      {!nuevo && <a className="btn btn-outline btn-sm" href={`/portal/talleres/${inicial.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Ver como alumno</a>}
      {!nuevo && <button type="button" className="btn btn-outline btn-sm es-peligro" onClick={eliminar} disabled={pendiente}><Trash2 size={16} aria-hidden="true" /> Eliminar</button>}
    </div>
  </form>;
}

/** Video del taller subido al espacio privado (solo lo ven quienes tienen acceso, con enlaces que vencen). */
export function VideoTaller({ tallerId, ruta }: { tallerId: string; ruta: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState('');
  const [error, setError] = useState('');
  const { ejecutar, aviso, ocupado } = useAccion();

  async function subir(archivo: File) {
    setError('');
    if (!archivo.type.startsWith('video/')) { setError('Elige un archivo de video (MP4).'); return; }
    if (archivo.size > MAX_MB_VIDEO * 1024 * 1024) { setError(`El video pesa ${(archivo.size / 1048576).toFixed(0)} MB y el límite es ${MAX_MB_VIDEO} MB. Súbelo a YouTube como «oculto» o a Vimeo y pega el enlace en «Enlace del video».`); return; }
    const sb = supabaseNavegador();
    if (!sb) { setError('Supabase no está conectado.'); return; }
    setSubiendo(true);
    setProgreso(`Subiendo ${(archivo.size / 1048576).toFixed(1)} MB… no cierres esta página.`);
    const limpio = archivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9.]+/g, '-').toLowerCase().slice(-60);
    const destino = `talleres/${tallerId}/video-${Date.now()}-${limpio}`;
    const { error: e } = await sb.storage.from('materiales').upload(destino, archivo, { contentType: archivo.type });
    setSubiendo(false);
    setProgreso('');
    if (e) { setError(/bucket/i.test(e.message) ? AVISO_MIGRACION : /size|large|exceed/i.test(e.message) ? `Supabase no aceptó un archivo tan grande (límite ${MAX_MB_VIDEO} MB). Usa un enlace de YouTube o Vimeo.` : `No se pudo subir: ${e.message}`); return; }
    ejecutar('video', () => registrarVideoTaller(tallerId, destino));
  }

  return <div className="material-admin">
    {ruta
      ? <ul className="material-lista"><li>
        <Film size={20} aria-hidden="true" />
        <span className="video-taller-nombre">{decodeURIComponent(ruta.split('/').pop() ?? '').replace(/^video-\d+-/, '')}</span>
        <div className="admin-botones">
          <a className="btn btn-outline btn-sm btn-mini" href={`/api/taller/${tallerId}/video`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Ver</a>
          <button type="button" className="btn btn-outline btn-sm btn-mini es-peligro" disabled={ocupado} onClick={() => { if (confirm('¿Quitar el video subido?')) ejecutar('quitar', () => quitarVideoTaller(tallerId)); }}><X size={14} aria-hidden="true" /> Quitar</button>
        </div>
      </li></ul>
      : <p className="admin-nota">Sube el video editado en MP4 (hasta {MAX_MB_VIDEO} MB). Si pesa más, usa el <strong>Enlace del video</strong> del formulario.</p>}
    <div className="admin-botones">
      <button type="button" className="btn btn-green btn-sm" disabled={subiendo || ocupado} onClick={() => input.current?.click()}>
        {subiendo ? <><Loader2 size={16} className="girando" aria-hidden="true" /> Subiendo…</> : <><Upload size={16} aria-hidden="true" /> {ruta ? 'Reemplazar video' : 'Subir video'}</>}</button>
    </div>
    <input ref={input} type="file" hidden accept="video/mp4,video/quicktime,video/webm,video/*" onChange={e => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ''; }} />
    {progreso && <p className="admin-nota" role="status">{progreso}</p>}
    {error && <p className="auth-error" role="alert">{negrilla(error)}</p>}
    {aviso('video')}{aviso('quitar')}
  </div>;
}
