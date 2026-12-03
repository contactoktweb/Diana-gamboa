'use client';

import { useEffect, useState } from 'react';
import { Send, X } from 'lucide-react';
import { retirarSolicitud, solicitarClasePrivada } from '@/app/portal/clases-privadas/acciones';
import { useAccion } from '@/components/admin/useAccion';
import { ZONAS_ALUMNO, nombreZona } from '@/lib/clases-privadas';

/** Formulario para pedir una clase privada 1 a 1. */
export default function SolicitarClase({ telefono }: { telefono: string }) {
  const [d, setD] = useState({ tema: '', disponibilidad: '', zona: 'America/Bogota', telefono });
  const [zonas, setZonas] = useState(ZONAS_ALUMNO);
  const [enviada, setEnviada] = useState(false);
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  const cambiar = (c: Partial<typeof d>) => setD(x => ({ ...x, ...c }));

  // La zona horaria del dispositivo, elegida de una vez (y agregada a la lista si no estaba).
  useEffect(() => {
    try {
      const propia = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!propia) return;
      if (!ZONAS_ALUMNO.some(z => z.zona === propia)) setZonas([{ zona: propia, nombre: `${nombreZona(propia)} (la de tu dispositivo)` }, ...ZONAS_ALUMNO]);
      setD(x => ({ ...x, zona: propia }));
    } catch { /* se queda la predeterminada */ }
  }, []);

  if (enviada) return aviso('solicitar');

  return <form className="soporte-nueva privada-solicitud" onSubmit={e => {
    e.preventDefault();
    ejecutar('solicitar', async () => {
      const r = await solicitarClasePrivada(d);
      if (r.ok) setEnviada(true);
      return r;
    });
  }}>
    <label className="field"><span>¿Qué te gustaría trabajar en la clase?</span>
      <textarea required rows={4} maxLength={2000} value={d.tema} placeholder="Ej.: quiero revisar cómo elijo mis puntos de entrada y practicar con un gráfico de opciones."
        onChange={e => cambiar({ tema: e.target.value })} /></label>
    <label className="field"><span>¿Qué días y horas te quedan bien?</span>
      <textarea required rows={3} maxLength={1000} value={d.disponibilidad} placeholder="Ej.: martes o jueves después de las 6:00 p. m.; sábados en la mañana."
        onChange={e => cambiar({ disponibilidad: e.target.value })} /></label>
    <div className="privada-solicitud-fila">
      <label className="field"><span>Tu zona horaria</span>
        <select value={d.zona} onChange={e => cambiar({ zona: e.target.value })}>
          {zonas.map(z => <option key={z.zona} value={z.zona}>{z.nombre}</option>)}
        </select></label>
      <label className="field"><span>Tu WhatsApp (con indicativo)</span>
        <input required type="tel" autoComplete="tel" maxLength={30} value={d.telefono} placeholder="+57 300 123 4567" onChange={e => cambiar({ telefono: e.target.value })} /></label>
    </div>
    <button className="btn btn-green" disabled={ocupado}><Send size={18} aria-hidden="true" /> {enCurso('solicitar') ? 'Enviando…' : 'Pedir mi clase'}</button>
    {aviso('solicitar')}
    <p className="evento-nota">Diana te escribe para acordar la fecha. Cuando la clase quede programada, la confirmas y pagas desde tu portal.</p>
  </form>;
}

/** Botón para retirar una solicitud que sigue en revisión. */
export function RetirarSolicitud({ id }: { id: string }) {
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();
  return <>
    <button type="button" className="btn btn-outline btn-sm btn-mini" disabled={ocupado}
      onClick={() => { if (confirm('¿Retirar esta solicitud?')) ejecutar('retirar', () => retirarSolicitud(id)); }}>
      <X size={14} aria-hidden="true" /> {enCurso('retirar') ? 'Retirando…' : 'Retirar'}</button>
    {aviso('retirar')}
  </>;
}
