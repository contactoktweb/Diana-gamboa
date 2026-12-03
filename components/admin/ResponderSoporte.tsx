'use client';

import { useState } from 'react';
import { Lock, RotateCcw, Send } from 'lucide-react';
import { cambiarEstadoTicket, responderSoporte } from '@/app/admin/soporte/acciones';
import { MAX_MENSAJE } from '@/lib/soporte';
import { useAccion } from './useAccion';

/** Respuesta del soporte, con la opción de cerrar la consulta al mismo tiempo. */
export default function ResponderSoporte({ ticketId, cerrado }: { ticketId: string; cerrado: boolean }) {
  const [texto, setTexto] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();

  const responder = (cerrar: boolean) => ejecutar(cerrar ? 'cerrar' : 'enviar', async () => {
    const r = await responderSoporte(ticketId, texto, cerrar);
    if (r.ok) setTexto('');
    return r;
  });

  if (cerrado) return <div className="admin-panel soporte-cerrado-admin">
    <p className="admin-nota">La consulta está cerrada: el alumno ya no puede escribir. Si hace falta seguir, reábrela.</p>
    <div className="admin-botones">
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('reabrir', () => cambiarEstadoTicket(ticketId, 'abierto'))}>
        <RotateCcw size={16} aria-hidden="true" /> {enCurso('reabrir') ? 'Reabriendo…' : 'Reabrir la consulta'}</button>
    </div>
    {aviso('reabrir')}
  </div>;

  return <form className="admin-panel soporte-responder" onSubmit={e => { e.preventDefault(); if (texto.trim()) responder(false); }}>
    <label className="editor-campo"><span className="editor-etiqueta">Tu respuesta</span>
      <textarea rows={5} maxLength={MAX_MENSAJE} value={texto} placeholder="Escribe la respuesta. El alumno la recibe por correo y la ve en su portal."
        onChange={e => setTexto(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
    <div className="admin-botones">
      <button className="btn btn-green btn-sm" disabled={ocupado || !texto.trim()}><Send size={16} aria-hidden="true" /> {enCurso('enviar') ? 'Enviando…' : 'Enviar respuesta'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado || !texto.trim()} onClick={() => responder(true)}>
        <Send size={16} aria-hidden="true" /> {enCurso('cerrar') ? 'Enviando…' : 'Responder y cerrar'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado}
        onClick={() => { if (confirm('¿Cerrar la consulta sin escribir nada más? Le avisamos al alumno por correo y el chat queda solo para leer.')) ejecutar('cerrarSolo', () => cambiarEstadoTicket(ticketId, 'cerrado')); }}>
        <Lock size={16} aria-hidden="true" /> {enCurso('cerrarSolo') ? 'Cerrando…' : 'Cerrar sin responder'}</button>
    </div>
    <small className="editor-ayuda">Atajo: Ctrl + Enter (o ⌘ + Enter) para enviar.</small>
    {aviso('enviar')}{aviso('cerrar')}{aviso('cerrarSolo')}
  </form>;
}
