'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, CalendarCheck2, CreditCard, Send, X } from 'lucide-react';
import { confirmarHorario, pagarPropuesta, pedirOtroHorario, responderInformacion, responderPropuesta, retirarSolicitud } from '@/app/portal/clases-privadas/acciones';
import { useAccion } from '@/components/admin/useAccion';

/** Botón «Solicitar mi mentoría» de la pantalla de bienvenida: muestra el cuestionario. */
export function BotonSolicitar({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  if (abierto) return <>{children}</>;
  return <button type="button" className="btn btn-green btn-lg mentoria-cta" onClick={() => setAbierto(true)}>
    Solicitar mi mentoría <ArrowRight size={18} aria-hidden="true" /></button>;
}

/** Respuesta del alumno a la pregunta de Diana. */
export function ResponderInformacion({ id }: { id: string }) {
  const [t, setT] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <form className="mentoria-campos" onSubmit={e => { e.preventDefault(); ejecutar('responder', () => responderInformacion(id, t)); }}>
    <label className="field"><span>Tu respuesta</span>
      <textarea rows={4} maxLength={3000} value={t} onChange={e => setT(e.target.value)} /></label>
    <div className="mentoria-botones"><button className="btn btn-green btn-lg" disabled={ocupado}><Send size={18} aria-hidden="true" /> {enCurso('responder') ? 'Enviando…' : 'Enviar mi respuesta'}</button></div>
    {aviso('responder')}
  </form>;
}

/** Confirmar el horario de la sesión inicial, o contarle a Diana qué horarios sirven. */
export function ConfirmarHorario({ id }: { id: string }) {
  const [otro, setOtro] = useState(false);
  const [t, setT] = useState('');
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <div className="mentoria-campos">
    {!otro && <div className="mentoria-botones">
      <button type="button" className="btn btn-green btn-lg" disabled={ocupado} onClick={() => ejecutar('confirmar', () => confirmarHorario(id))}>
        <CalendarCheck2 size={18} aria-hidden="true" /> {enCurso('confirmar') ? 'Confirmando…' : 'Confirmar este horario'}</button>
    </div>}
    {aviso('confirmar')}
    {!otro
      ? <button type="button" className="mentoria-enlace" onClick={() => setOtro(true)}>No puedo a esa hora</button>
      : <form className="mentoria-campos" onSubmit={e => { e.preventDefault(); ejecutar('otro', () => pedirOtroHorario(id, t)); }}>
        <label className="field"><span>¿Qué días y horas te quedan bien?</span>
          <textarea rows={3} maxLength={1000} value={t} placeholder="Ej.: el miércoles o el viernes después de las 5:00 p. m." onChange={e => setT(e.target.value)} /></label>
        <div className="mentoria-botones">
          <button className="btn btn-green btn-lg" disabled={ocupado}><Send size={18} aria-hidden="true" /> {enCurso('otro') ? 'Enviando…' : 'Enviar a Diana'}</button>
          <button type="button" className="btn btn-outline btn-lg" onClick={() => setOtro(false)}>Volver</button>
        </div>
        {aviso('otro')}
      </form>}
  </div>;
}

/** Propuesta ya aceptada: lleva al pago seguro con tarjeta dentro de la academia. */
export function PagarPropuesta({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <div className="mentoria-campos">
    <div className="mentoria-botones">
      <button type="button" className="btn btn-green btn-lg" disabled={ocupado} onClick={() => ejecutar('pagar', async () => {
        const r = await pagarPropuesta(id);
        if (r.ok) window.location.href = r.enlace;
        return r.ok ? { ok: true as const, aviso: 'Te llevamos al pago seguro con tarjeta.' } : r;
      })}><CreditCard size={18} aria-hidden="true" /> {enCurso('pagar') ? 'Un momento…' : 'Realizar pago'}</button>
    </div>
    {aviso('pagar')}
  </div>;
}

/** «Aceptar propuesta y continuar al pago» o «No deseo continuar por ahora». */
export function ResponderPropuesta({ id }: { id: string }) {
  const [declinar, setDeclinar] = useState(false);
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <div className="mentoria-campos">
    <div className="mentoria-botones">
      <button type="button" className="btn btn-green btn-lg" disabled={ocupado} onClick={() => ejecutar('aceptar', async () => {
        const r = await responderPropuesta(id, true);
        if (r.ok && r.enlace) window.location.href = r.enlace;
        return r;
      })}><CreditCard size={18} aria-hidden="true" /> {enCurso('aceptar') ? 'Un momento…' : 'Aceptar propuesta y continuar al pago'}</button>
    </div>
    {aviso('aceptar')}
    {!declinar
      ? <button type="button" className="mentoria-enlace" onClick={() => setDeclinar(true)}>No deseo continuar por ahora</button>
      : <div className="mentoria-confirmar-no">
        <p>¿Seguro? Tu solicitud quedará cerrada. Podrás pedir una nueva cuando quieras.</p>
        <div className="mentoria-botones">
          <button type="button" className="btn btn-outline btn-lg" disabled={ocupado} onClick={() => ejecutar('declinar', () => responderPropuesta(id, false))}>
            {enCurso('declinar') ? 'Enviando…' : 'Sí, no deseo continuar'}</button>
          <button type="button" className="btn btn-outline btn-lg" onClick={() => setDeclinar(false)}>Volver</button>
        </div>
        {aviso('declinar')}
      </div>}
  </div>;
}

/** Retirar una solicitud que sigue en evaluación. */
export function RetirarSolicitud({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="mentoria-enlace" disabled={ocupado}
      onClick={() => { if (confirm('¿Retirar tu solicitud de mentoría?')) ejecutar('retirar', () => retirarSolicitud(id)); }}>
      <X size={16} aria-hidden="true" /> {enCurso('retirar') ? 'Retirando…' : 'Retirar mi solicitud'}</button>
    {aviso('retirar')}
  </>;
}
