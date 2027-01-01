import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { negrilla } from '@/lib/contenido/texto';

const PAGINAS = [
  { ruta: '/', titulo: 'Inicio', texto: 'Qué es la academia y cómo empezar gratis.' },
  { ruta: '/sobre-diana', titulo: 'Sobre Diana', texto: 'Su historia y su forma de enseñar a leer el mercado.' },
  { ruta: '/reto', titulo: 'El Reto de la Gráfica', texto: 'Cinco retos visuales para medir cuánto sabes leer una gráfica.' },
  { ruta: '/glosario', titulo: 'Glosario del mercado', texto: 'Cómo se lee la bolsa de valores paso a paso y qué es una vela, una media móvil, una tendencia alcista, un call o un put.' },
  { ruta: '/eventos', titulo: 'Eventos y talleres', texto: 'Clases en vivo con Diana: fechas, cupos e inscripción.' },
];

/** Enlaces internos entre las páginas públicas de la academia (sin repetir la actual). */
export default function SigueAprendiendo({ actual }: { actual: string }) {
  return <section className="section sigue" aria-labelledby="sigue-titulo">
    <div className="wrap">
      <h2 id="sigue-titulo">Sigue aprendiendo en la academia</h2>
      <ul className="sigue-lista">
        {PAGINAS.filter(p => p.ruta !== actual).map(p => <li key={p.ruta}>
          <Link href={p.ruta}><strong>{p.titulo} <ArrowRight size={16} aria-hidden="true" /></strong><span>{negrilla(p.texto)}</span></Link>
        </li>)}
      </ul>
    </div>
  </section>;
}
