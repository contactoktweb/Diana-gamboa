import type { MetadataRoute } from 'next';
import { SITIO } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/portal', '/admin', '/api/', '/auth/', '/clase/', '/zoom/', '/nueva-clave', '/recuperar'] }],
    sitemap: `${SITIO}/sitemap.xml`,
    host: SITIO,
  };
}
