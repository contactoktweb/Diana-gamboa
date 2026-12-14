import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, Clock3, Crown, PlayCircle } from 'lucide-react';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { esMiembro } from '@/lib/membresia';
import { tieneAccesoTotal } from '@/lib/acceso-total';
import { precioTexto } from '@/lib/eventos/formato';
import { talleresVisibles } from '@/lib/talleres';
import { conciliarPagosDelAlumno } from '@/lib/pagos/conciliar';

export const metadata: Metadata = { title: 'Talleres grabados | Portal del Alumno' };
export const dynamic = 'force-dynamic';

export default async function TalleresPage() {
  const sesion = await getSesion();
  const admin = supabaseAdmin();
  // Red de seguridad: compras pagadas en Stripe que aún no quedaron registradas (se registran ahora).
  if (sesion) await conciliarPagosDelAlumno(sesion.id, sesion.correo);
  const [talleres, miembro, compras] = await Promise.all([
    talleresVisibles(),
    sesion ? esMiembro(sesion.id) : false,
    sesion && admin ? admin.from('compras_talleres').select('taller_id').eq('usuario_id', sesion.id).eq('estado', 'pagada').then(r => r.data ?? []) : [],
  ]);
  const comprados = new Set(compras.map(c => c.taller_id as string));
  const total = tieneAccesoTotal(sesion?.correo);
  const tiene = (t: (typeof talleres)[number]) => comprados.has(t.id) || total || t.acceso === 'gratis' || (t.acceso === 'miembros' && miembro);

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Talleres grabados</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow">Aprende a tu ritmo</p><h1>Talleres grabados</h1></div></div>
        <p className="lead-sm">Videos cortos con Diana sobre un tema puntual, con su PDF para repasar. Los compras una vez y quedan en tu portal para siempre.</p>
      </div>
    </section>
    <div className="wrap lesson-body">
      {talleres.length === 0
        ? <p className="admin-vacio">Muy pronto encontrarás aquí los primeros talleres grabados.</p>
        : <ul className="talleres-lista">{talleres.map(t => <li key={t.id} className="taller-tarjeta">
          <Link href={`/portal/talleres/${t.slug}`} className="taller-portada" tabIndex={-1} aria-hidden="true">
            {t.portada ? <Image src={t.portada} alt="" fill sizes="(max-width: 700px) 100vw, 380px" /> : <span className="taller-portada-vacia"><PlayCircle size={44} /></span>}
          </Link>
          <div className="taller-cuerpo">
            {t.acceso === 'miembros' && <p className="eyebrow taller-exclusivo"><Crown size={14} aria-hidden="true" /> Exclusivo para miembros</p>}
            <h2><Link href={`/portal/talleres/${t.slug}`}>{t.titulo}</Link></h2>
            {t.duracion && <p className="evento-fecha"><Clock3 size={16} aria-hidden="true" /> {t.duracion}</p>}
            {t.resumen && <p>{t.resumen}</p>}
            <div className="evento-tarjeta-pie">
              {tiene(t)
                ? <span className="evento-estado es-ok"><CheckCircle2 size={18} aria-hidden="true" /> {comprados.has(t.id) ? 'Ya lo tienes' : 'Incluido para ti'}</span>
                : <span className="taller-precio">{t.acceso === 'venta' ? precioTexto(t.precio_centavos) : t.acceso === 'miembros' ? 'Solo miembros' : 'Gratis'}</span>}
              <Link href={`/portal/talleres/${t.slug}`} className="btn btn-green btn-sm">{tiene(t) ? 'Ver el taller' : 'Ver detalles'} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
        </li>)}</ul>}
    </div>
  </>;
}
