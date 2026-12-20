'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Send } from 'lucide-react';
import { enviarSolicitudMentoria } from '@/app/portal/clases-privadas/acciones';
import { useAccion } from '@/components/admin/useAccion';
import { ZONAS_ALUMNO, nombreZona } from '@/lib/clases-privadas';
import {
  OPCIONES_AREAS, OPCIONES_EXPERIENCIA, OPCIONES_INSTRUMENTOS, OPCIONES_NIVEL, OPCIONES_OPERATIVA, PREGUNTAS_ABIERTAS, type Cuestionario,
} from '@/lib/mentorias';
import { negrilla } from '@/lib/contenido/texto';

const PASOS = ['Tus datos', 'Tu experiencia', 'Tus objetivos'];
const VACIO: Cuestionario = {
  nombre: '', telefono: '', disponibilidad: '', zona: 'America/Bogota', experiencia_tiempo: '', nivel: '', instrumentos: [], operativa: '',
  plataformas: '', areas: [], areas_otro: '', dificultad: '', objetivo: '', autonomia: '',
};

/** Una pregunta de opción única: tarjetas grandes, fáciles de tocar. */
function Unica({ titulo, nombre, opciones, valor, cambiar }: { titulo: string; nombre: string; opciones: string[]; valor: string; cambiar: (v: string) => void }) {
  return <fieldset className="mentoria-pregunta">
    <legend>{titulo}</legend>
    <div className="mentoria-opciones">{opciones.map(o => <label key={o} className={`mentoria-opcion${valor === o ? ' es-elegida' : ''}`}>
      <input type="radio" name={nombre} value={o} checked={valor === o} onChange={() => cambiar(o)} /> <span>{o}</span>
    </label>)}</div>
  </fieldset>;
}

/** Una pregunta de varias opciones. */
function Varias({ titulo, ayuda, opciones, valor, cambiar }: { titulo: string; ayuda?: string; opciones: string[]; valor: string[]; cambiar: (v: string[]) => void }) {
  const alternar = (o: string) => cambiar(valor.includes(o) ? valor.filter(x => x !== o) : [...valor, o]);
  return <fieldset className="mentoria-pregunta">
    <legend>{titulo}{ayuda && <small>{negrilla(ayuda)}</small>}</legend>
    <div className="mentoria-opciones">{opciones.map(o => <label key={o} className={`mentoria-opcion es-casilla${valor.includes(o) ? ' es-elegida' : ''}`}>
      <input type="checkbox" checked={valor.includes(o)} onChange={() => alternar(o)} /> <span>{o}</span>
    </label>)}</div>
  </fieldset>;
}

/**
 * Cuestionario de solicitud de mentoría en 3 pasos cortos, con barra de avance.
 * Los datos de la cuenta (nombre, correo, teléfono) aparecen ya escritos.
 */
