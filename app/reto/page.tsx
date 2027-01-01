import type { Metadata } from 'next';
import Link from 'next/link';
import { metaPagina, SITIO } from '@/lib/seo';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import JsonLd from '@/components/JsonLd';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import RetoJuego from '@/components/reto/RetoJuego';
import { CATEGORIAS, NIVELES, RETOS, TOTAL_PUNTOS } from '@/data/reto';
import { negrilla } from '@/lib/contenido/texto';

export const metadata: Metadata = metaPagina('/reto', 'El Reto de la Gráfica: prueba gratis de lectura del mercado',
  'Prueba gratis y sin registro qué tanto sabes leer una gráfica: 5 retos de Diana Gamboa sobre velas, tendencias, niveles y medias móviles, con puntaje.');

const RESPUESTA = `El Reto de la Gráfica es un ejercicio gratuito de Diana Gamboa para saber cuánto sabes leer una gráfica de precios. Respondes cinco retos visuales sin registrarte y al final ves tu puntaje sobre ${TOTAL_PUNTOS}, tu nivel, lo que ya reconoces, lo que conviene practicar y la clase con la que te recomienda empezar.`;

const PASOS = [
  { nombre: 'Cuenta tu experiencia', texto: 'Indica si has estudiado antes el mercado de valores. Es solo para orientarte: tu respuesta no cambia la puntuación.' },
  { nombre: 'Resuelve los cinco retos visuales', texto: `Cada reto es un ejercicio sobre una gráfica: ${RETOS.map(r => r.titulo).join(' ')}` },
  { nombre: 'Mira tu resultado', texto: `Obtienes un puntaje de 0 a ${TOTAL_PUNTOS} y un nivel (${NIVELES.map(n => n.nombre).join(', ')}), con los temas que ya reconoces y los que puedes seguir practicando.` },
  { nombre: 'Sigue tu siguiente paso', texto: 'El reto te recomienda por qué clase comenzar. Si creas tu cuenta gratuita desde el mismo navegador, encuentras tu resultado en el Portal del Alumno y puedes repetir el reto para ver tu progreso.' },
];

const lista = (partes: string[]) => partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes.join('');

/** Preguntas frecuentes (AEO): cada respuesta se arma con los datos reales del reto y se muestra tal cual en la página. */
const PREGUNTAS = [
  { pregunta: '¿El Reto de la Gráfica es gratis?', respuesta: `Sí. El Reto de la Gráfica es gratuito y se resuelve en esta misma página, sin crear una cuenta ni dejar datos de pago. Solo si quieres guardar tu resultado y ver tu progreso en el Portal del Alumno necesitas registrarte, y el registro en la academia de Diana Gamboa también es gratuito.` },
  { pregunta: '¿Necesito saber de bolsa para hacer el reto?', respuesta: `No. El reto está pensado para cualquier persona, también para quien nunca ha visto una gráfica de precios. Al empezar indicas tu experiencia solo como orientación, y el resultado parte del nivel ${NIVELES[0].nombre}, para quien apenas comienza, y te indica por qué clase empezar a aprender.` },
  { pregunta: '¿Qué temas evalúa El Reto de la Gráfica?', respuesta: `El reto evalúa cinco temas de la lectura de una gráfica, que suman ${TOTAL_PUNTOS} puntos: ${lista(Object.values(CATEGORIAS).map(c => `${c.nombre.toLowerCase()} (${c.total} ${c.total === 1 ? 'punto' : 'puntos'})`))}. No evalúa estrategias de inversión ni predicciones del mercado.` },
  { pregunta: '¿Qué significa cada nivel del resultado?', respuesta: `El nivel depende de tu puntaje sobre ${TOTAL_PUNTOS}: ${lista(NIVELES.map(n => `${n.nombre} (de ${n.min} a ${n.max} puntos)`))}. Cada nivel describe qué tanto reconoces hoy los conceptos evaluados; es una orientación para seguir aprendiendo, no una certificación.` },
  { pregunta: '¿Puedo repetir el reto?', respuesta: 'Sí, puedes repetirlo las veces que quieras. Cada reto tiene dos versiones y al repetir se usa la otra, para que el avance refleje lo que aprendiste y no lo que memorizaste. Tu primer resultado se conserva como punto de partida para que veas tu progreso.' },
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
            {PASOS.map((p, i) => <li key={p.nombre} id={`paso-${i + 1}`}><h3>{p.nombre}</h3><p>{negrilla(p.texto)}</p></li>)}
          </ol>
          <p className="reto-como-aviso">¿No conoces algún término? Repásalo en el <Link href="/glosario">glosario del idioma del mercado</Link> o mira <Link href="/glosario#tipos-de-media-movil">qué es una media móvil y para qué sirve</Link>. El resultado es una orientación educativa de <Link href="/sobre-diana">Diana Gamboa</Link>, no una certificación ni asesoría financiera.</p>
        </div>
      </section>
      <section className="reto-faq" id="preguntas-frecuentes" aria-labelledby="reto-faq-titulo">
        <JsonLd datos={{
          '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#preguntas-frecuentes`, inLanguage: 'es',
          mainEntity: PREGUNTAS.map(p => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
        }} />
        <div className="wrap">
          <h2 id="reto-faq-titulo">Preguntas frecuentes sobre El Reto de la Gráfica</h2>
          <div className="faq-lista">
            {PREGUNTAS.map(p => <div key={p.pregunta} className="faq-item"><h3>{p.pregunta}</h3><p>{negrilla(p.respuesta)}</p></div>)}
          </div>
          <p className="reto-como-aviso">Respuestas de <Link href="/sobre-diana">Diana Gamboa</Link>, analista del mercado de valores y educadora. Si quieres seguir en vivo, mira los <Link href="/eventos">eventos y talleres</Link>. Contenido educativo, no asesoría financiera.</p>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/reto" />
    <SiteFooter />
  </>;
}
