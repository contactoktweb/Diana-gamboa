'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { crearTicket, prepararAdjuntos } from '@/app/portal/soporte/acciones';
import ElegirAdjuntos, { subirAdjuntos } from './Adjuntos';
import { CATEGORIAS_TICKET, MAX_MENSAJE, type CategoriaTicket } from '@/lib/soporte';
import { negrilla } from '@/lib/contenido/texto';

/** Formulario para abrir una consulta de soporte. */
export default function NuevoTicket({ categoria: inicial = 'otro', asunto: asuntoInicial = '' }: { categoria?: CategoriaTicket; asunto?: string }) {
  const router = useRouter();
  const [d, setD] = useState({ asunto: asuntoInicial, categoria: inicial as string, texto: '' });
  const [archivos, setArchivos] = useState<File[]>([]);
  const [progreso, setProgreso] = useState('');
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();
  const cambiar = (c: Partial<typeof d>) => { setD(x => ({ ...x, ...c })); setError(''); };

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      try {
        const s = await subirAdjuntos(prepararAdjuntos, archivos, setProgreso);
        if (!s.ok) { setError(s.error); return; }
        setProgreso('Enviando…');
        const r = await crearTicket({ ...d, adjuntos: s.rutas });
        if (!r.ok) { setError(r.error); return; }
        router.push(`/portal/soporte/${r.id}?nueva=1`);
      } catch {
        setError('No se pudo enviar: revisa tu conexión e inténtalo de nuevo.');
      } finally { setProgreso(''); }
    });
  }

  return <form className="soporte-nueva" onSubmit={enviar}>
    <label className="field"><span>¿Sobre qué es tu consulta?</span>
      <select value={d.categoria} onChange={e => cambiar({ categoria: e.target.value })}>
        {Object.entries(CATEGORIAS_TICKET).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select></label>
    <label className="field"><span>Asunto</span>
      <input required maxLength={160} value={d.asunto} placeholder="Ej.: No me llegó el enlace de la clase del martes" onChange={e => cambiar({ asunto: e.target.value })} /></label>
    <label className="field"><span>Cuéntanos qué pasó</span>
      <textarea required rows={6} maxLength={MAX_MENSAJE} value={d.texto}
        placeholder="Con el mayor detalle posible: qué intentabas hacer, qué viste en la pantalla y desde qué dispositivo."
        onChange={e => cambiar({ texto: e.target.value })} /></label>
    <ElegirAdjuntos archivos={archivos} onChange={setArchivos} onError={setError} deshabilitado={pendiente} />
    {error && <p className="auth-error" role="alert">{negrilla(error)}</p>}
    <button className="btn btn-green" disabled={pendiente}><Send size={18} aria-hidden="true" /> {pendiente ? progreso || 'Enviando…' : 'Enviar consulta'}</button>
    <p className="evento-nota"><strong>La respuesta puede tardar desde unos minutos hasta 2 días.</strong> Te respondemos aquí mismo y te avisamos por correo cada vez que haya una respuesta.</p>
  </form>;
}
