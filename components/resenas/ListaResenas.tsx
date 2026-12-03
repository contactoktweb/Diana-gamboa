import { FileText, Quote } from 'lucide-react';
import Estrellas from './Estrellas';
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
  const visibles = max ? resenas.slice(0, max) : resenas;
  return <section className="resenas" aria-labelledby={`${id}-titulo`}>
    <div className="resenas-cabecera">
      <div>
        {etiqueta && <p className="eyebrow">{etiqueta}</p>}
        <h2 id={`${id}-titulo`}>{titulo}</h2>
      </div>
      <p className="resenas-promedio"><Estrellas valor={p.valor} tamano={20} /> <strong>{p.valor.toFixed(1)}</strong> <span>({p.total} {p.total === 1 ? 'reseña' : 'reseñas'})</span></p>
    </div>
    <ul className="resenas-lista">{visibles.map(r => <li key={r.id} className="resena">
      <Quote size={26} className="resena-comillas" aria-hidden="true" />
      <Estrellas valor={r.calificacion} />
      {r.texto && <div className="resena-texto">{r.texto.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      {r.adjuntos.length > 0 && <div className="resena-adjuntos">{r.adjuntos.map(a => a.imagen
        // eslint-disable-next-line @next/next/no-img-element
        ? <a key={a.n} href={`/api/resenas/${r.id}/${a.n}`} target="_blank" rel="noopener noreferrer"><img src={`/api/resenas/${r.id}/${a.n}`} alt={`Imagen adjunta a la reseña de ${r.nombre}`} loading="lazy" /></a>
        : <a key={a.n} className="resena-pdf" href={`/api/resenas/${r.id}/${a.n}`} target="_blank" rel="noopener noreferrer"><FileText size={18} aria-hidden="true" /> {a.nombre || 'Documento'}</a>)}</div>}
      <p className="resena-autor"><strong>{r.nombre}</strong><small>{[mostrarClase ? r.clase : '', fecha(r.creado_en)].filter(Boolean).join(' · ')}</small></p>
    </li>)}</ul>
    {children}
  </section>;
}
