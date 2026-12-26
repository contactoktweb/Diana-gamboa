'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { unirseListaEspera } from '@/app/portal/eventos/acciones';
import { negrilla } from '@/lib/contenido/texto';

/** Estado de una clase que ya se dio: sin precio, cupos ni compra. Con el resumen publicado, el botón para verlo va debajo. */
export default function ClaseTerminada({ eventoId, hayResumen, esperaResumen, enEspera, puedeEsperar }: {
  eventoId: string; hayResumen: boolean;
  /** Participó, pero el video y el material aún no están publicados. */
  esperaResumen: boolean;
  enEspera: boolean;
  /** El grupo se llenó: puede pedir aviso si se abre otro. */
  puedeEsperar: boolean;
}) {
  const [anotado, setAnotado] = useState(enEspera);
  const [error, setError] = useState('');
  const [pendiente, iniciar] = useTransition();
  const anotarme = () => iniciar(async () => {
    setError('');
    const r = await unirseListaEspera(eventoId);
    if (r.ok) setAnotado(true); else setError(r.error);
  });
  return <div className="evento-inscripcion">
    <p className="evento-estado es-cerrado"><CheckCircle2 size={20} aria-hidden="true" /> Esta clase ya terminó</p>
    {!hayResumen && (esperaResumen
      ? <p className="evento-nota">El resumen de la clase aparecerá aquí muy pronto.</p>
      : <>
        {anotado
          ? <p className="evento-nota">Te escribiremos si se abre un nuevo grupo.</p>
          : puedeEsperar && <button type="button" className="btn btn-outline" disabled={pendiente} onClick={anotarme}>{pendiente ? 'Un momento…' : 'Avisarme si se abre un nuevo grupo'}</button>}
        <Link href="/portal/eventos" className="btn btn-green">Ver otros eventos <ArrowRight aria-hidden="true" /></Link>
      </>)}
    {error && <p className="auth-error" role="alert">{negrilla(error)}</p>}
  </div>;
}
