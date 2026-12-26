'use client';

import { useState } from 'react';
import { CheckCircle2, Send, Star } from 'lucide-react';
import { responderEncuesta } from '@/app/portal/soporte/acciones';
import { useAccion } from '@/components/admin/useAccion';
import { ETIQUETAS_ATENCION, MAX_MEJORAR, type EncuestaSoporte } from '@/lib/soporte';

/** Encuesta corta de una consulta cerrada: cómo estuvo la atención y qué mejorar. */
export default function EncuestaAtencion({ ticketId, previa }: { ticketId: string; previa: EncuestaSoporte | null }) {
  const [enviada, setEnviada] = useState(Boolean(previa));
  const [estrellas, setEstrellas] = useState(previa?.calificacion ?? 0);
  const [mejorar, setMejorar] = useState(previa?.mejorar ?? '');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();

  if (enviada) return <section className="soporte-encuesta" aria-label="Encuesta de atención">
    <p className="auth-ok" role="status"><CheckCircle2 size={18} aria-hidden="true" /> ¡Gracias por tu opinión! Nos ayuda a mejorar.</p>
    <button type="button" className="btn btn-outline btn-sm" onClick={() => setEnviada(false)}>Cambiar mi respuesta</button>
  </section>;

  return <form className="soporte-encuesta" onSubmit={e => {
    e.preventDefault();
    if (!estrellas) return;
    ejecutar('encuesta', async () => {
      const r = await responderEncuesta(ticketId, estrellas, mejorar);
      if (r.ok) setEnviada(true);
      return r;
    });
  }}>
    <h2>Califica la atención</h2>
    <fieldset className="resena-estrellas">
      <legend>¿Cómo estuvo la atención?</legend>
      <div>
        {[1, 2, 3, 4, 5].map(i => <label key={i} className={i <= estrellas ? 'es-llena' : ''}>
          <input type="radio" name="atencion" value={i} checked={estrellas === i} onChange={() => setEstrellas(i)} />
          <Star size={38} fill={i <= estrellas ? 'currentColor' : 'none'} aria-hidden="true" />
          <span className="sr-only">{i} {i === 1 ? 'estrella' : 'estrellas'}: {ETIQUETAS_ATENCION[i]}</span>
        </label>)}
      </div>
      <p className="soporte-encuesta-etiqueta" aria-hidden="true">{estrellas ? ETIQUETAS_ATENCION[estrellas] : 'Toca una estrella'}</p>
    </fieldset>
    <label className="field"><span>¿Qué podemos mejorar? (opcional)</span>
      <textarea rows={3} maxLength={MAX_MEJORAR} value={mejorar} onChange={e => setMejorar(e.target.value)} placeholder="Escribe aquí…" /></label>
    <button className="btn btn-green" disabled={ocupado || !estrellas}><Send size={18} aria-hidden="true" /> {enCurso('encuesta') ? 'Enviando…' : 'Enviar mi opinión'}</button>
    {aviso('encuesta')}
  </form>;
}