export default function CuestionarioMentoria({ inicial, correo, completar = false }: { inicial: Partial<Cuestionario>; correo: string; completar?: boolean }) {
  const [d, setD] = useState<Cuestionario>({ ...VACIO, ...inicial });
  const [paso, setPaso] = useState(0);
  const [falta, setFalta] = useState('');
  const [enviada, setEnviada] = useState(false);
  const [zonas, setZonas] = useState(ZONAS_ALUMNO);
  const caja = useRef<HTMLDivElement>(null);
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<Cuestionario>) => { setFalta(''); setD(x => ({ ...x, ...c })); };

  // La zona horaria del dispositivo, elegida de una vez (salvo que ya viniera de una solicitud anterior).
  useEffect(() => {
    try {
      const propia = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!propia) return;
      if (!ZONAS_ALUMNO.some(z => z.zona === propia)) setZonas([{ zona: propia, nombre: `${nombreZona(propia)} (la de tu dispositivo)` }, ...ZONAS_ALUMNO]);
      if (!inicial.zona) setD(x => ({ ...x, zona: propia }));
    } catch { /* se queda la predeterminada */ }
  }, [inicial.zona]);

  // Al cambiar de paso, la pantalla vuelve al inicio del cuestionario.
  useEffect(() => { caja.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [paso]);

  function revisar(): string {
    if (paso === 0) {
      if (d.nombre.trim().length < 2) return 'Escribe tu nombre completo.';
      if (d.telefono.replace(/\D/g, '').length < 7) return 'Escribe tu teléfono o WhatsApp con el indicativo del país.';
      if (d.disponibilidad.trim().length < 3) return 'Cuéntanos qué días y horarios te quedan bien.';
    }
    if (paso === 1) {
      if (!d.experiencia_tiempo) return 'Elige cuánto tiempo llevas operando en el mercado.';
      if (!d.nivel) return 'Elige tu nivel de conocimiento.';
      if (!d.instrumentos.length) return 'Elige qué instrumentos operas (o «Todavía no opero»).';
      if (!d.operativa) return 'Elige tu tipo de operativa.';
    }
    if (paso === 2) {
      if (!d.areas.length) return 'Elige al menos un área en la que quieras formarte.';
      if (d.areas.includes('Otros') && !d.areas_otro.trim()) return 'Cuéntanos qué otra área te interesa.';
      for (const p of PREGUNTAS_ABIERTAS) if (d[p.campo].trim().length < 5) return `Responde: ${p.texto}`;
    }
    return '';
  }

  function siguiente() {
    const f = revisar();
    if (f) { setFalta(f); return; }
    setPaso(p => p + 1);
  }

  if (enviada) return <div className="mentoria-confirmacion" role="status" ref={caja}>
    <CheckCircle2 size={44} aria-hidden="true" />
    <h2>¡Solicitud enviada!</h2>
    <p>Recibimos tu solicitud. <strong>Diana la evaluará personalmente</strong> y te escribiremos por correo con la respuesta.</p>
    <p>Puedes ver el estado de tu solicitud en esta misma página.</p>
  </div>;

  return <div className="mentoria-cuestionario" ref={caja}>
    <ol className="mentoria-avance" aria-label="Pasos del cuestionario">
      {PASOS.map((p, i) => <li key={p} className={i < paso ? 'es-hecho' : i === paso ? 'es-actual' : ''} aria-current={i === paso ? 'step' : undefined}>
        <span className="mentoria-avance-num" aria-hidden="true">{i < paso ? '✓' : i + 1}</span><span>{p}</span>
      </li>)}
    </ol>
    <p className="mentoria-paso-texto">Paso {paso + 1} de {PASOS.length}: <strong>{PASOS[paso]}</strong></p>

    <form noValidate onSubmit={e => {
      e.preventDefault();
      if (paso < PASOS.length - 1) { siguiente(); return; }
      const f = revisar();
      if (f) { setFalta(f); return; }
      ejecutar('enviar', async () => {
        const r = await enviarSolicitudMentoria(d);
        if (r.ok) setEnviada(true);
        return r;
      });
    }}>
      {paso === 0 && <div className="mentoria-campos">
        <label className="field"><span>Nombre completo</span>
          <input autoComplete="name" maxLength={120} value={d.nombre} onChange={e => cambiar({ nombre: e.target.value })} /></label>
        <label className="field"><span>Correo electrónico</span>
          <input type="email" value={correo} readOnly aria-describedby="correo-ayuda" /></label>
        <small id="correo-ayuda" className="mentoria-ayuda">Es el correo de tu cuenta. Ahí te escribiremos.</small>
        <label className="field"><span>Teléfono o WhatsApp (con el indicativo del país)</span>
          <input type="tel" autoComplete="tel" maxLength={30} value={d.telefono} placeholder="+57 300 123 4567" onChange={e => cambiar({ telefono: e.target.value })} /></label>
        <label className="field"><span>¿Qué días y horarios te quedan bien?</span>
          <textarea rows={3} maxLength={1000} value={d.disponibilidad} placeholder="Ej.: martes y jueves después de las 6:00 p. m." onChange={e => cambiar({ disponibilidad: e.target.value })} /></label>
        <label className="field"><span>Tu zona horaria</span>
          <select value={d.zona} onChange={e => cambiar({ zona: e.target.value })}>{zonas.map(z => <option key={z.zona} value={z.zona}>{z.nombre}</option>)}</select></label>
      </div>}

      {paso === 1 && <div className="mentoria-campos">
        <Unica titulo="¿Cuánto tiempo llevas operando en el mercado?" nombre="experiencia" opciones={OPCIONES_EXPERIENCIA} valor={d.experiencia_tiempo} cambiar={v => cambiar({ experiencia_tiempo: v })} />
        <Unica titulo="¿Cuál consideras que es tu nivel de conocimiento?" nombre="nivel" opciones={OPCIONES_NIVEL} valor={d.nivel} cambiar={v => cambiar({ nivel: v })} />
        <Varias titulo="¿Qué instrumentos financieros operas?" ayuda="Puedes elegir varios." opciones={OPCIONES_INSTRUMENTOS} valor={d.instrumentos} cambiar={v => cambiar({ instrumentos: v })} />
        <Unica titulo="¿Cuál es tu tipo de operativa?" nombre="operativa" opciones={OPCIONES_OPERATIVA} valor={d.operativa} cambiar={v => cambiar({ operativa: v })} />
        <label className="field"><span>¿Qué plataformas utilizas actualmente? <small>(opcional)</small></span>
          <input maxLength={300} value={d.plataformas} placeholder="Ej.: TradingView, Interactive Brokers" onChange={e => cambiar({ plataformas: e.target.value })} /></label>
      </div>}

      {paso === 2 && <div className="mentoria-campos">
        <Varias titulo="¿En qué áreas deseas recibir formación?" ayuda="Puedes elegir varias." opciones={OPCIONES_AREAS} valor={d.areas} cambiar={v => cambiar({ areas: v })} />
        {d.areas.includes('Otros') && <label className="field"><span>¿Qué otra área te interesa?</span>
          <input maxLength={300} value={d.areas_otro} onChange={e => cambiar({ areas_otro: e.target.value })} /></label>}
        {PREGUNTAS_ABIERTAS.map(p => <label key={p.campo} className="field"><span>{p.texto}</span>
          <textarea rows={4} maxLength={2000} value={d[p.campo]} onChange={e => cambiar({ [p.campo]: e.target.value })} /></label>)}
      </div>}

      {falta && <p className="auth-error accion-aviso" role="alert">{falta}</p>}
      {aviso('enviar')}

      <div className="mentoria-botones">
        {paso > 0 && <button type="button" className="btn btn-outline btn-lg" disabled={ocupado} onClick={() => { setFalta(''); setPaso(p => p - 1); }}>
          <ArrowLeft size={18} aria-hidden="true" /> Atrás</button>}
        {paso < PASOS.length - 1
          ? <button type="submit" className="btn btn-green btn-lg">Continuar <ArrowRight size={18} aria-hidden="true" /></button>
          : <button type="submit" className="btn btn-green btn-lg" disabled={ocupado}><Send size={18} aria-hidden="true" /> {enCurso('enviar') ? 'Enviando…' : completar ? 'Enviar mis respuestas' : 'Enviar mi solicitud'}</button>}
      </div>
    </form>
  </div>;
}
