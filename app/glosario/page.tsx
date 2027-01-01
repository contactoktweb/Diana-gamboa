import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import JsonLd from '@/components/JsonLd';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import { getContenido } from '@/lib/contenido';
import { type Dibujo, GLOSARIO, LEER_LA_BOLSA, PREGUNTAS_GLOSARIO, TERMINOS } from '@/lib/glosario';
import { metaPagina, SITIO } from '@/lib/seo';
import { negrilla } from '@/lib/contenido/texto';
import { ema } from '@/lib/reto/grafica';

const TITULO = 'Glosario del idioma del mercado';
const DESCRIPCION = 'Cómo se lee la bolsa de valores y qué es una vela, una media móvil, una tendencia alcista, un call o un put: definiciones con ejemplos, por Diana Gamboa.';

export async function generateMetadata(): Promise<Metadata> {
  const { global: g } = await getContenido();
  return metaPagina('/glosario', `Glosario de trading y bolsa con ejemplos | ${g.nombreSitio}`, DESCRIPCION, g.seoImagen);
}

/** Esquema del precio: línea verde, máximos en dorado y mínimos en verde (los giros entre el inicio y el final). */
function EsquemaPrecio({ dibujo: { puntos, descripcion } }: { dibujo: Dibujo }) {
  const giros = puntos.slice(1, -1).map(([x, y], i) => ({ x, y, maximo: y < puntos[i][1] }));
  return <figure className="glosario-esquema">
    <svg viewBox="0 0 320 130" role="img" aria-label={descripcion}>
      <polyline points={puntos.map(p => p.join(',')).join(' ')} />
      {giros.map(g => <circle key={g.x} cx={g.x} cy={g.y} r="6" className={g.maximo ? 'es-maximo' : 'es-minimo'} />)}
    </svg>
    <figcaption><span className="es-maximo">Máximos</span><span className="es-minimo">Mínimos</span></figcaption>
  </figure>;
}

/** Partes de una vela: una alcista y una bajista con los mismos precios de los ejemplos (48, 50, 54 y 56). */
function EsquemaVelas() {
  const velas = [
    { nombre: 'Vela alcista', clase: 'es-alcista', x: 104, arriba: 'Cierre', abajo: 'Apertura' },
    { nombre: 'Vela bajista', clase: 'es-bajista', x: 280, arriba: 'Apertura', abajo: 'Cierre' },
  ];
  return <figure className="glosario-esquema glosario-velas">
    <svg viewBox="0 0 330 232" role="img" aria-label="Partes de una vela japonesa. En la vela alcista, verde, el cierre está arriba del cuerpo y la apertura abajo; en la bajista, roja, es al revés. Las mechas llegan al máximo y al mínimo.">
      {velas.map(v => <g key={v.nombre} className={v.clase}>
        <line x1={v.x} x2={v.x} y1="16" y2="184" />
        <rect x={v.x - 18} y="58" width="36" height="84" rx="3" />
        {([['Máximo', 16], [v.arriba, 58], [v.abajo, 142], ['Mínimo', 184]] as const).map(([t, y]) => <text key={t} x={v.x - 26} y={y + 5} textAnchor="end">{t}</text>)}
        <text x={v.x} y="220" textAnchor="middle" className="es-nombre">{v.nombre}</text>
      </g>)}
    </svg>
    <figcaption>La parte ancha es el cuerpo; las líneas delgadas de arriba y de abajo son las <a href="#mecha">mechas</a>.</figcaption>
  </figure>;
}

/** Cierres de ejemplo (baja, se detiene y sube) para dibujar la EMA 8 y la EMA 21 con su cálculo real. */
const CIERRES = [62, 61, 62, 60, 58, 59, 57, 55, 56, 54, 52, 53, 51, 49, 50, 48, 47, 48, 46, 47, 46, 48, 47, 49, 51, 50, 52, 54, 53, 55, 58, 57, 59, 61, 60, 62, 65, 64, 66, 68];

