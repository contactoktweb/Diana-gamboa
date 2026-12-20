import { Fragment, type ReactNode } from 'react';

/** Convierte **texto** y «texto» en negrilla (sin mostrar las comillas). */
export function Enriquecido({ texto }: { texto: string }) {
  const partes = (texto ?? '').split(/(\*\*[^*]+\*\*|«[^«»\n]*[A-Za-z0-9\u00C0-\u024F][^«»\n]*»)/g);
  return <>{partes.map((p, i) => p.startsWith('**') && p.endsWith('**') && p.length > 4
    ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.startsWith('«') && p.endsWith('»') && p.length > 2
      ? <strong key={i}>{p.slice(1, -1)}</strong>
      : <Fragment key={i}>{p}</Fragment>)}</>;
}

/** Atajo para mostrar un texto con sus palabras resaltadas en negrilla. */
export const negrilla = (texto: string | null | undefined): ReactNode =>
  texto ? <Enriquecido texto={texto} /> : texto;

/** Divide un texto en párrafos (separados por una línea en blanco). */
export const parrafos = (texto: string) => (texto ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

/** Muestra varios párrafos, cada uno con su propia etiqueta <p>. */
export function Parrafos({ texto, className }: { texto: string; className?: string }) {
  return <>{parrafos(texto).map((p, i) => <p key={i} className={className}><Enriquecido texto={p} /></p>)}</>;
}
