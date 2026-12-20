'use client';

import { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { cerrarTicket, prepararAdjuntos, responderTicket } from '@/app/portal/soporte/acciones';
import ElegirAdjuntos, { subirAdjuntos } from './Adjuntos';
import { useAccion } from '@/components/admin/useAccion';
import { MAX_MENSAJE } from '@/lib/soporte';

/** Caja para escribir en la consulta y botón para darla por resuelta. */
export default function ResponderTicket({ ticketId }: { ticketId: string }) {
  const [texto, setTexto] = useState('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [progreso, setProgreso] = useState('');
  const [errorArchivo, setErrorArchivo] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const hayAlgo = !!texto.trim() || archivos.length > 0;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!hayAlgo) return;
    ejecutar('enviar', async () => {
      try {
        const s = await subirAdjuntos(prepararAdjuntos, archivos, setProgreso);
        if (!s.ok) return s;
        setProgreso('Enviando…');
        const r = await responderTicket(ticketId, texto, s.rutas);
        if (r.ok) { setTexto(''); setArchivos([]); }
        return r;
      } finally { setProgreso(''); }
    });
  }

  return <form className="soporte-responder" onSubmit={enviar}>
    <label className="field"><span>Escribe tu mensaje</span>
      <textarea rows={4} maxLength={MAX_MENSAJE} value={texto} placeholder="Escribe aquí…" onChange={e => setTexto(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /></label>
    <ElegirAdjuntos archivos={archivos} onChange={setArchivos} onError={setErrorArchivo} deshabilitado={ocupado} />
    {errorArchivo && <p className="auth-error" role="alert">{errorArchivo}</p>}
    <div className="soporte-botones">
      <button className="btn btn-green" disabled={ocupado || !hayAlgo}><Send size={18} aria-hidden="true" /> {enCurso('enviar') ? progreso || 'Enviando…' : 'Enviar'}</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={ocupado}
        onClick={() => { if (confirm('¿Ya se resolvió? Al cerrar la consulta ya no se podrá escribir en ella (podrás abrir otra cuando quieras).')) ejecutar('cerrar', () => cerrarTicket(ticketId)); }}>
        <CheckCircle2 size={16} aria-hidden="true" /> {enCurso('cerrar') ? 'Cerrando…' : 'Ya se resolvió: cerrar'}</button>
    </div>
    {aviso('enviar')}{aviso('cerrar')}
  </form>;
}
