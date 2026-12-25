import type { Metadata } from 'next';
import { metaPagina, SITIO } from '@/lib/seo';
import JsonLd from '@/components/JsonLd';
import Link from 'next/link';
import { ArrowRight, CalendarDays } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import { eventosPublicos, hayCupoPublico, type EventoPublico } from '@/lib/eventos/publico';
import { fechaEvento, yaRealizado } from '@/lib/eventos/formato';
import { PREGUNTAS, preguntaProximo } from '@/lib/eventos/preguntas';
import { negrilla } from '@/lib/contenido/texto';

export const metadata: Metadata = metaPagina('/eventos', 'Eventos y talleres en vivo con Diana Gamboa: fechas y cupos',
  'Talleres en vivo de Diana Gamboa para aprender a leer el mercado: mira fechas y cupos, crea tu cuenta gratis y entra a la clase desde la web, sin instalar.');
export const dynamic = 'force-dynamic';

const RESPUESTA = 'Los eventos de Diana Gamboa son clases y talleres en vivo para aprender a leer el mercado. Eliges un evento con cupos disponibles, creas tu cuenta gratuita, pagas de forma segura con Stripe y el día de la clase entras desde la web, sin instalar nada. Los cupos son limitados.';

const PASOS = [
  { nombre: 'Elige el evento', texto: 'Abre el evento que te interesa para ver de qué trata, la fecha, el horario en tu hora local y si quedan cupos.' },
  { nombre: 'Crea tu cuenta gratuita o inicia sesión', texto: 'Con «Reserva tu cupo» creas tu cuenta en el Portal del Alumno o entras con la que ya tienes.' },
  { nombre: 'Paga tu cupo de forma segura', texto: 'El pago se hace con Stripe dentro del portal. Si los cupos se agotan, puedes pedir que te avisemos cuando se libere uno.' },
  { nombre: 'Entra a la clase en vivo', texto: 'El día del evento la clase se abre dentro de la web, desde tu portal: no necesitas instalar nada.' },
];

/** Tarjeta de un evento, con su estado (cupos o «ya se realizó») y el enlace a su página. */
function tarjeta(e: EventoPublico, estado: React.ReactNode) {
  return <li key={e.id} className="evento-tarjeta">
    {e.etiqueta && <p className="eyebrow evento-etiqueta">{e.etiqueta}</p>}
    <h3>{e.titulo}</h3>
    <p className="evento-fecha"><CalendarDays size={16} aria-hidden="true" /> {fechaEvento(e)}</p>
    {e.subtitulo && <p className="evento-sub">{e.subtitulo}</p>}
    {e.resumen && <p>{e.resumen}</p>}
    <div className="evento-tarjeta-pie">
      {estado}
      <Link href={`/eventos/${e.slug}`} className="btn btn-green btn-sm">Ver el evento <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  </li>;
}

