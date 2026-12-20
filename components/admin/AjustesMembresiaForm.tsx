'use client';

import { useState } from 'react';
import { Save, UserCheck, UserX } from 'lucide-react';
import type { AjustesMembresia } from '@/lib/ajustes';
import { activarMembresia, guardarAjustesMembresia, quitarMembresia } from '@/app/admin/membresia/acciones';
import { useAccion } from './useAccion';

/** Ajustes de la membresía: precio, beneficios y % de descuento para miembros. */
export default function AjustesMembresiaForm({ inicial, stripe }: { inicial: AjustesMembresia; stripe: boolean }) {
  const [d, setD] = useState({ ...inicial, precio: inicial.precio_centavos ? (inicial.precio_centavos / 100).toFixed(2) : '' });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));

  return <form className="admin-panel form-evento" onSubmit={e => { e.preventDefault(); ejecutar('guardar', () => guardarAjustesMembresia(d)); }}>
    <h2>Ajustes de la membresía</h2>
    <label className="check"><input type="checkbox" checked={d.activa} onChange={e => cambiar({ activa: e.target.checked })} /> <span><strong>Membresía abierta:</strong> los alumnos la ven en su portal y la pueden pagar con tarjeta</span></label>
    {!stripe && <p className="correos-estado es-pendiente">Stripe aún no está conectado: la membresía solo se puede activar a mano.</p>}
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Nombre</span><input value={d.nombre} onChange={e => cambiar({ nombre: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Valor (USD)</span><input inputMode="decimal" value={d.precio} placeholder="Ej.: 15" onChange={e => cambiar({ precio: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Se cobra cada</span>
        <select value={d.intervalo} onChange={e => cambiar({ intervalo: e.target.value === 'year' ? 'year' : 'month' })}><option value="month">Mes</option><option value="year">Año</option></select></label>
    </div>
    <small className="editor-ayuda">Si cambias el valor, el nuevo precio aplica a quienes se suscriban desde ahora; los miembros actuales siguen con el precio con que entraron.</small>
    <label className="editor-campo"><span className="editor-etiqueta">Beneficios (uno por línea)</span>
      <textarea rows={4} value={d.beneficios} onChange={e => cambiar({ beneficios: e.target.value })} /></label>

    <h2>Descuentos para miembros</h2>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">% en clases privadas 1 a 1</span><input type="number" min={0} max={100} value={d.descuento_privadas} onChange={e => cambiar({ descuento_privadas: Number(e.target.value) })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">% en talleres grabados</span><input type="number" min={0} max={100} value={d.descuento_talleres} onChange={e => cambiar({ descuento_talleres: Number(e.target.value) })} /></label>
    </div>
    <small className="editor-ayuda">El descuento se aplica solo al pagar: el miembro ve el precio tachado y el valor con su descuento. 0 = sin descuento.</small>

    <h2>Miembros del canal de YouTube</h2>
    <label className="check"><input type="checkbox" checked={d.youtube_activo} onChange={e => cambiar({ youtube_activo: e.target.checked })} /> <span>Mostrar en el portal cómo pedir los beneficios si eres miembro del canal de YouTube</span></label>
    {d.youtube_activo && <label className="editor-campo"><span className="editor-etiqueta">Texto para los miembros de YouTube</span>
      <textarea rows={3} value={d.youtube_texto} placeholder="Ej.: ¿Eres miembro del canal de YouTube? Escríbenos desde Soporte con tu usuario de YouTube y activamos tus beneficios." onChange={e => cambiar({ youtube_texto: e.target.value })} /></label>}
    <small className="editor-ayuda">Mientras definimos la conexión con YouTube, a los miembros del canal se les activa la membresía a mano (abajo, origen <strong>Miembro de YouTube</strong>).</small>

    <div className="form-evento-botones">
      <button className="btn btn-green" disabled={ocupado}><Save size={18} aria-hidden="true" /> {enCurso('guardar') ? 'Guardando…' : 'Guardar ajustes'}</button>
    </div>
    {aviso('guardar')}
  </form>;
}

/** Activar la membresía a mano (miembros de YouTube, cortesías) y quitarla. */
export function ActivarMiembro() {
  const [d, setD] = useState({ correo: '', meses: 1, origen: 'youtube' as 'manual' | 'youtube', nota: '' });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <details className="agregar-inscrito">
    <summary><UserCheck size={16} aria-hidden="true" /> Activar la membresía a mano</summary>
    <p className="admin-nota">Para miembros del canal de YouTube o cortesías. El alumno debe tener cuenta en la web.</p>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Correo del alumno</span><input type="email" value={d.correo} onChange={e => setD(x => ({ ...x, correo: e.target.value }))} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Duración</span>
        <select value={d.meses} onChange={e => setD(x => ({ ...x, meses: Number(e.target.value) }))}>
          <option value={1}>1 mes</option><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option><option value={0}>Sin vencimiento</option>
        </select></label>
      <label className="editor-campo"><span className="editor-etiqueta">Origen</span>
        <select value={d.origen} onChange={e => setD(x => ({ ...x, origen: e.target.value === 'manual' ? 'manual' : 'youtube' }))}>
          <option value="youtube">Miembro de YouTube</option><option value="manual">Cortesía / a mano</option>
        </select></label>
    </div>
    <label className="editor-campo"><span className="editor-etiqueta">Nota interna (opcional)</span><input value={d.nota} placeholder="Ej.: usuario de YouTube @…" onChange={e => setD(x => ({ ...x, nota: e.target.value }))} /></label>
    <div className="admin-botones">
      <button type="button" className="btn btn-green btn-sm" disabled={ocupado || !d.correo.trim()}
        onClick={() => ejecutar('activar', async () => { const r = await activarMembresia(d); if (r.ok) setD(x => ({ ...x, correo: '', nota: '' })); return r; })}>
        <UserCheck size={16} aria-hidden="true" /> {enCurso('activar') ? 'Activando…' : 'Activar membresía'}</button>
    </div>
    {aviso('activar')}
  </details>;
}

export function QuitarMiembro({ usuarioId, nombre, stripe }: { usuarioId: string; nombre: string; stripe: boolean }) {
  const { ejecutar, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm btn-mini es-peligro" disabled={ocupado}
      onClick={() => { if (confirm(stripe ? `¿Cancelar la membresía de ${nombre}? No se renovará y terminará al final del periodo pagado.` : `¿Quitar la membresía de ${nombre}?`)) ejecutar('quitar', () => quitarMembresia(usuarioId)); }}>
      <UserX size={14} aria-hidden="true" /> {stripe ? 'Cancelar' : 'Quitar'}</button>
    {aviso('quitar')}
  </>;
}
