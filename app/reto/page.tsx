import type { Metadata } from 'next';
import { metaPagina } from '@/lib/seo';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import RetoJuego from '@/components/reto/RetoJuego';

export const metadata: Metadata = metaPagina('/reto', 'El Reto de la Gráfica: ¿qué tanto sabes leer el mercado? | Diana Gamboa',
  '¿Qué tanto sabes leer el mercado? Cinco retos visuales sobre velas, tendencias, niveles y medias móviles. Gratis y sin registro.');

export default function RetoDemoPage() {
  return <>
    <SiteHeader />
    <main id="contenido" className="reto-pagina"><div className="wrap"><RetoJuego modo="visitante" /></div></main>
    <SiteFooter />
  </>;
}
