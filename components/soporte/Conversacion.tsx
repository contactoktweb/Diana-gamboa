import Hora from './Hora';
import type { AutorMensaje, MensajeTicket } from '@/lib/soporte';

/**
 * Los mensajes de una consulta como un chat: los propios a la derecha.
 * El texto se muestra tal cual (sin HTML), respetando los saltos de línea.
 */
export default function Conversacion({ mensajes, yo, nombreAlumno }: { mensajes: MensajeTicket[]; yo: AutorMensaje; nombreAlumno: string }) {
  if (!mensajes.length) return <p className="admin-vacio">Aún no hay mensajes.</p>;
  const autor = (a: AutorMensaje) => a === yo ? 'Tú' : a === 'soporte' ? 'Soporte · Academia Diana Gamboa' : nombreAlumno || 'Alumno';
  return <ol className="soporte-chat" aria-label="Conversación">
    {mensajes.map(m => <li key={m.id} className={`soporte-mensaje ${m.autor === yo ? 'es-mio' : 'es-otro'} es-${m.autor}`}>
      <p className="soporte-mensaje-autor"><strong>{autor(m.autor)}</strong> · <Hora iso={m.creado_en} /></p>
      <p className="soporte-mensaje-texto">{m.texto}</p>
    </li>)}
  </ol>;
}
