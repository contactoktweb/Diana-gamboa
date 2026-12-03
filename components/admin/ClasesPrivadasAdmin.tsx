'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarPlus, Save, X } from 'lucide-react';
import type { AjustesPrivadas } from '@/lib/ajustes';
import { guardarAjustesPrivadas } from '@/app/admin/membresia/acciones';
import { descartarSolicitud, programarClasePrivada } from '@/app/admin/clases-privadas/acciones';
import { ZONAS } from '@/lib/eventos/formato';
import { nombreZona } from '@/lib/clases-privadas';
import { useAccion } from './useAccion';

/** Ajustes de las clases privadas: si se reciben solicitudes, el valor de referencia y la descripción. */
export function AjustesPrivadasForm({ inicial }: { inicial: AjustesPrivadas }) {
  const [d, setD] = useState({ ...inicial, precio: inicial.precio_centavos ? (inicial.precio_centavos / 100).toFixed(2) : '' });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));
  return <form className="admin-panel form-evento" onSubmit={e => { e.preventDefault(); ejecutar('guardar', () => guardarAjustesPrivadas(d)); }}>
    <h2>Ajustes de las clases privadas</h2>
    <label className="check"><input type="checkbox" checked={d.abiertas} onChange={e => cambiar({ abiertas: e.target.checked })} /> <span><strong>Recibir solicitudes:</strong> los alumnos pueden pedir una clase desde su portal</span></label>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Valor de referencia (USD)</span>
        <input inputMode="decimal" value={d.precio} placeholder="0 = «a convenir»" onChange={e => cambiar({ precio: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Duración habitual (minutos)</span>
        <input type="number" min={15} max={600} value={d.duracion_min} onChange={e => cambiar({ duracion_min: Number(e.target.value) })} /></label>
    </div>
    <small className="editor-ayuda">Es lo que ven los alumnos antes de pedirla. Al programar cada clase eliges su valor y duración reales.</small>
    <label className="editor-campo"><span className="editor-etiqueta">Descripción (la ven los alumnos)</span>
      <textarea rows={4} value={d.descripcion} onChange={e => cambiar({ descripcion: e.target.value })} /></label>
    <div className="form-evento-botones">
      <button className="btn btn-green" disabled={ocupado}><Save size={18} aria-hidden="true" /> {enCurso('guardar') ? 'Guardando…' : 'Guardar ajustes'}</button>
    </div>
    {aviso('guardar')}
  </form>;
}

export interface SolicitudParaProgramar { id: string; nombre: string; correo: string; tema: string; zona: string }

const manana = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

/** Programar una clase (desde una solicitud, o para cualquier alumno escribiendo su correo). */
export function ProgramarClase({ solicitud, duracion, precio, zoom }: { solicitud?: SolicitudParaProgramar; duracion: number; precio: number; zoom: boolean }) {
  const router = useRouter();
  const zonas = solicitud?.zona && !ZONAS.some(z => z.zona === solicitud.zona) ? [{ zona: solicitud.zona, nombre: `La del alumno: ${nombreZona(solicitud.zona)}` }, ...ZONAS] : ZONAS;
  const [d, setD] = useState({
    correo: '', nombre: '', titulo: '', tema: solicitud?.tema ?? '', fecha: manana(), hora: '18:00',
    zona: solicitud?.zona && zonas.some(z => z.zona === solicitud.zona) ? solicitud.zona : 'America/New_York',
    duracion, precio: precio ? (precio / 100).toFixed(2) : '', crearZoom: zoom, nota: '',
  });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));

  return <form className="programar-clase" onSubmit={e => {
    e.preventDefault();
    ejecutar('programar', async () => {
      const r = await programarClasePrivada({ ...d, solicitudId: solicitud?.id });
      if (r.ok) router.push(`/admin/eventos/${r.id}`);
      return r;
    });
  }}>
    {!solicitud && <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Correo del alumno</span>
        <input type="email" required value={d.correo} onChange={e => cambiar({ correo: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Nombre</span>
        <input value={d.nombre} onChange={e => cambiar({ nombre: e.target.value })} /></label>
    </div>}
    {!solicitud && <small className="editor-ayuda">Si aún no tiene cuenta, le llega un correo para crearla con ese mismo correo y ver su clase.</small>}
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Fecha</span>
        <input type="date" required value={d.fecha} onChange={e => cambiar({ fecha: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Hora</span>
        <input type="time" required value={d.hora} onChange={e => cambiar({ hora: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Zona horaria de esa hora</span>
        <select value={d.zona} onChange={e => cambiar({ zona: e.target.value })}>{zonas.map(z => <option key={z.zona} value={z.zona}>{z.nombre}</option>)}</select></label>
    </div>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Duración (minutos)</span>
        <input type="number" min={15} max={600} value={d.duracion} onChange={e => cambiar({ duracion: Number(e.target.value) })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Valor (USD)</span>
        <input inputMode="decimal" value={d.precio} placeholder="0 = sin costo" onChange={e => cambiar({ precio: e.target.value })} /></label>
    </div>
    <small className="editor-ayuda">Los miembros pagan con su % de descuento, y si el alumno tiene saldo a favor puede usarlo al pagar. Con valor 0, la clase queda confirmada de una vez.</small>
    <label className="editor-campo"><span className="editor-etiqueta">Tema (lo ve el alumno)</span>
      <textarea rows={3} value={d.tema} onChange={e => cambiar({ tema: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Nota para antes de la clase (opcional)</span>
      <textarea rows={2} value={d.nota} placeholder="Ej.: ten a mano tu plataforma de inversión y el gráfico que quieres revisar." onChange={e => cambiar({ nota: e.target.value })} /></label>
    <details className="form-evento-avanzado">
      <summary>Título de la clase (opcional)</summary>
      <label className="editor-campo"><span className="editor-etiqueta">Título</span>
        <input value={d.titulo} maxLength={160} placeholder={`Clase privada 1 a 1 · ${solicitud?.nombre?.split(' ')[0] || 'nombre del alumno'}`} onChange={e => cambiar({ titulo: e.target.value })} /></label>
    </details>
    <label className="check"><input type="checkbox" checked={d.crearZoom} disabled={!zoom} onChange={e => cambiar({ crearZoom: e.target.checked })} />
      <span><strong>Crear la reunión de Zoom ahora</strong> (con grabación en la nube){!zoom && ' — falta conectar la app de Zoom: podrás pegar la sala después'}</span></label>
    <div className="admin-botones">
      <button className="btn btn-green btn-sm" disabled={ocupado}><CalendarPlus size={16} aria-hidden="true" /> {enCurso('programar') ? 'Programando…' : 'Programar y avisar al alumno'}</button>
    </div>
    {aviso('programar')}
  </form>;
}

export function DescartarSolicitud({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm btn-mini" disabled={ocupado}
      onClick={() => { if (confirm('¿Descartar esta solicitud? El alumno la verá como «No se programó».')) ejecutar('descartar', () => descartarSolicitud(id)); }}>
      <X size={14} aria-hidden="true" /> {enCurso('descartar') ? 'Descartando…' : 'Descartar'}</button>
    {aviso('descartar')}
  </>;
}
