import type { Metadata } from 'next';
import Link from 'next/link';
import { metaPagina, SITIO } from '@/lib/seo';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import JsonLd from '@/components/JsonLd';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import RetoJuego from '@/components/reto/RetoJuego';
import { NIVELES, RETOS, TOTAL_PUNTOS } from '@/data/reto';

export const metadata: Metadata = metaPagina('/reto', 'El Reto de la Gráfica: ¿qué tanto sabes leer el mercado? | Diana Gamboa',
  '¿Qué tanto sabes leer el mercado? Cinco retos visuales sobre velas, tendencias, niveles y medias móviles. Gratis y sin registro.');

const RESPUESTA = `El Reto de la Gráfica es un ejercicio gratuito de Diana Gamboa para saber cuánto sabes leer una gráfica de precios. Respondes cinco retos visuales sin registrarte y al final ves tu puntaje sobre ${TOTAL_PUNTOS}, tu nivel, lo que ya reconoces, lo que conviene practicar y la clase con la que te recomienda empezar.`;

const PASOS = [
  { nombre: 'Cuenta tu experiencia', texto: 'Indica si has estudiado antes el mercado de valores. Es solo para orientarte: tu respuesta no cambia la puntuación.' },
  { nombre: 'Resuelve los cinco retos visuales', texto: `Cada reto es un ejercicio sobre una gráfica: ${RETOS.map(r => r.titulo).join(' ')}` },
  { nombre: 'Mira tu resultado', texto: `Obtienes un puntaje de 0 a ${TOTAL_PUNTOS} y un nivel (${NIVELES.map(n => n.nombre).join(', ')}), con los temas que ya reconoces y los que puedes seguir practicando.` },
  { nombre: 'Sigue tu siguiente paso', texto: 'El reto te recomienda por qué clase comenzar. Si creas tu cuenta gratuita desde el mismo navegador, encuentras tu resultado en el Portal del Alumno y puedes repetir el reto para ver tu progreso.' },
];

export default function RetoDemoPage() {
  const url = `${SITIO}/reto`;
  return <>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <JsonLd datos={{
      '@context': 'https://schema.org', '@type': 'HowTo', '@id': `${url}#como-funciona`, name: '¿Cómo funciona El Reto de la Gráfica?', description: RESPUESTA, url, inLanguage: 'es',
      isAccessibleForFree: true, author: { '@id': `${SITIO}/#diana` }, publisher: { '@id': `${SITIO}/#academia` },
      step: PASOS.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, name: p.nombre, text: p.texto, url: `${url}#paso-${i + 1}` })),
    }} />
    <main id="contenido" className="reto-pagina">
      <div className="wrap">
        <MigasDePan migas={[{ nombre: 'El Reto de la Gráfica', ruta: '/reto' }]} className="migas-arriba" />
        <RetoJuego modo="visitante" />
      </div>
      <section className="reto-como" aria-labelledby="como-funciona">
        <div className="wrap">
          <h2 id="como-funciona">¿Cómo funciona El Reto de la Gráfica?</h2>
          <p className="reto-como-respuesta">{RESPUESTA}</p>
          <ol className="reto-pasos">
            {PASOS.map((p, i) => <li key={p.nombre} id={`paso-${i + 1}`}><h3>{p.nombre}</h3><p>{p.texto}</p></li>)}
          </ol>
          <p className="reto-como-aviso">¿No conoces algún término? Repásalo en el <Link href="/glosario">glosario del idioma del mercado</Link>. El resultado es una orientación educativa de <Link href="/sobre-diana">Diana Gamboa</Link>, no una certificación ni asesoría financiera.</p>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/reto" />
    <SiteFooter />
  </>;
}
