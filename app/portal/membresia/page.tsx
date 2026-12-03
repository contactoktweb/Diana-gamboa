import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, Crown, Youtube } from 'lucide-react';
import { getSesion } from '@/lib/sesion';
import { stripeActivo } from '@/lib/stripe';
import { ajustesMembresia, periodoTexto } from '@/lib/ajustes';
import { membresiaDe, procesarSuscripcion, vigente, ORIGEN_MEMBRESIA } from '@/lib/membresia';
import { precioTexto } from '@/lib/eventos/formato';
import { talleresVisibles } from '@/lib/talleres';
import { BotonSuscribirme, GestionMembresia } from '@/components/membresia/AccionesMembresia';

export const metadata: Metadata = { title: 'Membresía | Portal del Alumno' };
export const dynamic = 'force-dynamic';

const fecha = (d: string) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d));

export default async function MembresiaPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const sesion = await getSesion();
  // Regreso desde Stripe: se activa aquí mismo por si el aviso de Stripe aún no llegó.
  let errorPago = '';
  if (sesion && q.membresia === 'ok' && q.session_id) {
    try { await procesarSuscripcion(q.session_id); } catch (e) { errorPago = (e as Error).message; }
  }
  const [ajustes, membresia, talleres] = await Promise.all([ajustesMembresia(), sesion ? membresiaDe(sesion.id) : null, talleresVisibles()]);
  const activa = vigente(membresia);
  const exclusivos = talleres.filter(t => t.acceso === 'miembros');
  const beneficios = ajustes.beneficios.split('\n').map(b => b.trim()).filter(Boolean);
  const descuentos = [
    ajustes.descuento_privadas ? `${ajustes.descuento_privadas} % de descuento en las clases privadas 1 a 1` : '',
    ajustes.descuento_talleres ? `${ajustes.descuento_talleres} % de descuento en los talleres grabados` : '',
  ].filter(Boolean);

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Membresía</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow"><Crown size={14} aria-hidden="true" /> Para los más comprometidos</p><h1>{ajustes.nombre}</h1></div></div>
        <p className="lead-sm">Material exclusivo y descuentos en las clases privadas y los talleres, mientras seas miembro.</p>
      </div>
    </section>

    <div className="wrap lesson-body evento-cuerpo">
      {q.membresia === 'ok' && activa && <p className="auth-ok" role="status"><CheckCircle2 size={18} aria-hidden="true" /> ¡Bienvenido a la membresía! Ya tienes acceso a todo.</p>}
      {errorPago && <p className="auth-error" role="alert">Tu pago está en proceso. Si en unos minutos tu membresía no aparece activa, escríbenos desde Soporte.</p>}

      {activa && membresia ? <section className="evento-acceso membresia-estado">
        <h2><CheckCircle2 size={22} aria-hidden="true" /> Tu membresía está activa</h2>
        <p>{ORIGEN_MEMBRESIA[membresia.origen]}{membresia.vence_en
          ? membresia.origen === 'stripe' && !membresia.cancelar_al_final ? ` · se renueva el ${fecha(membresia.vence_en)}` : ` · activa hasta el ${fecha(membresia.vence_en)}`
          : ' · sin fecha de vencimiento'}.</p>
        {membresia.cancelar_al_final && <p className="evento-nota">Cancelaste la renovación: no se volverá a cobrar.</p>}
        {membresia.origen === 'stripe' && <GestionMembresia cancelada={membresia.cancelar_al_final} />}
      </section>
        : <section className="membresia-oferta" aria-labelledby="oferta-titulo">
          {ajustes.activa && ajustes.precio_centavos > 0 ? <>
            <p className="evento-pago-etiqueta">Membresía</p>
            <h2 id="oferta-titulo" className="evento-pago-precio">{precioTexto(ajustes.precio_centavos)} <small>USD al {periodoTexto(ajustes.intervalo)} · cancela cuando quieras</small></h2>
            {stripeActivo ? <BotonSuscribirme texto="Hacerme miembro" /> : <p className="evento-nota">Los pagos con tarjeta se habilitan muy pronto.</p>}
            <p className="evento-nota">Pago seguro con Stripe. Se renueva sola cada {periodoTexto(ajustes.intervalo)} y la puedes cancelar desde esta página.</p>
          </> : <>
            <h2 id="oferta-titulo">La membresía abre muy pronto</h2>
            <p className="evento-nota">Te avisaremos por correo cuando esté disponible.</p>
          </>}
        </section>}

      {(beneficios.length > 0 || descuentos.length > 0) && <section className="membresia-beneficios" aria-labelledby="beneficios-titulo">
        <h2 id="beneficios-titulo">{activa ? 'Tus beneficios' : 'Lo que incluye'}</h2>
        <ul>{[...beneficios, ...descuentos].map(b => <li key={b}><CheckCircle2 size={20} aria-hidden="true" /> {b}</li>)}</ul>
      </section>}

      {exclusivos.length > 0 && <section aria-labelledby="exclusivo-titulo" className="membresia-exclusivo">
        <h2 id="exclusivo-titulo">Material exclusivo para miembros</h2>
        <ul className="clase-material">{exclusivos.map(t => <li key={t.id}>
          <Link href={`/portal/talleres/${t.slug}`} className="material-descarga">
            <Crown size={22} aria-hidden="true" />
            <span><strong>{t.titulo}</strong><small>{[t.duracion, activa ? 'Incluido' : 'Solo miembros'].filter(Boolean).join(' · ')}</small></span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>)}</ul>
      </section>}

      {ajustes.youtube_activo && !activa && <aside className="membresia-youtube">
        <h2><Youtube size={22} aria-hidden="true" /> ¿Eres miembro del canal de YouTube?</h2>
        <p>{ajustes.youtube_texto || 'Escríbenos desde Soporte con tu usuario de YouTube y activamos tus beneficios.'}</p>
        <Link href={`/portal/soporte?tema=otro&asunto=${encodeURIComponent('Soy miembro del canal de YouTube')}`} className="btn btn-outline btn-sm">Escribir a Soporte <ArrowRight size={16} aria-hidden="true" /></Link>
      </aside>}
    </div>
  </>;
}
