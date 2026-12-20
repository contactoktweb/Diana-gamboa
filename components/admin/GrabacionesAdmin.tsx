'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, Eye, EyeOff, Link2, Loader2, MailCheck, Play, Plus, Save, Search, Send, Trash2 } from 'lucide-react';
import type { ReunionGrabada } from '@/lib/zoom';
import { agregarGrabacionEnlace, avisarContenidoClase, buscarGrabacionesZoom, cambiarGrabacion, eliminarGrabacion, publicarGrabacionZoom } from '@/app/admin/eventos/contenido-acciones';
import { useAccion } from './useAccion';
import { tamanoTexto } from './MaterialAdmin';

export interface GrabacionFila { id: string; titulo: string; origen: 'zoom' | 'enlace'; enlace: string; inicio: string | null; duracion_min: number | null; visible: boolean }

const fecha = (iso: string) => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/New_York' }).format(new Date(iso));
const hora = (iso: string) => new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(iso));
const minutos = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 60000));

/**
 * Grabaciones de la clase: se buscan en la nube de Zoom y se publican con un botón
 * (los inscritos las ven dentro de la web, sin el enlace de Zoom), o se agregan con un enlace.
 */
export default function GrabacionesAdmin({ eventoId, grabaciones, zoomApi, conSala, inscritos, hayMaterial }: {
  eventoId: string; grabaciones: GrabacionFila[]; zoomApi: boolean; conSala: boolean; inscritos: number; hayMaterial: boolean;
}) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const [buscando, iniciarBusqueda] = useTransition();
  const [resultado, setResultado] = useState<{ reuniones: ReunionGrabada[]; publicadas: string[] } | null>(null);
  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [titulos, setTitulos] = useState<Record<string, string>>({});
  const [nuevo, setNuevo] = useState({ titulo: '', enlace: '', clave: '' });

  function buscar() {
    setErrorBusqueda('');
    iniciarBusqueda(async () => {
      try {
        const r = await buscarGrabacionesZoom(eventoId);
        if (r.ok) setResultado({ reuniones: r.reuniones, publicadas: r.publicadas });
        else { setResultado(null); setErrorBusqueda(r.error); }
      } catch {
        setErrorBusqueda('No se pudo consultar Zoom (se perdió la conexión). Inténtalo de nuevo.');
      }
    });
  }

  const publicadas = new Set([...(resultado?.publicadas ?? [])]);

  return <div className="grabaciones-admin">
    <p className="admin-nota">Las clases creadas desde la web se graban solas en la nube de Zoom. Cuando Zoom termine de procesarlas (suele tardar entre unos minutos y un par de horas después de la clase), búscalas aquí y publícalas: los inscritos las ven dentro de su portal, sin el enlace de Zoom.</p>

    {grabaciones.length > 0 && <ul className="grabaciones-lista">{grabaciones.map(g => <li key={g.id} className={g.visible ? '' : 'es-oculta'}>
      <span className="grabacion-icono" aria-hidden="true"><Play size={18} /></span>
      <div className="grabacion-datos">
        <input aria-label="Título que ven los alumnos" value={titulos[g.id] ?? g.titulo} onChange={e => setTitulos(t => ({ ...t, [g.id]: e.target.value }))} />
        <small>{g.origen === 'zoom' ? 'Nube de Zoom (se ve dentro de la web)' : 'Enlace'}{g.inicio ? ` · ${fecha(g.inicio)}, ${hora(g.inicio)}` : ''}{g.duracion_min ? ` · ${g.duracion_min} min` : ''}{g.visible ? '' : ' · Oculta'}</small>
      </div>
      <div className="admin-botones">
        {titulos[g.id] !== undefined && titulos[g.id] !== g.titulo && <button type="button" className="btn btn-green btn-sm btn-mini" disabled={ocupado}
          onClick={() => ejecutar(`t-${g.id}`, () => cambiarGrabacion(g.id, { titulo: titulos[g.id] }))}><Save size={14} aria-hidden="true" /> Guardar</button>}
        <a className="btn btn-outline btn-sm btn-mini" href={g.origen === 'zoom' ? `/api/grabacion/${g.id}` : g.enlace} target="_blank" rel="noopener noreferrer"><Play size={14} aria-hidden="true" /> Ver</a>
        <button type="button" className="btn btn-outline btn-sm btn-mini" disabled={ocupado} onClick={() => ejecutar(`v-${g.id}`, () => cambiarGrabacion(g.id, { visible: !g.visible }))}>
          {g.visible ? <><EyeOff size={14} aria-hidden="true" /> Ocultar</> : <><Eye size={14} aria-hidden="true" /> Mostrar</>}</button>
        <button type="button" className="btn btn-outline btn-sm btn-mini es-peligro" disabled={ocupado}
          onClick={() => { if (confirm('¿Quitar esta grabación de la web? (En Zoom sigue guardada.)')) ejecutar(`b-${g.id}`, () => eliminarGrabacion(g.id)); }}><Trash2 size={14} aria-hidden="true" /> Quitar</button>
      </div>
      {aviso(`t-${g.id}`)}{aviso(`v-${g.id}`)}{aviso(`b-${g.id}`)}
    </li>)}</ul>}

    <div className="admin-botones">
      {zoomApi && conSala && <button type="button" className="btn btn-green btn-sm" disabled={buscando} onClick={buscar}>
        {buscando ? <><Loader2 size={16} className="girando" aria-hidden="true" /> Buscando en Zoom…</> : <><Search size={16} aria-hidden="true" /> Buscar grabaciones en Zoom</>}</button>}
    </div>
    {!zoomApi && <p className="admin-nota">Para buscar las grabaciones automáticamente hace falta la app Server-to-Server de Zoom en Vercel. Mientras tanto, agrégalas con su enlace para compartir (abajo).</p>}
    {zoomApi && !conSala && <p className="admin-nota">Este evento no tiene sala de Zoom guardada: agrega la grabación con su enlace (abajo).</p>}
    {errorBusqueda && <p className="auth-error" role="alert">{errorBusqueda}</p>}

    {resultado && (resultado.reuniones.length === 0
      ? <p className="admin-vacio">Zoom todavía no tiene grabaciones de esta reunión. Si la clase terminó hace poco, espera un rato a que Zoom las procese y vuelve a buscar.</p>
      : <div className="grabaciones-zoom">{resultado.reuniones.map(r => <section key={r.uuid}>
        <h3>{r.inicio ? `${fecha(r.inicio)}, ${hora(r.inicio)}` : 'Sesión grabada'}{r.duracion ? ` · ${r.duracion} min` : ''}</h3>
        <ul>{r.archivos.map((a, i) => {
          const clave = `p-${a.id}`;
          const titulo = `Grabación · ${r.inicio ? fecha(r.inicio) : 'clase'}${r.archivos.length > 1 ? ` (parte ${i + 1})` : ''}`;
          const lista = publicadas.has(a.id);
          return <li key={a.id}>
            <div><strong>{r.archivos.length > 1 ? `Parte ${i + 1}` : 'Video'}</strong> · {a.inicio ? `${hora(a.inicio)} – ${a.fin ? hora(a.fin) : ''}` : ''}{a.inicio && a.fin ? ` (${minutos(a.inicio, a.fin)} min)` : ''}<small>{a.vista}{a.tamano ? ` · ${tamanoTexto(a.tamano)}` : ''}{a.listo ? '' : ' · Zoom aún lo está procesando'}</small></div>
            {lista
              ? <span className="auth-ok"><CheckCircle2 size={16} aria-hidden="true" /> Publicada</span>
              : <button type="button" className="btn btn-green btn-sm btn-mini" disabled={ocupado || !a.listo}
                onClick={() => ejecutar(clave, async () => {
                  const res = await publicarGrabacionZoom(eventoId, { uuid: r.uuid, archivoId: a.id, inicio: a.inicio, fin: a.fin, titulo });
                  if (res.ok) setResultado(x => x && { ...x, publicadas: [...x.publicadas, a.id] });
                  return res;
                })}>{enCurso(clave) ? 'Publicando…' : 'Publicar para los inscritos'}</button>}
            {aviso(clave)}
          </li>;
        })}</ul>
        {r.enlace && <small className="editor-ayuda">También puedes abrirla en Zoom: <a href={r.enlace} target="_blank" rel="noopener noreferrer">ver en zoom.us</a> (ese enlace no se muestra a los alumnos).</small>}
      </section>)}</div>)}

    <details className="agregar-inscrito">
      <summary><Link2 size={16} aria-hidden="true" /> Agregar una grabación con un enlace</summary>
      <p className="admin-nota">Por ejemplo, un video de YouTube <strong>oculto</strong>, un video de Vimeo o el enlace para compartir de Zoom. Los inscritos verán el video aquí mismo (YouTube y Vimeo) o un botón para abrirlo.</p>
      <div className="form-evento-fila">
        <label className="editor-campo"><span className="editor-etiqueta">Título</span><input value={nuevo.titulo} onChange={e => setNuevo(n => ({ ...n, titulo: e.target.value }))} placeholder="Grabación de la clase" /></label>
        <label className="editor-campo"><span className="editor-etiqueta">Enlace</span><input value={nuevo.enlace} onChange={e => setNuevo(n => ({ ...n, enlace: e.target.value }))} placeholder="https://…" /></label>
        <label className="editor-campo"><span className="editor-etiqueta">Código de acceso (si tiene)</span><input value={nuevo.clave} onChange={e => setNuevo(n => ({ ...n, clave: e.target.value }))} /></label>
      </div>
      <div className="admin-botones">
        <button type="button" className="btn btn-green btn-sm" disabled={ocupado || !nuevo.enlace.trim()}
          onClick={() => ejecutar('enlace', async () => { const r = await agregarGrabacionEnlace(eventoId, nuevo.titulo, nuevo.enlace, nuevo.clave); if (r.ok) setNuevo({ titulo: '', enlace: '', clave: '' }); return r; })}>
          <Plus size={16} aria-hidden="true" /> Agregar grabación</button>
      </div>
      {aviso('enlace')}
    </details>

    {(grabaciones.some(g => g.visible) || hayMaterial) && <div className="grabaciones-aviso">
      <h3><MailCheck size={18} aria-hidden="true" /> Avisar a los inscritos</h3>
      <p className="admin-nota">Les llega un correo con el botón para ver la grabación y el material en su portal.</p>
      <div className="admin-botones">
        <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('aviso-prueba', () => avisarContenidoClase(eventoId, true))}><Send size={16} aria-hidden="true" /> Enviarme una prueba</button>
        <button type="button" className="btn btn-green btn-sm" disabled={ocupado || !inscritos}
          onClick={() => { if (confirm(`¿Enviar el aviso a ${inscritos} ${inscritos === 1 ? 'inscrito' : 'inscritos'}?`)) ejecutar('aviso', () => avisarContenidoClase(eventoId, false)); }}>
          <MailCheck size={16} aria-hidden="true" /> {enCurso('aviso') ? 'Enviando…' : `Avisar a ${inscritos} ${inscritos === 1 ? 'inscrito' : 'inscritos'}`}</button>
      </div>
      {aviso('aviso-prueba')}{aviso('aviso')}
    </div>}
  </div>;
}
