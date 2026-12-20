'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, SearchCheck } from 'lucide-react';
import { revisarPagosStripe } from '@/app/admin/eventos/acciones';
import type { FilaConciliacion } from '@/lib/pagos/conciliar';
import { negrilla } from '@/lib/contenido/texto';

const TEXTO: Record<FilaConciliacion['resultado'], string> = {
  inscrita: 'Inscrita ahora',
  ya_estaba: 'Ya estaba inscrita',
  no_pagada: 'Pago sin confirmar',
  reembolsada: 'Reembolsado',
  sin_asignar: 'Revisar a mano',
  error: 'Error',
};

/**
 * «Revisar pagos de Stripe»: compara los pagos aprobados en Stripe con las inscripciones de la web
 * y deja inscrita a quien pagó y no aparecía. Se puede revisar por días o por el correo de una persona.
 */
export default function ConciliarPagos() {
  const router = useRouter();
  const [correo, setCorreo] = useState('');
  const [dias, setDias] = useState(30);
  const [todos, setTodos] = useState(false);
  const [enCurso, iniciar] = useTransition();
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<{ revisadas: number; filas: FilaConciliacion[] } | null>(null);

  function revisar(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setResultado(null);
    iniciar(async () => {
      try {
        const r = await revisarPagosStripe(dias, correo, todos);
        if (!r.ok) { setError(r.error); return; }
        setResultado({ revisadas: r.revisadas, filas: r.filas });
        router.refresh();
      } catch {
        setError('No se pudo completar: se perdió la conexión o el servidor tardó demasiado. Recarga la página e inténtalo de nuevo.');
      }
    });
  }

  const nuevas = resultado?.filas.filter(f => f.resultado === 'inscrita').length ?? 0;
  const revisar_ = resultado?.filas.filter(f => f.resultado === 'sin_asignar' || f.resultado === 'error').length ?? 0;
  const visibles = resultado?.filas.filter(f => f.destino || f.resultado !== 'ya_estaba') ?? [];

  return <section className="admin-panel conciliar-pagos" aria-labelledby="titulo-conciliar">
    <h2 id="titulo-conciliar">Revisar pagos de Stripe</h2>
    <p className="editor-ayuda">Si alguien pagó y no aparece inscrito, este botón lo arregla: revisa los pagos aprobados en Stripe y deja inscrita a cada persona que pagó. Puedes buscar por el correo de la persona o revisar todos los pagos de los últimos días. La web también lo hace sola cada día.</p>
    <form onSubmit={revisar} className="conciliar-form">
      <label className="editor-campo"><span className="editor-etiqueta">Correo de la persona (opcional)</span>
        <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="nombre@gmail.com" autoComplete="off" /></label>
      {!correo.trim() && <label className="editor-campo"><span className="editor-etiqueta">Pagos de los últimos</span>
        <select value={dias} onChange={e => setDias(Number(e.target.value))}>
          <option value={3}>3 días</option><option value={7}>7 días</option><option value={30}>30 días</option><option value={90}>90 días</option>
        </select></label>}
      {!correo.trim() && <label className="check"><input type="checkbox" checked={todos} onChange={e => setTodos(e.target.checked)} /> <span>Mostrar también los pagos que ya estaban bien</span></label>}
      <div className="admin-botones">
        <button type="submit" className="btn btn-green btn-sm" disabled={enCurso}>
          {enCurso ? <><Loader2 size={16} className="girando" aria-hidden="true" /> Revisando pagos…</> : <><SearchCheck size={16} aria-hidden="true" /> Revisar pagos de Stripe</>}
        </button>
      </div>
    </form>
    {error && <p className="auth-error" role="alert">{negrilla(error)}</p>}
    {resultado && <div role="status">
      <p className={revisar_ ? 'correos-estado es-pendiente' : 'correos-estado es-ok'}>
        {resultado.revisadas === 0 ? (correo.trim() ? 'Stripe no tiene pagos aprobados con ese correo en el último año. Pídele a la persona el recibo de Stripe: ahí sale el correo con el que pagó.' : 'No hay pagos aprobados en esos días.')
          : <>Se revisaron <strong>{resultado.revisadas}</strong> {resultado.revisadas === 1 ? 'pago' : 'pagos'}. {nuevas ? <><strong>{nuevas}</strong> {nuevas === 1 ? 'persona quedó inscrita ahora' : 'personas quedaron inscritas ahora'} (y recibieron su correo). </> : 'Todas las personas que pagaron ya estaban inscritas. '}{revisar_ ? <><strong>{revisar_}</strong> {revisar_ === 1 ? 'pago necesita' : 'pagos necesitan'} revisión a mano: usa <strong>Inscribir alumno</strong> dentro del evento.</> : ''}</>}
      </p>
      {visibles.length > 0 && <div className="admin-tabla-contenedor"><table className="admin-tabla">
        <thead><tr><th>Fecha del pago</th><th>Correo</th><th>Compra en Stripe</th><th>Quedó inscrita en</th><th>Valor</th><th>Resultado</th></tr></thead>
        <tbody>{visibles.map(f => <tr key={f.sesion}>
          <td data-titulo="Fecha del pago">{new Date(f.fecha).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
          <td data-titulo="Correo">{f.correo || '—'}</td>
          <td data-titulo="Compra en Stripe">{f.producto || '—'}<small>{f.origen === 'enlace' ? 'Enlace de pago de Stripe' : 'Pago desde la web'}</small></td>
          <td data-titulo="Quedó inscrita en">{f.destino || '—'}</td>
          <td data-titulo="Valor">{f.monto}</td>
          <td data-titulo="Resultado"><strong>{TEXTO[f.resultado]}</strong>{f.detalle ? <small>{f.detalle}</small> : null}</td>
        </tr>)}</tbody>
      </table></div>}
    </div>}
  </section>;
}