export default async function EventosPublicosPage() {
  const eventos = (await eventosPublicos()).filter(e => e.en_lista !== false);
  // Un taller que ya se dio no se anuncia como disponible: va aparte, debajo de los próximos.
  const proximos = eventos.filter(e => !yaRealizado(e));
  const realizados = eventos.filter(yaRealizado);
  const proximo = preguntaProximo(eventos);
  const cupos = await Promise.all(proximos.map(hayCupoPublico));
  const url = `${SITIO}/eventos`;
  const datos: object[] = [{
    '@context': 'https://schema.org', '@type': 'HowTo', '@id': `${url}#como-funciona`, name: '¿Cómo funcionan los eventos en vivo de Diana Gamboa?', description: RESPUESTA, url, inLanguage: 'es',
    author: { '@id': `${SITIO}/#diana` }, publisher: { '@id': `${SITIO}/#academia` },
    step: PASOS.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, name: p.nombre, text: p.texto, url: `${url}#paso-${i + 1}` })),
  }];
  if (eventos.length) datos.push({
    '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${url}#lista`, name: 'Eventos y talleres en vivo con Diana Gamboa', url,
    itemListElement: [...proximos, ...realizados].map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: e.titulo, url: `${url}/${e.slug}` })),
  });
  datos.push({
    '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#preguntas-frecuentes`, inLanguage: 'es',
    mainEntity: [proximo, ...PREGUNTAS].map(p => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
  });
  return <>
    <JsonLd datos={datos} />
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <main id="contenido" className="evento-publico">
      <section className="lesson-head">
        <div className="wrap">
          <MigasDePan migas={[{ nombre: 'Eventos', ruta: '/eventos' }]} className="migas-arriba" />
          <div className="lesson-title"><div><p className="eyebrow">En vivo con Diana</p><h1>Eventos y talleres en vivo con Diana Gamboa</h1></div></div>
          <p className="lead-sm">Clases en vivo para aprender a leer el mercado. La clase se abre dentro de la web, sin instalar nada.</p>
        </div>
      </section>
      <div className="wrap lesson-body eventos-cuerpo">
        <section aria-labelledby="proximos-titulo">
          <h2 id="proximos-titulo" className="eventos-grupo">{proximo.pregunta}</h2>
          <p className="eventos-respuesta">{negrilla(proximo.respuesta)}</p>
          {proximos.length > 0
            ? <ul className="eventos-lista">{proximos.map((e, i) => tarjeta(e, !e.inscripcion_abierta ? <span className="evento-estado es-cerrado">Inscripciones cerradas</span>
              : cupos[i] ? <span className="evento-estado es-disponible">Cupos disponibles</span>
                : <span className="evento-estado es-agotado">Cupos agotados</span>))}</ul>
            : <Link href="/registro" className="btn btn-green">Crear mi cuenta gratis <ArrowRight aria-hidden="true" /></Link>}
        </section>
        {realizados.length > 0 && <section aria-labelledby="realizados-titulo">
          <h2 id="realizados-titulo" className="eventos-grupo">Talleres ya realizados</h2>
          <ul className="eventos-lista">{realizados.map(e => tarjeta(e, <span className="evento-estado es-cerrado">Este taller ya se realizó</span>))}</ul>
        </section>}
      </div>
      <section className="reto-como evento-como" aria-labelledby="como-funciona">
        <div className="wrap">
          <h2 id="como-funciona">¿Cómo funcionan los eventos en vivo de Diana Gamboa?</h2>
          <p className="reto-como-respuesta">{RESPUESTA}</p>
          <ol className="reto-pasos">
            {PASOS.map((p, i) => <li key={p.nombre} id={`paso-${i + 1}`}><h3>{p.nombre}</h3><p>{negrilla(p.texto)}</p></li>)}
          </ol>
          <p className="reto-como-aviso">¿Tienes dudas sobre devoluciones? Consulta la <Link href="/reembolsos">política de reembolsos</Link>. Los eventos son educativos y no constituyen asesoría financiera ni recomendaciones de inversión.</p>
        </div>
      </section>
      <section className="reto-faq" id="preguntas-frecuentes" aria-labelledby="eventos-faq-titulo">
        <div className="wrap">
          <h2 id="eventos-faq-titulo">Preguntas frecuentes sobre los eventos en vivo</h2>
          <div className="faq-lista">
            {PREGUNTAS.map(p => <div key={p.pregunta} className="faq-item"><h3>{p.pregunta}</h3><p>{negrilla(p.respuesta)}</p></div>)}
          </div>
          <p className="reto-como-aviso">Respuestas de <Link href="/sobre-diana">Diana Gamboa</Link>, analista del mercado de valores y educadora. Consulta la <Link href="/reembolsos">política de reembolsos</Link> o, si aún no tienes cuenta, <Link href="/registro">créala gratis</Link>. Contenido educativo, no asesoría financiera.</p>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/eventos" />
    <SiteFooter />
  </>;
}
