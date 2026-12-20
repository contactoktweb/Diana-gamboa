import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import AuthForm from '@/components/AuthForm';
import AuthLayout from '@/components/AuthLayout';
import JsonLd from '@/components/JsonLd';
import { getContenido } from '@/lib/contenido';
import { envioPropio } from '@/lib/correo/enviar';
import { metaPagina, SITIO } from '@/lib/seo';
import { negrilla } from '@/lib/contenido/texto';

const TITULO = 'Crea tu cuenta gratis y aprende a leer el mercado | Diana Gamboa';
const DESCRIPCION = 'Regístrate gratis en la academia de Diana Gamboa, sin tarjeta: clases en video desde cero, ruta de aprendizaje, biblioteca de recursos y lives para leer el mercado.';

export async function generateMetadata(): Promise<Metadata> {
  const { global: g } = await getContenido();
  return metaPagina('/registro', TITULO, DESCRIPCION, g.seoImagen);
}

/** Pasos del registro (AEO): describen el formulario tal como es. */
const PASOS = [
  { nombre: 'Completa el formulario', texto: 'Escribe tu nombre, tu correo electrónico, tu teléfono o WhatsApp con el indicativo de tu país y una contraseña de mínimo 8 caracteres.' },
  { nombre: 'Acepta los términos', texto: 'Marca que aceptas los términos y condiciones y la política de privacidad. Recibir novedades por correo es opcional.' },
  { nombre: 'Entra a tu Portal del Alumno', texto: 'Pulsa «Crear mi cuenta gratis». Si te pedimos confirmar tu correo, abre el enlace que te enviamos (revisa también spam o promociones) y entrarás a tu Portal del Alumno.' },
];

/** Preguntas frecuentes del registro (AEO): respuestas directas, coherentes con la portada y con el formulario. */
const PREGUNTAS = [
  { pregunta: '¿Qué incluye la cuenta gratuita?', respuesta: 'La cuenta gratuita de la academia de Diana Gamboa te da acceso al Portal del Alumno: clases en video desde cero organizadas en una ruta de aprendizaje, la biblioteca de recursos para practicar y los lives gratuitos de YouTube. Los eventos y formaciones de pago son opcionales y no los necesitas para empezar.' },
  { pregunta: '¿Tengo que pagar o dejar una tarjeta para registrarme?', respuesta: 'No. Crear la cuenta es gratis y el formulario no pide tarjeta ni datos de pago: solo nombre, correo, teléfono o WhatsApp y una contraseña. Solo pagas si más adelante decides reservar un taller o evento en vivo, y eso es opcional.' },
  { pregunta: '¿Para qué piden mi teléfono o WhatsApp?', respuesta: 'El teléfono se usa solo para avisarte de tus clases. Diana Gamboa no pide dinero, contraseñas ni acceso a cuentas de inversión, y no tiene grupos de Telegram ni de WhatsApp de inversiones: si alguien te escribe en su nombre pidiéndolo, no es ella.' },
];

export default async function Page() {
  const { acceso: a, global: g } = await getContenido();
  const url = `${SITIO}/registro`;
  return <AuthLayout title={a.registroTitulo} subtitle={a.registroTexto}>
    <Suspense><AuthForm mode="registro" envioPropio={envioPropio} confirmacion={{ titulo: a.confirmacionTitulo, texto: a.confirmacionTexto }} /></Suspense>
    <section className="registro-info" aria-labelledby="registro-info-titulo">
      <JsonLd datos={{
        '@context': 'https://schema.org', '@type': 'HowTo', '@id': `${url}#como-crear-cuenta`, inLanguage: 'es',
        name: `Cómo crear tu cuenta gratuita en la academia de ${g.nombreSitio}`,
        step: PASOS.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, name: p.nombre, text: p.texto, url: `${url}#paso-${i + 1}` })),
      }} />
      <JsonLd datos={{
        '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#preguntas-frecuentes`, inLanguage: 'es',
        mainEntity: PREGUNTAS.map(p => ({ '@type': 'Question', name: p.pregunta, acceptedAnswer: { '@type': 'Answer', text: p.respuesta } })),
      }} />
      <h2 id="registro-info-titulo">¿Cómo creo mi cuenta gratuita?</h2>
      <p>Crear tu cuenta en la academia de {g.nombreSitio} es gratis y toma un par de minutos: completas el formulario de esta página, aceptas los términos y entras a tu Portal del Alumno. No necesitas tarjeta ni conocimientos previos.</p>
      <ol className="registro-pasos">
        {PASOS.map((p, i) => <li key={i} id={`paso-${i + 1}`}><strong>{p.nombre}.</strong> {negrilla(p.texto)}</li>)}
      </ol>
      <div className="registro-preguntas" id="preguntas-frecuentes">
        {PREGUNTAS.map((p, i) => <div key={i}>
          <h3>{p.pregunta}</h3>
          <p>{negrilla(p.respuesta)}</p>
        </div>)}
      </div>
      <p className="registro-info-nota">¿Quieres saber más antes de registrarte? Conoce a <Link href="/sobre-diana">{g.nombreSitio}</Link>, prueba <Link href="/reto">El Reto de la Gráfica</Link> o consulta el <Link href="/glosario">glosario</Link>. {g.avisoEducativo}</p>
    </section>
  </AuthLayout>;
}
