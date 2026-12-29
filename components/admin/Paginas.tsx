import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Primera, última y las cercanas a la actual; 0 marca un salto («…»). */
function numeros(pagina: number, paginas: number) {
  const ver = [...new Set([1, pagina - 1, pagina, pagina + 1, paginas])].filter(n => n >= 1 && n <= paginas).sort((a, b) => a - b);
  return ver.flatMap((n, i) => (i && n - ver[i - 1] > 1 ? [0, n] : [n]));
}

export default function Paginas({ pagina, paginas, enlace }: { pagina: number; paginas: number; enlace: (pagina: number) => string }) {
  if (paginas <= 1) return null;
  return <nav className="admin-paginas es-numerada" aria-label="Páginas">
    {pagina > 1 ? <Link className="btn btn-outline btn-sm" href={enlace(pagina - 1)}><ChevronLeft size={16} aria-hidden="true" /> Anterior</Link> : <span />}
    <ul>{numeros(pagina, paginas).map((n, i) => <li key={n || `salto-${i}`}>
      {n === 0 ? <span aria-hidden="true">…</span>
        : n === pagina ? <span className="es-actual" aria-current="page">{n}</span>
          : <Link href={enlace(n)} aria-label={`Página ${n}`}>{n}</Link>}
    </li>)}</ul>
    {pagina < paginas ? <Link className="btn btn-outline btn-sm" href={enlace(pagina + 1)}>Siguiente <ChevronRight size={16} aria-hidden="true" /></Link> : <span />}
  </nav>;
}