/** El precio con su media rápida (EMA 8) y su media lenta (EMA 21). */
function EsquemaMedias() {
  const min = Math.min(...CIERRES), max = Math.max(...CIERRES);
  const linea = (v: number[]) => v.map((p, i) => `${(10 + i * 300 / (CIERRES.length - 1)).toFixed(1)},${(140 - (p - min) * 130 / (max - min)).toFixed(1)}`).join(' ');
  return <figure className="glosario-esquema glosario-medias">
    <svg viewBox="0 0 320 150" role="img" aria-label="El precio baja, se detiene y vuelve a subir. La EMA 8 lo sigue de cerca; la EMA 21 es más suave y gira después. Cuando el precio sube, la EMA 8 cruza por encima de la EMA 21.">
      <polyline className="es-precio" points={linea(CIERRES)} />
      <polyline className="es-lenta" points={linea(ema(CIERRES, 21))} />
      <polyline className="es-rapida" points={linea(ema(CIERRES, 8))} />
    </svg>
    <figcaption><span className="es-precio">Precio</span><span className="es-rapida">EMA 8</span><span className="es-lenta">EMA 21</span></figcaption>
  </figure>;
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
      '@context': 'https://schema.org', '@type': 'HowTo', '@id': `${url}#como-leer-la-bolsa`, name: LEER_LA_BOLSA.pregunta, description: LEER_LA_BOLSA.respuesta, url: `${url}#como-leer-la-bolsa`, inLanguage: 'es',
      author: { '@id': `${SITIO}/#diana` }, publisher: { '@id': `${SITIO}/#academia` },
      step: LEER_LA_BOLSA.pasos.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, name: p.nombre, text: p.texto, url: `${url}#paso-${i + 1}` })),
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
            <ul><li><a href="#como-leer-la-bolsa">{LEER_LA_BOLSA.pregunta}</a></li>{TERMINOS.map(t => <li key={t.id}><a href={`#${t.id}`}>{t.termino}</a></li>)}<li><a href="#preguntas-frecuentes">Preguntas frecuentes</a></li></ul>
          </nav>
        </div>
      </section>

      <article className="wrap glosario">
        <section aria-labelledby="como-leer-la-bolsa" className="glosario-grupo">
          <h2 id="como-leer-la-bolsa">{LEER_LA_BOLSA.pregunta}</h2>
          <p className="glosario-respuesta">{LEER_LA_BOLSA.respuesta}</p>
          <ol className="reto-pasos glosario-lista">
            {LEER_LA_BOLSA.pasos.map((p, i) => <li key={p.nombre} id={`paso-${i + 1}`}>
              <h3>{p.nombre}</h3>
              <p>{p.texto}</p>
              <p className="glosario-repasa">Repasa: {TERMINOS.filter(t => p.terminos.includes(t.id)).map((t, j) => <Fragment key={t.id}>{j > 0 && ' · '}<a href={`#${t.id}`}>{t.termino}</a></Fragment>)}</p>
            </li>)}
          </ol>
          <p className="glosario-intro">Explicación de <Link href="/sobre-diana">Diana Gamboa</Link>, analista del mercado de valores y educadora. Es contenido educativo, no asesoría financiera. Practica estos pasos gratis en <Link href="/reto">El Reto de la Gráfica</Link>.</p>
        </section>
        {GLOSARIO.map(grupo => <section key={grupo.id} aria-labelledby={grupo.id} className="glosario-grupo">
          <h2 id={grupo.id}>{grupo.titulo}</h2>
          <p className="glosario-intro">{grupo.intro}</p>
          {grupo.id === 'partes-de-una-vela' && <EsquemaVelas />}
          {grupo.id === 'tipos-de-media-movil' && <>
            <EsquemaMedias />
            <p className="glosario-intro">En <Link href="/reto">El Reto de la Gráfica</Link> puedes practicar gratis cómo reconocer la EMA 8 y la EMA 21.</p>
          </>}
          <div className="glosario-lista">
            {grupo.terminos.map(t => <div key={t.id} className="glosario-termino">
              <h3 id={t.id}><dfn>{t.termino}</dfn></h3>
                <p>{negrilla(t.definicion)}</p>
                {t.dibujo && <EsquemaPrecio dibujo={t.dibujo} />}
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
