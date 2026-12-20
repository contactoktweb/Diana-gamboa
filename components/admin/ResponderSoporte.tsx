'use client';

import { useState } from 'react';
import { Lock, RotateCcw, Send } from 'lucide-react';
import { cambiarEstadoTicket, prepararAdjuntosSoporte, responderSoporte } from '@/app/admin/soporte/acciones';
import ElegirAdjuntos, { subirAdjuntos } from '@/components/soporte/Adjuntos';
import { MAX_MENSAJE } from '@/lib/soporte';
import { useAccion } from './useAccion';

/** Respuesta del soporte, con la opción de cerrar la consulta al mismo tiempo. */
export default function ResponderSoporte({ ticketId, cerrado }: { ticketId: string; cerrado: boolean }) {
  const [texto, setTexto] = useState('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [progreso, setProgreso] = useState('');
  const [errorArchivo, setErrorArchivo] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const hayAlgo = !!texto.trim() || archivos.length > 0;

  const responder = (cerrar: boolean) => ejecutar(cerrar ? 'cerrar' : 'enviar', async () => {
    try {
      const s = await subirAdjuntos(prepararAdjuntosSoporte, archivos, setProgreso);
      if (!s.ok) return s;
      setProgreso('Enviando…');
      const r = await responderSoporte(ticketId, texto, cerrar, s.rutas);
      if (r.ok) { setTexto(''); setArchivos([]); }
      return r;
    } finally { setProgreso(''); }
  });

  if (cerrado) return <div className="admin-panel soporte-cerrado-admin">
    <p className="admin-nota">La consulta está cerrada: el alumno ya no puede escribir. Si hace falta seguir, reábrela.</p>
    <div className="admin-botones">
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('reabrir', () => cambiarEstadoTicket(ticketId, 'abierto'))}>
        <RotateCcw size={16} aria-hidden="true" /> {enCurso('reabrir') ? 'Reabriendo…' : 'Reabrir la consulta'}</button>
    </div>
    {aviso('reabrir')}
  </div>;

  return <form className="admin-panel soporte-responder" onSubmit={e => { e.preventDefault(); if (hayAlgo) responder(false); }}>
    <label className="editor-campo"><span className="editor-etiqueta">Tu respuesta</span>
      <textarea rows={5} maxLength={MAX_MENSAJE} value={texto} placeholder="Escribe la respuesta. El alumno la recibe por correo y la ve en su portal."
        onChange={e => setTexto(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
    <ElegirAdjuntos archivos={archivos} onChange={setArchivos} onError={setErrorArchivo} deshabilitado={ocupado} />
    {errorArchivo && <p className="auth-error" role="alert">{errorArchivo}</p>}
    <div className="admin-botones">
      <button className="btn btn-green btn-sm" disabled={ocupado || !hayAlgo}><Send size={16} aria-hidden="true" /> {enCurso('enviar') ? progreso || 'Enviando…' : 'Enviar respuesta'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado || !hayAlgo} onClick={() => responder(true)}>
        <Send size={16} aria-hidden="true" /> {enCurso('cerrar') ? progreso || 'Enviando…' : 'Responder y cerrar'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado}
        onClick={() => { if (confirm('¿Cerrar la consulta sin escribir nada más? Le avisamos al alumno por correo y el chat queda solo para leer.')) ejecutar('cerrarSolo', () => cambiarEstadoTicket(ticketId, 'cerrado')); }}>
        <Lock size={16} aria-hidden="true" /> {enCurso('cerrarSolo') ? 'Cerrando…' : 'Cerrar sin responder'}</button>
    </div>
    <small className="editor-ayuda">Atajo: Ctrl + Enter (o ⌘ + Enter) para enviar.</small>
    {aviso('enviar')}{aviso('cerrar')}{aviso('cerrarSolo')}
  </form>;
}
