import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clapperboard, Crown, Download, GraduationCap, LifeBuoy, Phone, UserRound, Users } from 'lucide-react';
import PortalGreeting from '@/components/PortalGreeting';
import DescubreNivel from '@/components/reto/DescubreNivel';
import { EnlaceDescarga } from '@/components/Rastreo';
import ListaResenas from '@/components/resenas/ListaResenas';
import { getContenido } from '@/lib/contenido';
import { Enriquecido, Parrafos , negrilla } from '@/lib/contenido/texto';
import type { Seccion } from '@/lib/contenido/predeterminado';
import { Icono } from '@/lib/iconos';
import { getSesion } from '@/lib/sesion';
import { supabaseActivo } from '@/lib/supabase/config';
import { ajustesMembresia, ajustesPrivadas } from '@/lib/ajustes';
import { esMiembro } from '@/lib/membresia';
import { tieneMentoriaPropia } from '@/lib/mentorias-servidor';
import { talleresVisibles } from '@/lib/talleres';
import { resenasAprobadas } from '@/lib/resenas';

function RouteCard({ s, i, start }: { s: Seccion; i: number; start?: string }) {
  return <li data-reveal style={{ '--i': i } as React.CSSProperties}>
    <Link href={`/portal/${s.slug}`} className="route-card">
      <div className="route-media" aria-hidden="true">
        <span className="route-num">{s.numero}</span>
        <span className="route-icon"><Icono nombre={s.icono} size={26} /></span>
        {start && <span className="route-start">{start}</span>}
      </div>
      <div className="route-body">
        <h3>{s.titulo}</h3>
        <p>{s.resumen}</p>
      </div>
      <div className="route-foot">
        <span>{s.boton}</span>
        <span className="route-go" aria-hidden="true"><ArrowUpRight size={20} /></span>
      </div>
    </Link>
  </li>;
}

