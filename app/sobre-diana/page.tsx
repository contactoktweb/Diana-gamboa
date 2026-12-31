import type { Metadata } from 'next';
import { metaPagina, SITIO } from '@/lib/seo';
import JsonLd from '@/components/JsonLd';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import { getContenido } from '@/lib/contenido';
import { Enriquecido, Parrafos } from '@/lib/contenido/texto';
import type { BloqueHistoria } from '@/lib/contenido/predeterminado';

export async function generateMetadata(): Promise<Metadata> {
  const { global } = await getContenido();
  // Search Console: la página sale para «diana gamboa» y «diana gamboa trader»; el título responde «quién es»
  // y la descripción resume en una frase qué hace y qué no promete (sin señales ni dinero fácil).
  const n = global.nombreSitio;
  return metaPagina('/sobre-diana', `${n}: quién es la analista y educadora de trading`,
    `${n} (${n} Momentum) es analista del mercado de valores y educadora: enseña a leer gráficas desde cero, sin señales ni dinero fácil.`, global.seoImagen);
}

/** Agrupa los bloques de la historia en partes, separadas por los bloques «separador». */
function partes(bloques: BloqueHistoria[]) {
  const out: BloqueHistoria[][] = [[]];
  for (const b of bloques) {
    if (b.tipo === 'separador') out.push([]);
    else out[out.length - 1].push(b);
  }
  return out.filter(p => p.length);
}

/** Texto alternativo de las fotos de la historia: si solo dice el nombre, se completa con quién es (Google Imágenes y lectores de pantalla). */
function altFoto(texto: string) {
  const t = texto.trim();
  return !t || t === 'Diana Gamboa' ? 'Diana Gamboa, analista del mercado de valores y creadora del Método Diana Gamboa' : t;
}

function Bloque({ b }: { b: BloqueHistoria }) {
  switch (b.tipo) {
    // Subtítulo de cada parte (H2): ordena la historia para buscadores, asistentes de IA y lectores de pantalla.
    case 'subtitulo': return b.texto.trim() ? <h2 className="story-subtitle"><Enriquecido texto={b.texto} /></h2> : null;
    case 'destacado': return <p className="story-pull"><Enriquecido texto={b.texto} /></p>;
    case 'grande': return <p className="story-big"><Enriquecido texto={b.texto} /></p>;
    case 'firma': return <blockquote className="signature story-signature">{b.texto}</blockquote>;
    case 'lista': return <ul className="story-pieces">{b.texto.split('\n').filter(l => l.trim()).map((l, i) => <li key={i}><Enriquecido texto={l} /></li>)}</ul>;
    case 'foto': return b.foto ? <figure className="story-photo"><Image src={b.foto} alt={altFoto(b.texto)} fill sizes="(max-width: 760px) 100vw, 720px" /></figure> : null;
    default: return <p><Enriquecido texto={b.texto} /></p>;
  }
}

