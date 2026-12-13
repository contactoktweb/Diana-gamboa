import type { MetadataRoute } from 'next';
import { SITIO } from '@/lib/seo';

/**
 * /portal, /recuperar y /nueva-clave no se bloquean aquí a propósito: llevan «noindex» (etiqueta y cabecera
 * X-Robots-Tag) y un buscador solo puede leerlo si se le permite visitarlas. Bloqueadas, seguían saliendo en Google.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/auth/', '/clase/', '/zoom/'] }],
    sitemap: `${SITIO}/sitemap.xml`,
    host: SITIO,
  };
}