export default async function PortalPage() {
  const [{ portal: p, rutas, biblioteca, formacion: f }, sesion, privadas, membresia, talleres, resenas] = await Promise.all([
    getContenido(), getSesion(), ajustesPrivadas(), ajustesMembresia(), talleresVisibles(), resenasAprobadas({ limite: 12 }),
  ]);
  const miembro = sesion ? await esMiembro(sesion.id) : false;
  const conMentoria = sesion ? await tieneMentoriaPropia(sesion.id, sesion.perfil?.correo || sesion.correo) : false;
  // «Más para ti»: solo lo que está abierto (si todavía no hay talleres o la membresía está cerrada, no se muestra).
  const extras = supabaseActivo ? [
    talleres.length > 0 && { href: '/portal/talleres', icono: Clapperboard, titulo: 'Talleres grabados', texto: 'Videos cortos con Diana sobre un tema puntual, con su PDF. Los compras una vez y quedan en tu portal.', boton: 'Ver los talleres' },
    ((privadas.activas && privadas.abiertas) || conMentoria) && { href: '/portal/clases-privadas', icono: UserRound, titulo: 'Mentorías 1:1 con Diana', texto: 'Formación individual por Zoom, diseñada según tus conocimientos y objetivos.', boton: 'Ver las mentorías' },
    (membresia.activa || miembro) && { href: '/portal/membresia', icono: Crown, titulo: membresia.nombre, texto: miembro ? 'Tu membresía está activa: material exclusivo y tus descuentos.' : 'Material exclusivo y descuentos en las clases privadas y los talleres.', boton: miembro ? 'Ver mis beneficios' : 'Conocer la membresía' },
    { href: '/portal/soporte', icono: LifeBuoy, titulo: 'Soporte', texto: '¿Algo no funciona o tienes una duda con un pago o una clase? Escríbenos y te respondemos.', boton: 'Escribir a soporte' },
  ].filter(x => x !== false) : [];
  const sinTelefono = supabaseActivo && sesion?.perfil && !sesion.perfil.telefono;
  const visibles = rutas.secciones.filter(s => s.visible);
  const series = visibles.filter(s => s.tipo === 'serie');
  const complementos = visibles.filter(s => s.tipo === 'complemento');
  const guia = biblioteca.recursos[0];

  return <>
    <section className="portal-hero" aria-labelledby="portal-title">
      <div className="portal-hero-photo" aria-hidden="true">
        <Image src={p.foto} alt="" fill priority sizes="(max-width: 860px) 100vw, 62vw" />
      </div>
      <div className="wrap portal-hero-inner">
        <div className="portal-hero-copy">
          <p className="eyebrow eyebrow-gold">{p.etiqueta}</p>
          <h1 id="portal-title"><PortalGreeting nombre={sesion?.perfil?.nombre} /></h1>
          <p className="portal-hero-welcome">{p.bienvenida}</p>
          <Parrafos texto={p.texto} />
          <a href="#ruta-title" className="btn btn-gold">{p.boton} <ArrowRight size={18} aria-hidden="true" /></a>
        </div>
      </div>
    </section>

    {sinTelefono && <div className="wrap portal-aviso-telefono">
      <p className="evento-nota"><Phone size={18} aria-hidden="true" /> <span>Agrega tu WhatsApp en <Link href="/portal/cuenta">Mi cuenta</Link> para poder avisarte de tus clases y ayudarte más rápido.</span></p>
    </div>}

    <section className="section" aria-labelledby="ruta-title">
      <div className="wrap">
        <DescubreNivel />

        <div className="section-head section-head-left" data-reveal>
          <p className="eyebrow">{p.rutaEtiqueta}</p>
          <h2 id="ruta-title">{p.rutaTitulo}</h2>
          <Parrafos texto={p.rutaTexto} />
        </div>

        {series.length > 0 && <>
          <h3 className="route-group">{p.grupoSeries}</h3>
          <ol className="route-grid route-grid-series">
            {series.map((s, i) => <RouteCard key={s.slug} s={s} i={i} start={i === 0 ? p.empiezaAqui : undefined} />)}
          </ol>
        </>}

        {complementos.length > 0 && <>
          <h3 className="route-group">{p.grupoComplementos}</h3>
          <ul className="route-grid route-grid-extra">
            {complementos.map((s, i) => <RouteCard key={s.slug} s={s} i={i} />)}
          </ul>
        </>}

        {guia && <aside className="welcome-gift" data-reveal>
          <span className="welcome-icon"><Download size={26} aria-hidden="true" /></span>
          <div><h2>{p.regaloTitulo}</h2><Parrafos texto={p.regaloTexto} /></div>
          {guia.archivo
            ? <EnlaceDescarga href={guia.archivo} recurso={guia.titulo} className="btn btn-green">{p.regaloBoton} <Download size={18} aria-hidden="true" /></EnlaceDescarga>
            : <span className="btn btn-ghost" aria-disabled="true">Próximamente</span>}
        </aside>}
      </div>
    </section>

    {extras.length > 0 && <section className="section section-cream" aria-labelledby="extras-title">
      <div className="wrap">
        <div className="section-head section-head-left" data-reveal>
          <p className="eyebrow">Más para ti</p>
          <h2 id="extras-title">Sigue aprendiendo con Diana</h2>
        </div>
        <ul className="extras-grid">{extras.map((x, i) => <li key={x.href} data-reveal style={{ '--i': i } as React.CSSProperties}>
          <Link href={x.href} className="extra-card">
            <span className="extra-icon"><x.icono size={26} aria-hidden="true" /></span>
            <h3>{x.titulo}</h3>
            <p>{negrilla(x.texto)}</p>
            <span className="extra-go">{x.boton} <ArrowRight size={18} aria-hidden="true" /></span>
          </Link>
        </li>)}</ul>
      </div>
    </section>}

    {resenas.length > 0 && <section className="section resenas-inicio" aria-label="Opiniones de los alumnos">
      <div className="wrap" data-reveal>
        <ListaResenas resenas={resenas} etiqueta="Opiniones" titulo="Lo que dicen los alumnos" id="resenas-portal" max={3}>
          <p className="resenas-mas"><Link href="/opiniones" className="btn btn-outline">Ver todas las opiniones <ArrowRight size={18} aria-hidden="true" /></Link></p>
        </ListaResenas>
      </div>
    </section>}

    {f.mostrar && <section className="section section-green" aria-labelledby="formacion-title">
      <div className="wrap">
        <div className="section-head section-head-left" data-reveal>
          <p className="eyebrow eyebrow-gold">{f.etiqueta}</p>
          <h2 id="formacion-title">{f.titulo}</h2>
          <Parrafos texto={f.texto} />
        </div>
        <div className="premium-grid">
          <article className="premium-card premium-salon" data-reveal>
            <div className="premium-content">
              <div className="premium-head">
                <span className="premium-icon"><Users size={24} aria-hidden="true" /></span>
                <span className="premium-tag">{f.salonEtiqueta}</span>
              </div>
              <h3>{f.salonTitulo}</h3>
              <Parrafos texto={f.salonResumen} />
              <Link href="/portal/salon" className="btn btn-gold">{f.salonBoton} <ArrowRight size={18} aria-hidden="true" /></Link>
            </div>
            <div className="premium-visual" aria-hidden="true">
              <Image src={f.salonFoto} alt="" fill sizes="(max-width: 800px) 50vw, 22vw" />
            </div>
          </article>
          <article className="premium-card premium-cursos" data-reveal style={{ '--i': 1 } as React.CSSProperties}>
            <div className="premium-content">
              <div className="premium-head">
                <span className="premium-icon"><GraduationCap size={24} aria-hidden="true" /></span>
                <span className="premium-tag">{f.cursosEtiqueta}</span>
              </div>
              <h3>{f.cursosTitulo}</h3>
              <Parrafos texto={f.cursosTexto} />
              {f.cursosNota && <p className="premium-note"><Enriquecido texto={f.cursosNota} /></p>}
              {f.cursosUrl
                ? <a className="btn btn-gold" href={f.cursosUrl} target="_blank" rel="noopener noreferrer">{f.cursosBoton} <ArrowRight size={18} aria-hidden="true" /></a>
                : <span className="btn btn-ghost" aria-disabled="true">Próximamente</span>}
            </div>
            <div className="premium-visual" aria-hidden="true">
              <svg viewBox="0 0 160 160"><g fill="none" strokeWidth="5" strokeLinecap="round"><path d="M40 30v100M100 15v110M70 50v95M130 40v80" /><rect x="28" y="55" width="24" height="45" rx="4" /><rect x="58" y="72" width="24" height="50" rx="4" /><rect x="88" y="35" width="24" height="55" rx="4" /><rect x="118" y="58" width="24" height="40" rx="4" /></g></svg>
            </div>
          </article>
        </div>
      </div>
    </section>}
  </>;
}
