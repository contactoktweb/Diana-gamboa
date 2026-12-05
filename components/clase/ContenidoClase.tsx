import { FileDown, PlayCircle } from 'lucide-react';
import ReproductorVideo from './ReproductorVideo';

export interface MaterialAlumno { id: string; titulo: string; nombre_archivo: string; tamano: number | null }
export interface GrabacionAlumno { id: string; titulo: string; origen: 'zoom' | 'enlace'; enlace: string; clave: string; inicio: string | null; duracion_min: number | null }

const fecha = (iso: string) => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/New_York' }).format(new Date(iso));
const tamano = (b: number | null) => (!b ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const extension = (n: string) => (n.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toUpperCase();

/** Grabaciones y archivos de una clase (o de un taller) para quien tiene acceso. */
export default function ContenidoClase({ materiales, grabaciones, titulo = 'Grabaciones y material de la clase', intro }: { materiales: MaterialAlumno[]; grabaciones: GrabacionAlumno[]; titulo?: string; intro?: string }) {
  if (!materiales.length && !grabaciones.length) return null;
  return <section className="clase-contenido" id="resumen" aria-labelledby="clase-contenido-titulo">
    <h2 id="clase-contenido-titulo"><PlayCircle size={22} aria-hidden="true" /> {titulo}</h2>
    {intro && <p className="evento-nota">{intro}</p>}
    {grabaciones.length > 0 && <div className="clase-grabaciones">{grabaciones.map(g => {
      const detalle = [g.inicio ? fecha(g.inicio) : '', g.duracion_min ? `${g.duracion_min} min` : ''].filter(Boolean).join(' · ');
      return <article key={g.id} className="clase-grabacion">
        <ReproductorVideo src={g.origen === 'zoom' ? `/api/grabacion/${g.id}` : undefined} enlace={g.origen === 'enlace' ? g.enlace : undefined} clave={g.clave} titulo={g.titulo} detalle={detalle} />
        <h3>{g.titulo}</h3>
        {detalle && <p className="evento-nota">{detalle}</p>}
      </article>;
    })}</div>}
    {materiales.length > 0 && <>
      <h3 className="clase-material-titulo">Para descargar</h3>
      <ul className="clase-material">{materiales.map(m => <li key={m.id}>
        <a href={`/api/material/${m.id}`} className="material-descarga">
          <FileDown size={22} aria-hidden="true" />
          <span><strong>{m.titulo}</strong><small>{[extension(m.nombre_archivo), tamano(m.tamano)].filter(Boolean).join(' · ')}</small></span>
        </a>
      </li>)}</ul>
    </>}
  </section>;
}
