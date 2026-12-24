/** Dirección pública oficial del sitio (para canónicas, sitemap y datos estructurados). */
export const SITIO = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dianagamboa.com').replace(/\/$/, '');

/** Metadatos de una página pública: canónica, título y descripción también para redes sociales. */
export function metaPagina(ruta: string, titulo: string, descripcion: string, imagen = '/diana-borgona.webp') {
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: ruta },
    openGraph: { title: titulo, description: descripcion, url: ruta, type: 'website' as const, locale: 'es_CO', images: [{ url: imagen, alt: 'Diana Gamboa' }] },
    twitter: { card: 'summary_large_image' as const, title: titulo, description: descripcion },
  };
}

/** Páginas de acceso: no deben aparecer en buscadores. */
export const SIN_INDEXAR = { robots: { index: false, follow: true } };

/**
 * Último cambio importante de cada página en el código (AAAA-MM-DD), para el sitemap.
 * Al cambiar el contenido de una página, actualiza aquí su fecha. Los textos guardados desde
 * la administración, los eventos y las opiniones ya aportan su propia fecha.
 */
export const ACTUALIZADAS = {
  '/': '2026-12-20',
  '/sobre-diana': '2026-12-24',
  '/eventos': '2026-12-20',
  '/reto': '2026-12-20',
  '/glosario': '2026-12-23',
  '/opiniones': '2026-12-20',
  '/registro': '2026-12-20',
  '/reembolsos': '2026-12-18',
  '/terminos': '2026-12-18',
  '/privacidad': '2026-12-18',
} as const;
export type RutaPublica = keyof typeof ACTUALIZADAS;
