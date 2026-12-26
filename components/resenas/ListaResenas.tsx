import { FileText } from 'lucide-react';
import Estrellas from './Estrellas';
import TextoResena from './TextoResena';
import { promedio, type ResenaPublica } from '@/lib/resenas';

const fecha = (iso: string) => new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date(iso));

/** Reseñas aprobadas por la administración, con sus fotos o PDF adjuntos. */
export default function ListaResenas({ resenas, titulo = 'Lo que dicen los alumnos', etiqueta, mostrarClase = true, id = 'resenas', max, children }: {
  resenas: ResenaPublica[]; titulo?: string; etiqueta?: string; mostrarClase?: boolean; id?: string;
  /** Cuántas mostrar (el promedio se calcula con todas). */
  max?: number;
  /** Algo al final, por ejemplo «Ver todas las opiniones». */
  children?: React.ReactNode;
}) {
  if (!resenas.length) return null;
  const p = promedio(resenas);
  // Quien solo dejó estrellas no ocupa una tarjeta vacía: va en una línea corta al final (y sí cuenta en el promedio).
  const conTexto = resenas.filter(r => r.texto.trim() || r.adjuntos.length);
  const visibles = max ? conTexto.slice(0, max) : conTexto;
  const soloEstrellas = max && conTexto.length ? [] : resenas.filter(r => !conTexto.includes(r)).slice(0, max);
  return <section className="resenas" aria-labelledby={`${id}-titulo`}>
    <div className="resenas-cabecera">
      <div>
        {etiqueta && <p className="eyebrow">{etiqueta}</p>}
        <h2 id={`${id}-titulo`}>{titulo}</h2>
      </div>
      <p className="resenas-promedio"><Estrellas valor={p.valor} tamano={20} /> <strong>{p.valor.toFixed(1)}</strong> <span>({p.total} {p.total === 1 ? 'reseña' : 'reseñas'})</span></p>
    </div>
    {visibles.length > 0 && <ul className="resenas-lista">{visibles.map(r => <li key={r.id} className="resena">
      <div className="resena-cabeza">
        <span className="resena-inicial" aria-hidden="true">{r.nombre.charAt(0).toUpperCase()}</span>
        <p className="resena-autor"><strong>{r.nombre}</strong><small>{fecha(r.creado_en)}</small></p>
        <Estrellas valor={r.calificacion} />
      </div>
      {r.texto.trim() && <TextoResena texto={r.texto} nombre={r.nombre} />}
      {r.adjuntos.length > 0 && <div className="resena-adjuntos">{r.adjuntos.map(a => a.imagen
        // eslint-disable-next-line @next/next/no-img-element
        ? <a key={a.n} href={`/api/resenas/${r.id}/${a.n}`} target="_blank" rel="noopener noreferrer"><img src={`/api/resenas/${r.id}/${a.n}`} alt={`Imagen adjunta a la reseña de ${r.nombre}`} loading="lazy" /></a>
        : <a key={a.n} className="resena-pdf" href={`/api/resenas/${r.id}/${a.n}`} target="_blank" rel="noopener noreferrer"><FileText size={18} aria-hidden="true" /> {a.nombre || 'Documento'}</a>)}</div>}
      {mostrarClase && r.clase && <p className="resena-clase">{r.clase}</p>}
    </li>)}</ul>}
    {soloEstrellas.length > 0 && <div className="resenas-solo">
      <p>{conTexto.length ? 'También calificaron' : 'Calificaron'} con estrellas:</p>
      <ul>{soloEstrellas.map(r => <li key={r.id}><strong>{r.nombre}</strong> <Estrellas valor={r.calificacion} tamano={15} /></li>)}</ul>
    </div>}
    {children}
  </section>;
}
