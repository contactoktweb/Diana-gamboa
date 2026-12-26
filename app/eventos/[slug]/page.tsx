import type { Metadata } from 'next';
import { metaPagina, SITIO } from '@/lib/seo';
import JsonLd from '@/components/JsonLd';
import { analizar } from '@/components/eventos/TextoEvento';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, Clock3, Lock, Video, X } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import SiteFooter from '@/components/SiteFooter';
import TextoEvento from '@/components/eventos/TextoEvento';
import HoraLocal from '@/components/eventos/HoraLocal';
import { Parrafos } from '@/lib/contenido/texto';
import { getSesion } from '@/lib/sesion';
import { tieneAccesoTotal } from '@/lib/acceso-total';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { eventosPublicos, hayCupoPublico } from '@/lib/eventos/publico';
import { detallesSinVenta, fechaEvento, yaRealizado } from '@/lib/eventos/formato';
import { preguntaRealizado } from '@/lib/eventos/preguntas';
import { vincularPorCorreo } from '@/lib/eventos/pago';
import { terminosEnTexto } from '@/lib/glosario';
import { resenasAprobadas } from '@/lib/resenas';
import ListaResenas from '@/components/resenas/ListaResenas';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [e] = await eventosPublicos(slug);
  if (!e) return { title: 'Evento | Diana Gamboa' };
  const descripcion = e.resumen || e.subtitulo;
  const meta = metaPagina(`/eventos/${e.slug}`, `${e.titulo} | Taller de Diana Gamboa`, descripcion);
  // Imagen para redes propia del evento (título, fecha y marca), generada por ./opengraph-image.tsx.
  const imagen = { url: `/eventos/${e.slug}/opengraph-image`, width: 1200, height: 630, alt: `${e.titulo} · Taller en vivo con Diana Gamboa` };
  return { ...meta, openGraph: { ...meta.openGraph, images: [imagen] }, twitter: { ...meta.twitter, images: [imagen] } };
}

