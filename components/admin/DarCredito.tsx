'use client';

import { useState } from 'react';
import { Gift } from 'lucide-react';
import { darCredito } from '@/app/admin/creditos/acciones';
import { useAccion } from './useAccion';

/**
 * Dar saldo a favor (en lugar de una devolución). Desde una consulta de soporte se usa
 * la cuenta del alumno de esa consulta; desde «Saldo a favor», se escribe su correo.
 */
export default function DarCredito({ ticketId, abierto = false }: { ticketId?: string; abierto?: boolean }) {
  const [d, setD] = useState({ correo: '', monto: '', motivo: '' });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));

  return <details className="agregar-inscrito dar-credito" open={abierto}>
    <summary><Gift size={16} aria-hidden="true" /> Dar saldo a favor</summary>
    <p className="admin-nota">En lugar de devolver el dinero: el alumno lo puede usar al pagar clases privadas, talleres y eventos (al pagar elige si lo usa). Lo ve en <strong>Mi cuenta</strong> y le avisamos por correo.</p>
    <div className="form-evento-fila">
      {!ticketId && <label className="editor-campo"><span className="editor-etiqueta">Correo del alumno</span>
        <input type="email" value={d.correo} onChange={e => cambiar({ correo: e.target.value })} /></label>}
      <label className="editor-campo"><span className="editor-etiqueta">Valor (USD)</span>
        <input inputMode="decimal" value={d.monto} placeholder="Ej.: 25" onChange={e => cambiar({ monto: e.target.value })} /></label>
    </div>
    <label className="editor-campo"><span className="editor-etiqueta">Motivo (lo ve el alumno)</span>
      <input value={d.motivo} maxLength={300} placeholder="Ej.: clase del 12 de diciembre a la que no pudiste conectarte" onChange={e => cambiar({ motivo: e.target.value })} /></label>
    <small className="editor-ayuda">Para corregir un saldo dado por error, escribe el valor con <strong>-</strong> delante (por ejemplo -10).</small>
    <div className="admin-botones">
      <button type="button" className="btn btn-green btn-sm" disabled={ocupado || !d.monto.trim() || !d.motivo.trim() || (!ticketId && !d.correo.trim())}
        onClick={() => {
          const valor = Number(d.monto.replace(',', '.'));
          if (valor > 0 && !confirm(`¿Dar US$${valor.toFixed(2)} de saldo a favor?`)) return;
          ejecutar('credito', async () => {
            const r = await darCredito({ ticketId, correo: d.correo, monto: d.monto, motivo: d.motivo });
            if (r.ok) setD({ correo: '', monto: '', motivo: '' });
            return r;
          });
        }}>
        <Gift size={16} aria-hidden="true" /> {enCurso('credito') ? 'Guardando…' : 'Dar saldo a favor'}</button>
    </div>
    {aviso('credito')}
  </details>;
}
