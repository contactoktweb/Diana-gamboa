'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarPlus, Save, X } from 'lucide-react';
import type { AjustesPrivadas } from '@/lib/ajustes';
import { encenderMentorias, guardarAjustesPrivadas } from '@/app/admin/membresia/acciones';
import { descartarSolicitud, programarClasePrivada } from '@/app/admin/clases-privadas/acciones';
import { ZONAS } from '@/lib/eventos/formato';
import { nombreZona } from '@/lib/clases-privadas';
import { useAccion } from './useAccion';

/** Interruptor general de las mentorías: se guarda al pulsarlo. */
export function InterruptorMentorias({ activas, abiertas }: { activas: boolean; abiertas: boolean }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <section className={`admin-panel interruptor-panel ${activas ? 'es-encendido' : ''}`} aria-label="Encender o apagar las mentorías">
    <div className="interruptor-fila">
      <div>
        <h2>Mentorías {activas ? 'encendidas' : 'apagadas'}</h2>
        <p id="interruptor-texto">{activas
          ? <>Los alumnos ven las mentorías en su portal.{!abiertas && <> Las solicitudes nuevas están pausadas en <strong>Ajustes de las mentorías</strong>.</>}</>
          : 'Los alumnos no ven las mentorías ni pueden solicitarlas. Quien ya tiene una mentoría o una clase conserva su acceso.'}</p>
      </div>
      <button type="button" role="switch" aria-checked={activas} aria-label="Mentorías visibles para los alumnos" aria-describedby="interruptor-texto" className="interruptor"
        disabled={ocupado} onClick={() => ejecutar('interruptor', () => encenderMentorias(!activas))}>
        <span className="interruptor-riel" aria-hidden="true"><span /></span>
        <span>{enCurso('interruptor') ? 'Guardando…' : activas ? 'Apagar' : 'Encender'}</span>
      </button>
    </div>
    {aviso('interruptor')}
  </section>;
}

/** Ajustes de las mentorías: bienvenida, sesión inicial y valores de las clases sueltas. */
export function AjustesPrivadasForm({ inicial }: { inicial: AjustesPrivadas }) {
  const [d, setD] = useState({
    ...inicial, precio: inicial.precio_centavos ? (inicial.precio_centavos / 100).toFixed(2) : '',
    sesion_precio: inicial.sesion_precio_centavos ? (inicial.sesion_precio_centavos / 100).toFixed(2) : '',
  });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));
  return <form className="admin-panel form-evento" onSubmit={e => { e.preventDefault(); ejecutar('guardar', () => guardarAjustesPrivadas(d)); }}>
    <h2>Ajustes de las mentorías</h2>
    <label className="check"><input type="checkbox" checked={d.abiertas} onChange={e => cambiar({ abiertas: e.target.checked })} /> <span><strong>Recibir solicitudes:</strong> los alumnos pueden enviar el cuestionario desde su portal</span></label>

    <h3>Pantalla de bienvenida (la ven los alumnos)</h3>
    <label className="editor-campo"><span className="editor-etiqueta">Título</span>
      <input maxLength={160} value={d.bienvenida_titulo} onChange={e => cambiar({ bienvenida_titulo: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Texto de bienvenida</span>
      <textarea rows={2} value={d.bienvenida_texto} onChange={e => cambiar({ bienvenida_texto: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">¿Cómo funciona? (un paso por línea)</span>
      <textarea rows={6} value={d.bienvenida_pasos} onChange={e => cambiar({ bienvenida_pasos: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Nota final</span>
      <input maxLength={500} value={d.bienvenida_nota} onChange={e => cambiar({ bienvenida_nota: e.target.value })} /></label>

    <h3>Sesión inicial de evaluación</h3>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Precio (USD)</span>
        <input inputMode="decimal" value={d.sesion_precio} placeholder="Ej.: 50" onChange={e => cambiar({ sesion_precio: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Duración (minutos)</span>
        <input type="number" min={15} max={600} value={d.sesion_duracion_min} onChange={e => cambiar({ sesion_duracion_min: Number(e.target.value) })} /></label>
    </div>
    <label className="editor-campo"><span className="editor-etiqueta">Descripción breve (aparece en la invitación)</span>
      <textarea rows={2} value={d.sesion_descripcion} onChange={e => cambiar({ sesion_descripcion: e.target.value })} /></label>
    <small className="editor-ayuda">Son los valores que se proponen al aprobar una solicitud. Puedes cambiarlos para cada alumno.</small>

    <h3>Clases privadas sueltas</h3>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Valor de referencia (USD)</span>
        <input inputMode="decimal" value={d.precio} placeholder="0 = «a convenir»" onChange={e => cambiar({ precio: e.target.value })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Duración habitual de una clase (minutos)</span>
        <input type="number" min={15} max={600} value={d.duracion_min} onChange={e => cambiar({ duracion_min: Number(e.target.value) })} /></label>
    </div>
    <small className="editor-ayuda">Se usan al programar una clase sin solicitud y como duración sugerida de las clases de cada programa.</small>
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
