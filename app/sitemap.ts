import type { MetadataRoute } from 'next';
import { SITIO } from '@/lib/seo';
import { eventosPublicos } from '@/lib/eventos/publico';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ahora = new Date();
  const fijas: MetadataRoute.Sitemap = ([
    { url: `${SITIO}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITIO}/sobre-diana`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITIO}/eventos`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITIO}/reto`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITIO}/glosario`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITIO}/opiniones`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITIO}/registro`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${SITIO}/reembolsos`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITIO}/terminos`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITIO}/privacidad`, changeFrequency: 'yearly', priority: 0.2 },
  ] as const).map(p => ({ ...p, lastModified: ahora }));
  const eventos = (await eventosPublicos().catch(() => [])).filter(e => e.en_lista !== false);
  return [...fijas, ...eventos.map(e => ({ url: `${SITIO}/eventos/${e.slug}`, lastModified: ahora, changeFrequency: 'weekly' as const, priority: 0.8 }))];
}
