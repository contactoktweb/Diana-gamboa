import type { MetadataRoute } from 'next';
import { ACTUALIZADAS, SITIO, type RutaPublica } from '@/lib/seo';
import { getContenido } from '@/lib/contenido';
import { contenidoActualizado } from '@/lib/contenido/fechas';
import { eventosPublicos, eventosActualizados } from '@/lib/eventos/publico';
import { resenasAprobadas } from '@/lib/resenas';

export const revalidate = 3600;

/** La fecha más reciente de las que haya (texto ISO o AAAA-MM-DD). */
function ultima(...fechas: (string | undefined)[]) {
  const ms = fechas.map(f => (f ? Date.parse(f) : NaN)).filter(n => !Number.isNaN(n));
  return ms.length ? new Date(Math.max(...ms)) : undefined;
}

/** Direcciones completas y sin repetir; el sitemap se escribe sin escapar, así que «&» va como entidad. */
const fotos = (...rutas: string[]) => [...new Set(rutas.filter(Boolean).map(r => new URL(r, SITIO).toString().replace(/&/g, '&amp;')))];

/**
 * «lastModified» es la fecha real del último cambio (código, textos de la administración, eventos u opiniones):
 * si siempre dijera «ahora», Google dejaría de tenerla en cuenta.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ global: g, inicio, sobre }, textos, publicos, fechasEventos, resenas] = await Promise.all([
    getContenido(), contenidoActualizado(), eventosPublicos().catch(() => []), eventosActualizados(), resenasAprobadas({ limite: 1 }).catch(() => []),
  ]);
  const eventos = publicos.filter(e => e.en_lista !== false);
  const pagina = (ruta: RutaPublica, changeFrequency: 'weekly' | 'monthly' | 'yearly', priority: number, fechas: (string | undefined)[] = [], images?: string[]) =>
    ({ url: `${SITIO}${ruta}`, lastModified: ultima(ACTUALIZADAS[ruta], ...fechas), changeFrequency, priority, ...(images?.length && { images }) });
  return [
    pagina('/', 'weekly', 1, [textos.global, textos.inicio], fotos(inicio.heroFoto, inicio.aprenderFoto, inicio.sobreFoto)),
    pagina('/sobre-diana', 'monthly', 0.8, [textos.global, textos.sobre], fotos(sobre.foto, ...sobre.bloques.filter(b => b.tipo === 'foto').map(b => b.foto))),
    pagina('/eventos', 'weekly', 0.9, eventos.map(e => fechasEventos.get(e.id))),
    pagina('/reto', 'monthly', 0.7),
    pagina('/glosario', 'monthly', 0.7),
    pagina('/opiniones', 'weekly', 0.6, [resenas[0]?.creado_en]),
    pagina('/registro', 'yearly', 0.5),
    pagina('/reembolsos', 'yearly', 0.2),
    pagina('/terminos', 'yearly', 0.2),
    pagina('/privacidad', 'yearly', 0.2),
    ...eventos.map(e => ({ url: `${SITIO}/eventos/${e.slug}`, lastModified: ultima(fechasEventos.get(e.id)), changeFrequency: 'weekly' as const, priority: 0.8 })),
  ];
}
