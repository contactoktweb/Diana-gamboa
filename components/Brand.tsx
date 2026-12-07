import Image from 'next/image';
import Link from 'next/link';

/**
 * Logotipo. `logo` es la imagen configurada en la administración.
 * Se muestra a 38–64 px de alto (~112 px de ancho como máximo): `sizes` evita descargar versiones de 640–1200 px.
 * `prioridad` solo en el encabezado; el del pie no compite con la imagen principal al cargar.
 */
export default function Brand({ href = '/', logo, nombre = 'Diana Gamboa', prioridad = true }: { href?: string; logo: string; nombre?: string; prioridad?: boolean }) {
  return <Link href={href} className="brand" aria-label={`${nombre}, ir al inicio`}>
    <Image src={logo} alt={nombre} width={600} height={345} className="brand-logo" sizes="112px" priority={prioridad} unoptimized={logo.endsWith('.svg')} />
  </Link>;
}
