import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { metaPagina, SITIO } from '@/lib/seo';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import JsonLd from '@/components/JsonLd';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import ListaResenas from '@/components/resenas/ListaResenas';
import { MAX_ADJUNTOS, MAX_MB_ADJUNTO, resenasAprobadas } from '@/lib/resenas';
import { negrilla } from '@/lib/contenido/texto';

export const metadata: Metadata = metaPagina('/opiniones', 'Opiniones sobre Diana Gamboa: reseñas reales de sus alumnos',
  'Lee las opiniones de quienes tomaron las clases en vivo, las clases privadas y los talleres de Diana Gamboa. Solo opinan alumnos que participaron, con estrellas y comentario.');
export const dynamic = 'force-dynamic';

/** Preguntas frecuentes (AEO): describen cómo funcionan de verdad las reseñas y se muestran tal cual en la página. */
const PREGUNTAS = [
  { pregunta: '¿Las opiniones sobre Diana Gamboa son reales?', respuesta: 'Sí. En esta página solo aparecen opiniones de alumnos que iniciaron sesión en la academia y participaron en la clase en vivo, la clase privada o el taller que califican. No se puede opinar de forma anónima ni sin haber tenido acceso a la clase, y cada opinión se revisa antes de publicarse.' },
  { pregunta: '¿Quién puede dejar una opinión?', respuesta: 'Puede opinar quien tomó una clase en vivo, una clase privada 1 a 1 o un taller de Diana Gamboa con su cuenta de la academia. La opinión va ligada a esa clase o taller: cada alumno deja una por clase y puede actualizarla después, caso en el que vuelve a revisarse.' },
  { pregunta: '¿Cómo dejo mi opinión de una clase o un taller?', respuesta: `Inicia sesión en el Portal del Alumno, abre la clase o el taller que tomaste y busca el formulario de opinión. Eliges de 1 a 5 estrellas, escribes tu comentario si quieres y puedes adjuntar hasta ${MAX_ADJUNTOS} fotos o PDF de máximo ${MAX_MB_ADJUNTO} MB cada uno. Cuando se aprueba, aparece en la web.` },
  { pregunta: '¿Qué datos míos se muestran al publicar la opinión?', respuesta: 'Se muestran tu primer nombre y la inicial de tu apellido, tus estrellas, tu comentario, los archivos que adjuntaste, la clase o el taller y el mes en que opinaste. No se publican tu nombre completo, tu correo ni tu teléfono, y de una clase privada no se muestra el tema: solo dice «Clase privada 1 a 1».' },
  { pregunta: '¿Las opiniones hablan de ganancias o resultados de inversión?', respuesta: 'No son una promesa de resultados. Las opiniones cuentan la experiencia de cada alumno con las clases: cómo se explica, qué aprendió y cómo le pareció la clase. La academia de Diana Gamboa es educativa, no ofrece asesoría financiera ni garantiza ganancias, y cada persona decide con su propio criterio.' },
];

/** Reseñas aprobadas de toda la academia (clases, clases 1 a 1 y talleres). */
export default async function OpinionesPage() {
  const resenas = await resenasAprobadas({ limite: 120 });
  return <>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <main id="contenido" className="evento-publico">
      <section className="lesson-head">
        <div className="wrap">
          <MigasDePan migas={[{ nombre: 'Opiniones', ruta: '/opiniones' }]} className="migas-arriba" />
          <div className="lesson-title"><div><p className="eyebrow">Opiniones</p><h1>Opiniones de los alumnos de Diana Gamboa</h1></div></div>
          <p className="lead-sm">Aquí lees lo que dicen quienes tomaron las clases en vivo, las clases privadas 1 a 1 y los talleres de <Link href="/sobre-diana">Diana Gamboa</Link>. Solo pueden opinar los alumnos que participaron, y cada opinión se revisa antes de publicarse.</p>
        </div>
      </section>
      <div className="wrap lesson-body">
        {resenas.length
          ? <ListaResenas resenas={resenas} titulo="Todas las opiniones" id="opiniones" />
          : <p className="admin-vacio">Muy pronto verás aquí las opiniones de los alumnos.</p>}
        <p className="resenas-mas"><Link href="/eventos" className="btn btn-green">Ver los próximos eventos <ArrowRight size={18} aria-hidden="true" /></Link></p>
      </div>
      <section className="reto-faq opiniones-faq" id="preguntas-frecuentes" aria-labelledby="opiniones-faq-titulo">
        <JsonLd datos={{
          '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${SITIO}/opiniones#preguntas-frecuentes`, inLanguage: 'es',
          mainEntity: PREGUNTAS.map(p => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
        }} />
        <div className="wrap">
          <h2 id="opiniones-faq-titulo">Preguntas frecuentes sobre las opiniones</h2>
          <div className="faq-lista">
            {PREGUNTAS.map(p => <div key={p.pregunta} className="faq-item"><h3>{p.pregunta}</h3><p>{negrilla(p.respuesta)}</p></div>)}
          </div>
          <p className="reto-como-aviso">Respuestas de la academia de <Link href="/sobre-diana">Diana Gamboa</Link>, analista del mercado de valores y educadora. ¿Aún no has tomado una clase? Empieza con el <Link href="/registro">registro gratuito</Link> o mide tu nivel en <Link href="/reto">El Reto de la Gráfica</Link>. Contenido educativo, no asesoría financiera.</p>
        </div>
      </section>
    </main>
    <SigueAprendiendo actual="/opiniones" />
    <SiteFooter />
  </>;
}
