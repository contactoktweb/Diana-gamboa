'use client';

import { useState } from 'react';
import { CalendarClock, CalendarPlus, Check, CheckCircle2, FileUp, Lock, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { supabaseNavegador } from '@/lib/supabase/cliente';
import { ZONAS } from '@/lib/eventos/formato';
import { nombreZona } from '@/lib/clases-privadas';
import {
  agregarNota, aprobarYProgramarSesion, borrarNota, cancelarClase, cerrarSolicitud, confirmarPagoClase, confirmarPagoPropuesta,
  enviarPropuesta, finalizarMentoria, pedirInformacion, programarClaseMentoria, reabrirSolicitud, reprogramarClase,
} from '@/app/admin/clases-privadas/mentoria-acciones';
import { useAccion } from './useAccion';

const manana = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);
/** Zonas para elegir: la del alumno primero si no está en la lista. */
const zonasCon = (zona: string) => (zona && !ZONAS.some(z => z.zona === zona) ? [{ zona, nombre: `La del alumno: ${nombreZona(zona)}` }, ...ZONAS] : ZONAS);

function CamposHorario({ d, cambiar, zonaAlumno }: { d: { fecha: string; hora: string; zona: string }; cambiar: (c: Partial<{ fecha: string; hora: string; zona: string }>) => void; zonaAlumno: string }) {
  return <div className="form-evento-fila">
    <label className="editor-campo"><span className="editor-etiqueta">Fecha</span>
      <input type="date" required value={d.fecha} onChange={e => cambiar({ fecha: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Hora</span>
      <input type="time" required value={d.hora} onChange={e => cambiar({ hora: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Zona horaria de esa hora</span>
      <select value={d.zona} onChange={e => cambiar({ zona: e.target.value })}>{zonasCon(zonaAlumno).map(z => <option key={z.zona} value={z.zona}>{z.nombre}</option>)}</select></label>
  </div>;
}

const zonaInicial = (zona: string) => (zona ? zona : 'America/New_York');

/* ---------------------------- Evaluación ---------------------------- */

export function PedirInformacion({ id }: { id: string }) {
  const [t, setT] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <form className="programar-clase" onSubmit={e => { e.preventDefault(); ejecutar('info', () => pedirInformacion(id, t)); }}>
    <label className="editor-campo"><span className="editor-etiqueta">¿Qué necesitas saber? (lo ve el alumno)</span>
      <textarea rows={3} maxLength={2000} value={t} placeholder="Ej.: ¿Con qué capital trabajas actualmente y qué bróker usas?" onChange={e => setT(e.target.value)} /></label>
    <div className="admin-botones"><button className="btn btn-green btn-sm" disabled={ocupado}><Send size={16} aria-hidden="true" /> {enCurso('info') ? 'Enviando…' : 'Enviar pregunta al alumno'}</button></div>
    {aviso('info')}
  </form>;
}

export function CerrarSolicitud({ id }: { id: string }) {
  const [t, setT] = useState('');
  const [avisar, setAvisar] = useState(true);
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <form className="programar-clase" onSubmit={e => {
    e.preventDefault();
    if (confirm('¿Cerrar esta solicitud? El alumno la verá como «Solicitud cerrada».')) ejecutar('cerrar', () => cerrarSolicitud(id, t, avisar));
  }}>
    <label className="editor-campo"><span className="editor-etiqueta">Mensaje para el alumno (opcional)</span>
      <textarea rows={3} maxLength={1000} value={t} placeholder="Ej.: Gracias por tu interés. Por ahora te recomiendo empezar con el taller de opciones." onChange={e => setT(e.target.value)} /></label>
    <label className="check"><input type="checkbox" checked={avisar} onChange={e => setAvisar(e.target.checked)} /> <span>Enviarle un correo al alumno</span></label>
    <div className="admin-botones"><button className="btn btn-outline btn-sm" disabled={ocupado}><X size={16} aria-hidden="true" /> {enCurso('cerrar') ? 'Cerrando…' : 'Rechazar / cerrar solicitud'}</button></div>
    {aviso('cerrar')}
  </form>;
}

export function Reabrir({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm" disabled={ocupado} onClick={() => ejecutar('reabrir', () => reabrirSolicitud(id))}>
      <RotateCcw size={16} aria-hidden="true" /> {enCurso('reabrir') ? 'Abriendo…' : 'Abrir de nuevo la solicitud'}</button>
    {aviso('reabrir')}
  </>;
}

/* ---------------------------- Sesión inicial ---------------------------- */

export function AprobarSesion({ id, zonaAlumno, duracion, precio, zoom }: { id: string; zonaAlumno: string; duracion: number; precio: number; zoom: boolean }) {
  const [d, setD] = useState({
    fecha: manana(), hora: '18:00', zona: zonaInicial(zonaAlumno), duracion, precio: precio ? (precio / 100).toFixed(2) : '', enlacePago: '', crearZoom: zoom, nota: '',
  });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));
  return <form className="programar-clase" onSubmit={e => { e.preventDefault(); ejecutar('aprobar', () => aprobarYProgramarSesion(id, d)); }}>
    <CamposHorario d={d} cambiar={cambiar} zonaAlumno={zonaAlumno} />
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Duración (minutos)</span>
        <input type="number" min={15} max={600} value={d.duracion} onChange={e => cambiar({ duracion: Number(e.target.value) })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Precio (USD)</span>
        <input inputMode="decimal" required value={d.precio} placeholder="Ej.: 50" onChange={e => cambiar({ precio: e.target.value })} /></label>
    </div>
    <label className="editor-campo"><span className="editor-etiqueta">Enlace de pago de Stripe (opcional)</span>
      <input type="url" value={d.enlacePago} placeholder="https://buy.stripe.com/…" onChange={e => cambiar({ enlacePago: e.target.value })} /></label>
    <small className="editor-ayuda">Si la academia tiene Stripe conectado, el alumno paga con tarjeta y el pago se confirma solo. Si no, usa este enlace: el alumno avisa que pagó y tú lo confirmas aquí.</small>
    <label className="editor-campo"><span className="editor-etiqueta">Nota para antes de la sesión (opcional)</span>
      <textarea rows={2} value={d.nota} placeholder="Ej.: ten a mano tu plataforma y una operación reciente para revisarla juntos." onChange={e => cambiar({ nota: e.target.value })} /></label>
    <label className="check"><input type="checkbox" checked={d.crearZoom} disabled={!zoom} onChange={e => cambiar({ crearZoom: e.target.checked })} />
      <span><strong>Crear la reunión de Zoom ahora</strong> (con grabación en la nube){!zoom && ' — falta conectar la app de Zoom: podrás pegar el enlace después'}</span></label>
    <div className="admin-botones">
      <button className="btn btn-green btn-sm" disabled={ocupado}><Check size={16} aria-hidden="true" /> {enCurso('aprobar') ? 'Aprobando…' : 'Aprobar y enviar invitación'}</button>
    </div>
    {aviso('aprobar')}
  </form>;
}

export function ConfirmarPago({ eventoId, id, texto = 'Confirmar pago' }: { eventoId: string; id: string; texto?: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-green btn-sm" disabled={ocupado}
      onClick={() => { if (confirm('¿Confirmas que el pago ya llegó a Stripe?')) ejecutar('pago', () => confirmarPagoClase(eventoId, id)); }}>
      <CheckCircle2 size={16} aria-hidden="true" /> {enCurso('pago') ? 'Confirmando…' : texto}</button>
    {aviso('pago')}
  </>;
}

export function Reprogramar({ eventoId, id, zonaAlumno }: { eventoId: string; id: string; zonaAlumno: string }) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState({ fecha: manana(), hora: '18:00', zona: zonaInicial(zonaAlumno) });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  if (!abierto) return <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbierto(true)}><CalendarClock size={16} aria-hidden="true" /> Cambiar fecha u hora</button>;
  return <form className="programar-clase" onSubmit={e => { e.preventDefault(); ejecutar('reprogramar', () => reprogramarClase(eventoId, id, d)); }}>
    <CamposHorario d={d} cambiar={c => setD(x => ({ ...x, ...c }))} zonaAlumno={zonaAlumno} />
    <div className="admin-botones">
      <button className="btn btn-green btn-sm" disabled={ocupado}><CalendarClock size={16} aria-hidden="true" /> {enCurso('reprogramar') ? 'Guardando…' : 'Guardar y avisar al alumno'}</button>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbierto(false)}>Cancelar</button>
    </div>
    {aviso('reprogramar')}
  </form>;
}

/* ---------------------------- Observaciones privadas ---------------------------- */

export function NuevaNota({ id }: { id: string }) {
  const [t, setT] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <form className="programar-clase" onSubmit={e => { e.preventDefault(); ejecutar('nota', async () => { const r = await agregarNota(id, t); if (r.ok) setT(''); return r; }); }}>
    <label className="editor-campo"><span className="editor-etiqueta"><Lock size={14} aria-hidden="true" /> Nueva observación (solo la ves tú)</span>
      <textarea rows={3} maxLength={5000} value={t} onChange={e => setT(e.target.value)} /></label>
    <div className="admin-botones"><button className="btn btn-green btn-sm" disabled={ocupado}>{enCurso('nota') ? 'Guardando…' : 'Guardar observación'}</button></div>
    {aviso('nota')}
  </form>;
}

export function BorrarNota({ notaId, id }: { notaId: string; id: string }) {
  const { ejecutar, enCurso, ocupado } = useAccion();
  return <button type="button" className="btn btn-outline btn-sm btn-mini" disabled={ocupado} aria-label="Borrar observación"
    onClick={() => { if (confirm('¿Borrar esta observación?')) ejecutar('borrar', () => borrarNota(notaId, id)); }}>
    <Trash2 size={14} aria-hidden="true" /> {enCurso('borrar') ? 'Borrando…' : 'Borrar'}</button>;
}

/* ---------------------------- Propuesta ---------------------------- */

export function FormPropuesta({ id, duracion }: { id: string; duracion: number }) {
  const [d, setD] = useState({ programa: '', objetivo: '', contenidos: '', num_clases: 4, duracion_min: duracion, precio: '', enlace_pago: '', pdf_ruta: '', pdf_nombre: '' });
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));

  async function subir(archivo: File) {
    setError('');
    const sb = supabaseNavegador();
    if (!sb) { setError('Supabase no está conectado.'); return; }
    if (archivo.type !== 'application/pdf') { setError('El documento debe ser un PDF.'); return; }
    if (archivo.size > 50 * 1024 * 1024) { setError('El PDF pesa más de 50 MB.'); return; }
    setSubiendo(true);
    const limpio = archivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9.]+/g, '-').toLowerCase().slice(-80);
    const ruta = `propuestas/${id}/${Date.now()}-${limpio}`;
    const { error: e } = await sb.storage.from('materiales').upload(ruta, archivo, { contentType: 'application/pdf' });
    setSubiendo(false);
    if (e) { setError(`No se pudo subir el PDF: ${e.message}`); return; }
    cambiar({ pdf_ruta: ruta, pdf_nombre: archivo.name });
  }

  return <form className="programar-clase" onSubmit={e => { e.preventDefault(); ejecutar('propuesta', () => enviarPropuesta(id, d)); }}>
    <label className="editor-campo"><span className="editor-etiqueta">Nombre del programa</span>
      <input required maxLength={160} value={d.programa} placeholder="Ej.: Programa de entradas y salidas con opciones" onChange={e => cambiar({ programa: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Objetivo de la formación</span>
      <textarea rows={3} required value={d.objetivo} onChange={e => cambiar({ objetivo: e.target.value })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Contenidos y módulos (uno por línea)</span>
      <textarea rows={5} required value={d.contenidos} onChange={e => cambiar({ contenidos: e.target.value })} /></label>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Número de clases</span>
        <input type="number" min={1} max={100} value={d.num_clases} onChange={e => cambiar({ num_clases: Number(e.target.value) })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Duración de cada clase (minutos)</span>
        <input type="number" min={15} max={600} value={d.duracion_min} onChange={e => cambiar({ duracion_min: Number(e.target.value) })} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Precio total (USD)</span>
        <input inputMode="decimal" required value={d.precio} onChange={e => cambiar({ precio: e.target.value })} /></label>
    </div>
    <label className="editor-campo"><span className="editor-etiqueta">Enlace de pago de Stripe</span>
      <input type="url" value={d.enlace_pago} placeholder="https://buy.stripe.com/…" onChange={e => cambiar({ enlace_pago: e.target.value })} /></label>
    <small className="editor-ayuda">Al aceptar la propuesta, el alumno va directo a este enlace. Cuando veas el pago en Stripe, pulsa «Confirmar pago del programa».</small>
    <div className="editor-campo">
      <span className="editor-etiqueta">Documento PDF (opcional)</span>
      {d.pdf_ruta
        ? <p className="admin-nota"><CheckCircle2 size={14} aria-hidden="true" /> {d.pdf_nombre} <button type="button" className="btn btn-outline btn-sm btn-mini" onClick={() => cambiar({ pdf_ruta: '', pdf_nombre: '' })}>Quitar</button></p>
        : <label className="btn btn-outline btn-sm subir-archivo"><FileUp size={16} aria-hidden="true" /> {subiendo ? 'Subiendo…' : 'Elegir PDF'}
          <input type="file" accept="application/pdf" hidden disabled={subiendo} onChange={e => { const f = e.target.files?.[0]; if (f) subir(f); e.target.value = ''; }} /></label>}
      {error && <p className="auth-error accion-aviso" role="alert">{error}</p>}
    </div>
    <div className="admin-botones"><button className="btn btn-green btn-sm" disabled={ocupado || subiendo}><Send size={16} aria-hidden="true" /> {enCurso('propuesta') ? 'Enviando…' : 'Enviar propuesta al alumno'}</button></div>
    {aviso('propuesta')}
  </form>;
}

export function ConfirmarPagoPropuesta({ propuestaId, id }: { propuestaId: string; id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-green btn-sm" disabled={ocupado}
      onClick={() => { if (confirm('¿Confirmas que el pago del programa ya llegó a Stripe?')) ejecutar('pago-prop', () => confirmarPagoPropuesta(propuestaId, id)); }}>
      <CheckCircle2 size={16} aria-hidden="true" /> {enCurso('pago-prop') ? 'Confirmando…' : 'Confirmar pago del programa'}</button>
    {aviso('pago-prop')}
  </>;
}

/* ---------------------------- Clases ---------------------------- */

export function ProgramarClaseMentoria({ id, numero, duracion, zonaAlumno, zoom }: { id: string; numero: number; duracion: number; zonaAlumno: string; zoom: boolean }) {
  const [d, setD] = useState({ numero, tema: '', fecha: manana(), hora: '18:00', zona: zonaInicial(zonaAlumno), duracion, crearZoom: zoom, nota: '' });
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));
  return <form className="programar-clase" onSubmit={e => {
    e.preventDefault();
    ejecutar('clase', async () => {
      const r = await programarClaseMentoria(id, d);
      if (r.ok) setD(x => ({ ...x, numero: x.numero + 1, tema: '', nota: '' }));
      return r;
    });
  }}>
    <div className="form-evento-fila">
      <label className="editor-campo"><span className="editor-etiqueta">Número de clase</span>
        <input type="number" min={1} max={200} value={d.numero} onChange={e => cambiar({ numero: Number(e.target.value) })} /></label>
      <label className="editor-campo mentoria-campo-ancho"><span className="editor-etiqueta">Tema</span>
        <input required maxLength={200} value={d.tema} onChange={e => cambiar({ tema: e.target.value })} /></label>
    </div>
    <CamposHorario d={d} cambiar={cambiar} zonaAlumno={zonaAlumno} />
    <label className="editor-campo"><span className="editor-etiqueta">Duración (minutos)</span>
      <input type="number" min={15} max={600} value={d.duracion} onChange={e => cambiar({ duracion: Number(e.target.value) })} /></label>
    <label className="editor-campo"><span className="editor-etiqueta">Nota para antes de la clase (opcional)</span>
      <textarea rows={2} value={d.nota} onChange={e => cambiar({ nota: e.target.value })} /></label>
    <label className="check"><input type="checkbox" checked={d.crearZoom} disabled={!zoom} onChange={e => cambiar({ crearZoom: e.target.checked })} />
      <span><strong>Crear la reunión de Zoom ahora</strong>{!zoom && ' — falta conectar la app de Zoom: podrás pegar el enlace después'}</span></label>
    <div className="admin-botones"><button className="btn btn-green btn-sm" disabled={ocupado}><CalendarPlus size={16} aria-hidden="true" /> {enCurso('clase') ? 'Programando…' : 'Programar clase y avisar al alumno'}</button></div>
    {aviso('clase')}
  </form>;
}

export function CancelarClase({ eventoId, id, cancelada }: { eventoId: string; id: string; cancelada: boolean }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm btn-mini" disabled={ocupado}
      onClick={() => { if (cancelada || confirm('¿Marcar esta clase como cancelada?')) ejecutar('cancelar', () => cancelarClase(eventoId, id, !cancelada)); }}>
      {enCurso('cancelar') ? 'Guardando…' : cancelada ? 'Activar de nuevo' : 'Cancelar clase'}</button>
    {aviso('cancelar')}
  </>;
}

export function Finalizar({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm" disabled={ocupado}
      onClick={() => { if (confirm('¿Dar por finalizada esta mentoría? El alumno conserva sus clases y grabaciones.')) ejecutar('fin', () => finalizarMentoria(id)); }}>
      <CheckCircle2 size={16} aria-hidden="true" /> {enCurso('fin') ? 'Guardando…' : 'Marcar mentoría como finalizada'}</button>
    {aviso('fin')}
  </>;
}
