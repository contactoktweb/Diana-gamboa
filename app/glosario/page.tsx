import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import JsonLd from '@/components/JsonLd';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import { getContenido } from '@/lib/contenido';
import { GLOSARIO, PREGUNTAS_GLOSARIO, TERMINOS } from '@/lib/glosario';
import { metaPagina, SITIO } from '@/lib/seo';
import { negrilla } from '@/lib/contenido/texto';

const TITULO = 'Glosario del idioma del mercado';
const DESCRIPCION = 'Qué es una acción, una vela o un soporte y qué diferencia hay entre un call y un put: definiciones de trading claras y con ejemplos, por Diana Gamboa.';

export async function generateMetadata(): Promise<Metadata> {
  const { global: g } = await getContenido();
  return metaPagina('/glosario', `Glosario de trading y bolsa con ejemplos | ${g.nombreSitio}`, DESCRIPCION, g.seoImagen);
}

export default async function GlosarioPage() {
  const { global: g } = await getContenido();
  const url = `${SITIO}/glosario`;
  return <>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <JsonLd datos={[{
      '@context': 'https://schema.org', '@type': 'DefinedTermSet', '@id': `${url}#glosario`, name: TITULO, description: DESCRIPCION, url, inLanguage: 'es',
      author: { '@id': `${SITIO}/#diana` }, publisher: { '@id': `${SITIO}/#academia` },
      hasDefinedTerm: TERMINOS.map(t => ({ '@type': 'DefinedTerm', '@id': `${url}#${t.id}`, name: t.termino, description: t.definicion, url: `${url}#${t.id}`, inDefinedTermSet: `${url}#glosario` })),
    }, {
      '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#preguntas-frecuentes`, inLanguage: 'es', author: { '@id': `${SITIO}/#diana` },
      mainEntity: PREGUNTAS_GLOSARIO.map(p => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
    }]} />
    <main id="contenido">
      <section className="story-hero glosario-hero">
        <div className="wrap glosario-hero-copy">
          <MigasDePan migas={[{ nombre: 'Glosario', ruta: '/glosario' }]} className="migas-arriba" />
          <p className="eyebrow">Academia · El idioma del mercado</p>
          <h1>{TITULO}</h1>
          <p className="lead">Las palabras básicas del trading para leer una gráfica y entender las opciones, explicadas en una o dos frases y con un ejemplo. Por <Link href="/sobre-diana">{g.nombreSitio}</Link>.</p>
          <nav className="glosario-indice" aria-label="Términos del glosario">
            <ul>{TERMINOS.map(t => <li key={t.id}><a href={`#${t.id}`}>{t.termino}</a></li>)}<li><a href="#preguntas-frecuentes">Preguntas frecuentes</a></li></ul>
          </nav>
        </div>
      </section>

      <article className="wrap glosario">
        {GLOSARIO.map(grupo => <section key={grupo.id} aria-labelledby={grupo.id} className="glosario-grupo">
          <h2 id={grupo.id}>{grupo.titulo}</h2>
          <p className="glosario-intro">{grupo.intro}</p>
          <div className="glosario-lista">
            {grupo.terminos.map(t => <div key={t.id} className="glosario-termino">
              <h3 id={t.id}><dfn>{t.termino}</dfn></h3>
                <p>{negrilla(t.definicion)}</p>
                <p className="glosario-ejemplo"><strong>Ejemplo:</strong> {t.ejemplo}</p>
            </div>)}
          </div>
        </section>)}
        <section id="preguntas-frecuentes" aria-labelledby="glosario-faq-titulo" className="glosario-grupo">
          <h2 id="glosario-faq-titulo">Preguntas frecuentes sobre los términos del mercado</h2>
          <p className="glosario-intro">Las palabras que más se confunden al empezar, comparadas en pocas líneas. Respuestas de <Link href="/sobre-diana">Diana Gamboa</Link>, analista del mercado de valores y educadora.</p>
          <div className="faq-lista glosario-lista">
            {PREGUNTAS_GLOSARIO.map(p => <div key={p.pregunta} className="faq-item"><h3>{p.pregunta}</h3><p>{p.respuesta}</p></div>)}
          </div>
        </section>
        <p className="glosario-aviso">{g.avisoEducativo} Los ejemplos son ilustrativos y no son recomendaciones de compra o venta.</p>
      </article>

      <section className="section invite" aria-labelledby="glosario-cta">
        <div className="wrap invite-inner">
          <h2 id="glosario-cta">¿Ya reconoces estos términos en una gráfica?</h2>
          <p className="cta-note">Ponte a prueba gratis con <Link href="/reto">El Reto de la Gráfica</Link> o mira los <Link href="/eventos">talleres en vivo</Link>.</p>
          <Link href="/registro" className="btn btn-gold btn-lg">{g.botonPrincipal} <ArrowRight size={20} aria-hidden="true" /></Link>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/glosario" />
    <SiteFooter />
  </>;
}
