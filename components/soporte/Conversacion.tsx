import Hora from './Hora';
import { Download } from 'lucide-react';
import { SOLO_ADJUNTOS, type AdjuntoTicket, type AutorMensaje, type MensajeTicket } from '@/lib/soporte';
import { negrilla } from '@/lib/contenido/texto';

/**
 * Los mensajes de una consulta como un chat: los propios a la derecha.
 * El texto se muestra tal cual (sin HTML), respetando los saltos de línea.
 */
export default function Conversacion({ mensajes, yo, nombreAlumno, adjuntos = {} }: {
  mensajes: MensajeTicket[]; yo: AutorMensaje; nombreAlumno: string; adjuntos?: Record<string, AdjuntoTicket[]>;
}) {
  if (!mensajes.length) return <p className="admin-vacio">Aún no hay mensajes.</p>;
  const autor = (a: AutorMensaje) => a === yo ? 'Tú' : a === 'soporte' ? 'Soporte · Academia Diana Gamboa' : nombreAlumno || 'Alumno';
  return <ol className="soporte-chat" aria-label="Conversación">
    {mensajes.map(m => <li key={m.id} className={`soporte-mensaje ${m.autor === yo ? 'es-mio' : 'es-otro'} es-${m.autor}`}>
      <p className="soporte-mensaje-autor"><strong>{autor(m.autor)}</strong> · <Hora iso={m.creado_en} /></p>
      {!(m.texto === SOLO_ADJUNTOS && adjuntos[m.id]?.length) && <p className="soporte-mensaje-texto">{negrilla(m.texto)}</p>}
      {!!adjuntos[m.id]?.length && <ul className="soporte-adjuntos" aria-label="Archivos adjuntos">
        {adjuntos[m.id].map(a => <li key={a.url}>
          {a.tipo === 'imagen'
            ? <a href={a.url} target="_blank" rel="noopener noreferrer" title="Abrir la foto en grande">
              <img src={a.url} alt={`Foto adjunta: ${a.nombre}`} loading="lazy" />
            </a>
            : <video src={a.url} controls playsInline preload="metadata" aria-label={`Video adjunto: ${a.nombre}`} />}
          <a className="soporte-adjunto-abrir" href={a.url} target="_blank" rel="noopener noreferrer">
            <Download size={14} aria-hidden="true" /> {a.tipo === 'video' ? 'Abrir o descargar el video' : 'Ver en grande'}</a>
        </li>)}
      </ul>}
    </li>)}
  </ol>;
}
