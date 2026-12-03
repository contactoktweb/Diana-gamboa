import { Star } from 'lucide-react';

/** Calificación de 1 a 5 estrellas (se lee «4 de 5 estrellas»). */
export default function Estrellas({ valor, tamano = 18 }: { valor: number; tamano?: number }) {
  const llenas = Math.round(valor);
  return <span className="estrellas" role="img" aria-label={`${valor} de 5 estrellas`}>
    {[1, 2, 3, 4, 5].map(i => <Star key={i} size={tamano} aria-hidden="true" className={i <= llenas ? 'es-llena' : ''} fill={i <= llenas ? 'currentColor' : 'none'} />)}
  </span>;
}
