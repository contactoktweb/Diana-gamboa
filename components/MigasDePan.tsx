import Link from 'next/link';
import JsonLd from './JsonLd';
import { SITIO } from '@/lib/seo';

export type Miga = { nombre: string; ruta: string };

/**
 * Migas de pan visibles (Inicio › … › página actual) con su JSON-LD BreadcrumbList.
 * La última miga es la página actual: se muestra sin enlace y con aria-current.
 */
export default function MigasDePan({ migas, className }: { migas: Miga[]; className?: string }) {
  const todas: Miga[] = [{ nombre: 'Inicio', ruta: '/' }, ...migas];
  return <>
    <JsonLd datos={{
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: todas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.nombre, item: `${SITIO}${m.ruta === '/' ? '/' : m.ruta}` })),
    }} />
    <nav className={`breadcrumb migas${className ? ` ${className}` : ''}`} aria-label="Migas de pan">
      <ol>
        {todas.map((m, i) => <li key={m.ruta}>
          {i < todas.length - 1 ? <Link href={m.ruta}>{m.nombre}</Link> : <span aria-current="page">{m.nombre}</span>}
        </li>)}
      </ol>
    </nav>
  </>;
}