export default async function SobreDianaPage() {
  const { sobre: c, global: g } = await getContenido();
  // Preguntas frecuentes (AEO): solo las que tienen pregunta y respuesta; el FAQPage repite exactamente lo visible.
  const preguntas = c.preguntasMostrar ? c.preguntas.filter(p => p.pregunta.trim() && p.respuesta.trim()) : [];
  // Datos clave (GEO): hechos cortos al inicio de la página, fáciles de citar por buscadores y asistentes de IA.
  const ficha = c.fichaMostrar ? c.ficha.filter(f => f.dato.trim() && f.valor.trim()) : [];
  const sinFormato = (t: string) => t.replace(/\*\*/g, '').replace(/\n\s*\n/g, ' ').trim();
  return <>
    <JsonLd datos={{
      '@context': 'https://schema.org', '@type': 'ProfilePage', '@id': `${SITIO}/sobre-diana#perfil`, url: `${SITIO}/sobre-diana`,
      name: `${c.etiqueta} | ${g.nombreSitio}`, description: c.intro, inLanguage: 'es',
      isPartOf: { '@id': `${SITIO}/#sitio` }, mainEntity: { '@id': `${SITIO}/#diana` },
      primaryImageOfPage: { '@type': 'ImageObject', contentUrl: new URL(c.foto, SITIO).toString(), caption: `Retrato de ${g.nombreSitio}, analista del mercado de valores y educadora` },
    }} />
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <main id="contenido">
      <section className="story-hero">
        <div className="wrap story-hero-grid">
          <div className="story-hero-copy">
            <MigasDePan migas={[{ nombre: 'Sobre Diana', ruta: '/sobre-diana' }]} className="migas-arriba" />
            <p className="eyebrow">{c.etiqueta}</p>
            <h1>{c.titulo}</h1>
            <p className="lead">{c.intro}</p>
          </div>
          <div className="story-hero-photo">
            <Image src={c.foto} alt={`Retrato de ${g.nombreSitio}, analista del mercado de valores y educadora`} fill priority sizes="(max-width: 860px) 100vw, 40vw" />
          </div>
        </div>
      </section>

      {ficha.length > 0 && <section className="wrap ficha" id="datos-clave" aria-labelledby="ficha-titulo">
        <h2 id="ficha-titulo">{c.fichaTitulo}</h2>
        <dl>
          {ficha.map((f, i) => <div key={i}><dt>{f.dato}</dt><dd><Enriquecido texto={f.valor} /></dd></div>)}
          {(g.youtube || g.instagram) && <div><dt>Canales oficiales</dt><dd>{g.youtube && <a href={g.youtube} target="_blank" rel="noopener noreferrer">YouTube {g.youtubeUsuario}</a>}{g.youtube && g.instagram && ' · '}{g.instagram && <a href={g.instagram} target="_blank" rel="noopener noreferrer">Instagram {g.instagramUsuario}</a>}</dd></div>}
        </dl>
        <p className="ficha-enlaces">Conoce sus <Link href="/eventos">talleres en vivo</Link>, lee las <Link href="/opiniones">opiniones de sus alumnos</Link>{preguntas.length > 0 && <> o mira las <a href="#preguntas-frecuentes">preguntas frecuentes sobre {g.nombreSitio}</a></>}.</p>
      </section>}

      <article className="story wrap">
        {partes(c.bloques).map((parte, i) => {
          // Una foto sola entre dos partes no lleva la línea divisoria de bloque.
          if (parte.length === 1 && parte[0].tipo === 'foto') return <Bloque key={i} b={parte[0]} />;
          return <div className="story-block" key={i}>{parte.map((b, j) => b.tipo === 'foto'
            ? <div key={j} className="story-photo-inline"><Bloque b={b} /></div>
            : <Bloque key={j} b={b} />)}</div>;
        })}
      </article>

      {preguntas.length > 0 && <section className="section faq-inicio" id="preguntas-frecuentes" aria-labelledby="faq-title">
        <JsonLd datos={{
          '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${SITIO}/sobre-diana#preguntas-frecuentes`, inLanguage: 'es',
          about: { '@id': `${SITIO}/#diana` },
          mainEntity: preguntas.map(p => ({ '@type': 'Question', name: sinFormato(p.pregunta), acceptedAnswer: { '@type': 'Answer', text: sinFormato(p.respuesta) } })),
        }} />
        <div className="wrap faq-inicio-inner">
          <div className="section-head">
            <p className="eyebrow">{c.preguntasEtiqueta}</p>
            <h2 id="faq-title">{c.preguntasTitulo}</h2>
          </div>
          <div className="faq-lista">
            {preguntas.map((p, i) => <div key={i} className="faq-item">
              <h3>{p.pregunta}</h3>
              <Parrafos texto={p.respuesta} />
            </div>)}
          </div>
          <p className="faq-firma">Canales oficiales: {g.youtube && <a href={g.youtube} target="_blank" rel="noopener noreferrer">YouTube {g.youtubeUsuario}</a>}{g.youtube && g.instagram && ' · '}{g.instagram && <a href={g.instagram} target="_blank" rel="noopener noreferrer">Instagram {g.instagramUsuario}</a>}. ¿Un término nuevo? Míralo en el <Link href="/glosario">glosario del idioma del mercado</Link>. {g.avisoEducativo}</p>
        </div>
      </section>}

      <section className="section invite" aria-labelledby="historia-cta">
        <div className="wrap invite-inner">
          <h2 id="historia-cta">{c.ctaTitulo}</h2>
          <Link href="/registro" className="btn btn-gold btn-lg">{g.botonPrincipal} <ArrowRight size={20} aria-hidden="true" /></Link>
          <p className="cta-note">{g.notaBoton}</p>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/sobre-diana" />
    <SiteFooter />
  </>;
}
