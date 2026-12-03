'use client';

import { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { cerrarTicket, responderTicket } from '@/app/portal/soporte/acciones';
import { useAccion } from '@/components/admin/useAccion';
import { MAX_MENSAJE } from '@/lib/soporte';

/** Caja para escribir en la consulta y botón para darla por resuelta. */
export default function ResponderTicket({ ticketId }: { ticketId: string }) {
  const [texto, setTexto] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    ejecutar('enviar', async () => {
      const r = await responderTicket(ticketId, texto);
      if (r.ok) setTexto('');
      return r;
    });
  }

  return <form className="soporte-responder" onSubmit={enviar}>
    <label className="field"><span>Escribe tu mensaje</span>
      <textarea rows={4} maxLength={MAX_MENSAJE} value={texto} placeholder="Escribe aquí…" onChange={e => setTexto(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
    <div className="soporte-botones">
      <button className="btn btn-green" disabled={ocupado || !texto.trim()}><Send size={18} aria-hidden="true" /> {enCurso('enviar') ? 'Enviando…' : 'Enviar'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado}
        onClick={() => { if (confirm('¿Ya se resolvió? Al cerrar la consulta ya no se podrá escribir en ella (podrás abrir otra cuando quieras).')) ejecutar('cerrar', () => cerrarTicket(ticketId)); }}>
        <CheckCircle2 size={16} aria-hidden="true" /> {enCurso('cerrar') ? 'Cerrando…' : 'Ya se resolvió: cerrar'}</button>
    </div>
    {aviso('enviar')}{aviso('cerrar')}
  </form>;
}
