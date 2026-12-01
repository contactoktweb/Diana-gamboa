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
