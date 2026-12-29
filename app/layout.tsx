import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import Script from 'next/script';
import HeaderShadow from '@/components/HeaderShadow';
import JsonLd from '@/components/JsonLd';
import { SITIO } from '@/lib/seo';
import BarraNavegacion from '@/components/BarraNavegacion';
import { getContenido } from '@/lib/contenido';

/* Tipografías del manual de marca, servidas desde el propio sitio. */
const centuryGothic = localFont({
  src: [
    { path: './fonts/CenturyGothic-Regular.woff2', weight: '400', style: 'normal' },
    { path: './fonts/CenturyGothic-Bold.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-century',
  display: 'swap',
  fallback: ['Poppins', 'system-ui', 'sans-serif'],
});
const meshitara = localFont({
  src: './fonts/MeshitaraSans-Regular.woff2',
  variable: '--font-meshitara',
  display: 'swap',
  // Solo para etiquetas pequeñas (en celular, ninguna arriba del pliegue): sin precarga para no competir con la imagen principal.
  preload: false,
  fallback: ['system-ui', 'sans-serif'],
});

/** Dirección pública de la web (para las imágenes al compartir enlaces). */
function urlSitio() {
  const url = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return url ? new URL(url) : undefined;
}

export async function generateMetadata(): Promise<Metadata> {
  const { global: g } = await getContenido();
  return {
    title: g.seoTitulo,
    description: g.seoDescripcion,
    applicationName: `${g.nombreSitio} — Academia`,
    metadataBase: urlSitio(),
    openGraph: { title: g.seoTitulo, description: g.seoDescripcion, type: 'website', locale: 'es_CO', images: [{ url: g.seoImagen, alt: g.nombreSitio }] },
    twitter: { card: 'summary_large_image', title: g.seoTitulo, description: g.seoDescripcion },
    // Permite a Google mostrar las fotos en grande y fragmentos de texto completos (buscador, Imágenes, Discover y resúmenes con IA).
    robots: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B3D2E' };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { global: g, sobre } = await getContenido();
  const clarity = /^[a-z0-9]{6,20}$/i.test(g.clarityId.trim()) ? g.clarityId.trim() : '';
  return <html lang="es" className={`${centuryGothic.variable} ${meshitara.variable}`}><body>
    <JsonLd datos={[
      // Quién es Diana y qué es la academia: así los buscadores y los asistentes de IA la identifican y la citan.
      { '@context': 'https://schema.org', '@type': 'Person', '@id': `${SITIO}/#diana`, name: 'Diana Gamboa', alternateName: 'Diana Gamboa Momentum', url: `${SITIO}/sobre-diana`, image: new URL(g.seoImagen, SITIO).toString(),
        jobTitle: 'Analista del mercado de valores y educadora', description: sobre.intro, sameAs: [g.youtube, g.instagram].filter(Boolean),
        knowsAbout: ['Trading', 'Análisis técnico', 'Lectura de gráficas', 'Velas japonesas', 'Medias móviles', 'Opciones financieras', 'Mercado de valores'] },
      { '@context': 'https://schema.org', '@type': 'EducationalOrganization', '@id': `${SITIO}/#academia`, name: `Academia ${g.nombreSitio}`, alternateName: ['El idioma del mercado', 'Academia Diana Gamboa Momentum'],
        url: `${SITIO}/`, logo: new URL(g.logo, SITIO).toString(), description: g.seoDescripcion, founder: { '@id': `${SITIO}/#diana` }, sameAs: [g.youtube, g.instagram].filter(Boolean) },
      { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITIO}/#sitio`, name: g.nombreSitio, alternateName: ['Diana Gamboa Momentum', 'dianagamboa.com'], url: `${SITIO}/`, inLanguage: 'es', publisher: { '@id': `${SITIO}/#academia` } },
    ]} />
    <BarraNavegacion /><HeaderShadow />{children}
    {/* Microsoft Clarity: solo si la administración configuró su código; se carga cuando la página ya está lista. */}
    {clarity && <Script id="clarity" strategy="lazyOnload">{`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarity}");`}</Script>}
  </body></html>;
}