/** Página pública del evento: se puede compartir y ver sin cuenta. La compra se hace dentro del portal. */
export default async function EventoPublicoPage({ params }: Props) {
  const { slug } = await params;
  const [e] = await eventosPublicos(slug);
  if (!e) notFound();
  const [sesion, hayCupo, resenas] = await Promise.all([getSesion(), hayCupoPublico(e), resenasAprobadas({ eventoId: e.id, limite: 12 })]);
  const portal = `/portal/eventos/${e.slug}`;
  let pagado = false;
  let total = false;
  let moderador = false;
  if (sesion) {
    // Cupos aprobados con el correo de esta cuenta quedan unidos a ella.
    await vincularPorCorreo(sesion.id, sesion.correo);
    const admin = supabaseAdmin();
    const { data } = admin ? await admin.from('inscripciones').select('id').eq('evento_id', e.id).eq('estado', 'pagada').eq('usuario_id', sesion.id).limit(1) : { data: null };
    pagado = Boolean(data?.length);
    // Acceso total: entra a todo sin contar como cupo pagado.
    total = !pagado && tieneAccesoTotal(sesion.correo) && !e.privada;
    // Moderadores (por ejemplo, Beto): moderan todas las clases sin inscribirse.
    moderador = !pagado && sesion.perfil?.rol === 'moderador' && !e.privada;
  }

  const realizado = yaRealizado(e);
  // Ya dado: el precio y los cupos dejan de mostrarse.
  const detalles = realizado ? detallesSinVenta(e.detalles) : e.detalles;
  const llamado = (principal = true) => {
    if (moderador) return <div className="evento-inscripcion">
      <p className="evento-estado es-ok"><CheckCircle2 size={20} aria-hidden="true" /> Eres moderador de este evento: no necesitas inscribirte.</p>
      <Link href={portal} className="btn btn-green btn-lg"><Video size={20} aria-hidden="true" /> Ir al evento en mi portal</Link>
    </div>;
    if (pagado || total) return <div className="evento-inscripcion">
      <p className="evento-estado es-ok"><CheckCircle2 size={20} aria-hidden="true" /> {pagado ? (realizado ? 'Participaste en esta clase.' : 'Ya tienes tu cupo en este evento.') : 'Tienes acceso total a este evento.'}</p>
      <Link href={portal} className="btn btn-green btn-lg"><Video size={20} aria-hidden="true" /> Ir al evento en mi portal</Link>
    </div>;
    // Ya se dio: no se ofrece como cupo por reservar. La lista de espera sigue abierta para un nuevo grupo.
    if (realizado) return <div className="evento-inscripcion">
      <p className="evento-estado es-cerrado"><CalendarDays size={20} aria-hidden="true" /> Este taller ya se realizó</p>
      <Link href="/eventos" className={`btn btn-green ${principal ? 'btn-lg' : ''}`}>Ver eventos y talleres <ArrowRight aria-hidden="true" /></Link>
      {e.inscripcion_abierta && !hayCupo && <Link href={sesion ? portal : `/registro?next=${encodeURIComponent(portal)}`} className="btn btn-outline">Avisarme si se abre un nuevo grupo</Link>}
    </div>;
    if (e.solo_lista_espera && e.lista_de && e.inscripcion_abierta && hayCupo) return <div className="evento-inscripcion">
      <p className="evento-estado es-disponible"><CheckCircle2 size={20} aria-hidden="true" /> Primero, la lista de espera</p>
      <Link href={sesion ? portal : `/ingresar?next=${encodeURIComponent(portal)}`} className={`btn btn-green ${principal ? 'btn-lg' : ''}`}>Reserva tu cupo <ArrowRight aria-hidden="true" /></Link>
      <p className="evento-nota evento-nota-texto">Por ahora este grupo está abierto solo para quienes quedaron en la lista de espera del grupo anterior. Entra con el mismo correo con el que te anotaste.</p>
    </div>;
    if (!e.inscripcion_abierta) return <p className="evento-estado es-cerrado"><Lock size={20} aria-hidden="true" /> Las inscripciones están cerradas.</p>;
    if (!hayCupo) return <div className="evento-inscripcion">
      <p className="evento-estado es-agotado"><X size={20} aria-hidden="true" /> Cupos agotados</p>
      <Link href={sesion ? portal : `/registro?next=${encodeURIComponent(portal)}`} className="btn btn-outline">Avisarme si se libera un cupo</Link>
    </div>;
    return <div className="evento-inscripcion">
      <p className="evento-estado es-disponible"><CheckCircle2 size={20} aria-hidden="true" /> Cupos disponibles</p>
      <Link href={sesion ? portal : `/registro?next=${encodeURIComponent(portal)}`} className={`btn btn-green ${principal ? 'btn-lg' : ''}`}>Reserva tu cupo <ArrowRight aria-hidden="true" /></Link>
      {!sesion && <p className="evento-nota evento-nota-texto">Primero creas tu cuenta gratuita (o <Link href={`/ingresar?next=${encodeURIComponent(portal)}`}>inicias sesión</Link>) y luego pagas de forma segura con Stripe.</p>}
    </div>;
  };

  // Datos estructurados: el evento (fechas, modalidad en línea, organizadora) y sus preguntas frecuentes.
  // Cada pregunta (### …) lleva como respuesta todo lo que viene debajo hasta el siguiente título: así la
  // respuesta del FAQPage coincide con lo que se ve en la página y empieza por la frase directa.
  const bloques = analizar(e.contenido ?? '');
  const limpiar = (t: string) => t.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  const preguntas = bloques.flatMap((b, i) => {
    if (b.tipo !== 'h3' || !limpiar(b.texto).endsWith('?')) return [];
    const partes: string[] = [];
    for (const r of bloques.slice(i + 1)) {
      if (r.tipo === 'h2' || r.tipo === 'h3') break;
      if (r.tipo === 'lista') partes.push(r.items.flatMap(it => [it.texto, ...it.sub]).map(limpiar).join('; ') + '.');
      else partes.push(limpiar(r.texto));
    }
    const texto = partes.join(' ').trim();
    return texto ? [{ '@type': 'Question', name: limpiar(b.texto), acceptedAnswer: { '@type': 'Answer', text: texto } }] : [];
  });
  const tarde = realizado && !pagado && !total ? preguntaRealizado(e) : null;
  if (tarde) preguntas.push({ '@type': 'Question', name: tarde.pregunta, acceptedAnswer: { '@type': 'Answer', text: tarde.respuesta } });
  // Palabras del taller que ya están explicadas en el glosario (enlaces internos).
  const terminos = terminosEnTexto(e.contenido ?? '');
  const urlEvento = `${SITIO}/eventos/${e.slug}`;
  // Google exige fecha de inicio en un evento: si la fecha aún no es exacta, no se marca como evento.
  const inicio = e.fecha_tipo === 'exacta' && e.fecha ? e.hora_inicio ?? e.fecha : null;
  const fin = e.fecha_tipo === 'exacta' && e.fecha ? (e.fecha_fin && e.fecha_fin > e.fecha ? e.fecha_fin : e.fecha) : null;
  const datos: object[] = [];
  if (inicio) datos.push({
    '@context': 'https://schema.org', '@type': 'EducationEvent', name: e.titulo, description: e.resumen || e.subtitulo, url: urlEvento,
    startDate: inicio, ...(fin && fin !== inicio ? { endDate: fin } : {}),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url: urlEvento }, inLanguage: 'es',
    image: [`${SITIO}/diana-borgona.webp`],
    organizer: { '@type': 'EducationalOrganization', '@id': `${SITIO}/#academia`, name: 'Academia Diana Gamboa', url: `${SITIO}/` },
    performer: { '@type': 'Person', '@id': `${SITIO}/#diana`, name: 'Diana Gamboa', url: `${SITIO}/sobre-diana` },
    // Un taller ya realizado no tiene oferta vigente.
    ...(!realizado && { offers: { '@type': 'Offer', url: urlEvento, availability: e.inscripcion_abierta && hayCupo ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut' } }),
  });
  if (preguntas.length) datos.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: preguntas });

  return <>
    <JsonLd datos={datos} />
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <main id="contenido" className="evento-publico">
      <section className="lesson-head evento-head">
        <div className="wrap">
          <MigasDePan migas={[{ nombre: 'Eventos', ruta: '/eventos' }, { nombre: e.titulo, ruta: `/eventos/${e.slug}` }]} className="migas-arriba" />
          <div className="lesson-title"><div>
            {(e.etiqueta || detalles) && <p className="eyebrow">{e.etiqueta || detalles}</p>}
            <h1>{e.titulo}</h1>
          </div></div>
          {e.subtitulo && <p className="lead-sm">{e.subtitulo}</p>}
          <ul className="evento-datos">
            <li><CalendarDays size={18} aria-hidden="true" /> {fechaEvento(e)}</li>
            {e.horario && <li><Clock3 size={18} aria-hidden="true" /> {e.horario}</li>}
            {e.hora_inicio && <HoraLocal iso={e.hora_inicio} />}
          </ul>
          {e.etiqueta && detalles && <p className="evento-detalles">{detalles}</p>}
          {llamado()}
        </div>
      </section>

      <div className="wrap lesson-body evento-cuerpo">
        <article className="evento-texto"><TextoEvento texto={e.contenido} /></article>
        {terminos.length > 0 && <section className="evento-glosario" aria-labelledby="evento-glosario-titulo">
          <h2 id="evento-glosario-titulo">Palabras de este taller, explicadas</h2>
          <p>Repasa su significado, con un ejemplo, en el <Link href="/glosario">glosario del idioma del mercado</Link>.</p>
          <div className="glosario-indice"><ul>{terminos.map(t => <li key={t.id}><Link href={`/glosario#${t.id}`} prefetch={false}>{t.termino}</Link></li>)}</ul></div>
        </section>}
        {!pagado && !total && <section className="evento-reserva" aria-labelledby="reserva-titulo">
          <h2 id="reserva-titulo">{tarde ? tarde.pregunta : 'Reserva tu cupo'}</h2>
          {tarde ? <p>{tarde.respuesta}</p> : <>
            {e.detalles && <p>{e.detalles}</p>}
            <p className="evento-nota">La clase es en vivo y se abre dentro de la web: no necesitas instalar nada.</p>
          </>}
          {llamado(false)}
        </section>}
        <ListaResenas resenas={resenas} titulo="Opiniones de quienes tomaron esta clase" mostrarClase={false} id="resenas-evento">
          <p className="resenas-mas"><Link href="/opiniones">Ver todas las opiniones de la academia <ArrowRight size={16} aria-hidden="true" /></Link></p>
        </ListaResenas>
        {e.aviso && <aside className="evento-riesgo" aria-label="Aviso de riesgo">
          <h2><AlertTriangle size={20} aria-hidden="true" /> Aviso de riesgo</h2>
          <Parrafos texto={e.aviso} />
        </aside>}
      </div>
    </main>
    <SigueAprendiendo actual={`/eventos/${e.slug}`} />
    <SiteFooter />
  </>;
}
