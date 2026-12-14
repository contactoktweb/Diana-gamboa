import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Comprobantes de pago (el navegador reduce las fotos; Vercel admite hasta ~4,5 MB por envío).
  experimental: { serverActions: { bodySizeLimit: '5mb' } },
  images: {
    // AVIF primero (pesa bastante menos que WebP en las fotos grandes de la portada); WebP para el resto de navegadores.
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com' },
      // Imágenes subidas desde la administración (Supabase Storage).
      { protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/object/public/**' },
    ],
  },
  // Páginas privadas o de acceso: «noindex» también como cabecera, para que salgan de los buscadores.
  async headers() {
    const sinIndexar = [{ key: 'X-Robots-Tag', value: 'noindex, follow' }];
    return ['/portal', '/portal/:ruta*', '/recuperar', '/nueva-clave', '/ingresar'].map(source => ({ source, headers: sinIndexar }));
  },
  // La antigua biblioteca de playlists ahora vive dentro del Portal del Alumno.
  async redirects() {
    return [
      { source: '/playlists', destination: '/portal', permanent: false },
      // Enlace corto del taller para el live y para Instagram.
      { source: '/taller', destination: '/eventos/call-o-put', permanent: false },
    ];
  },
};
export default nextConfig;
