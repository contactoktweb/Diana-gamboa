'use client';

import { Check, RotateCcw, Trash2, X } from 'lucide-react';
import { eliminarResena, moderarResena } from '@/app/admin/resenas/acciones';
import { useAccion } from './useAccion';

/** Botones para aprobar, rechazar o eliminar una reseña. */
export default function ModerarResena({ id, estado }: { id: string; estado: 'pendiente' | 'aprobada' | 'rechazada' }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <div className="moderar-resena">
    <div className="admin-botones">
      {estado !== 'aprobada' && <button type="button" className="btn btn-green btn-sm" disabled={ocupado} onClick={() => ejecutar('aprobar', () => moderarResena(id, 'aprobada'))}>
        <Check size={16} aria-hidden="true" /> {enCurso('aprobar') ? 'Aprobando…' : 'Aprobar y publicar'}</button>}
      {estado !== 'rechazada' && <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('rechazar', () => moderarResena(id, 'rechazada'))}>
        <X size={16} aria-hidden="true" /> {estado === 'aprobada' ? 'Quitar de la web' : 'Rechazar'}</button>}
      {estado !== 'pendiente' && <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('pendiente', () => moderarResena(id, 'pendiente'))}>
        <RotateCcw size={16} aria-hidden="true" /> Volver a <strong>por revisar</strong></button>}
      <button type="button" className="btn btn-outline btn-sm es-peligro" disabled={ocupado}
        onClick={() => { if (confirm('¿Eliminar esta reseña y sus archivos? No se puede deshacer.')) ejecutar('eliminar', () => eliminarResena(id)); }}>
        <Trash2 size={16} aria-hidden="true" /> Eliminar</button>
    </div>
    {aviso('aprobar')}{aviso('rechazar')}{aviso('pendiente')}{aviso('eliminar')}
  </div>;
}
