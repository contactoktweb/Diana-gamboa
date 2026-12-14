import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, Clock3, Crown, EyeOff } from 'lucide-react';
import TextoEvento from '@/components/eventos/TextoEvento';
import ReproductorVideo from '@/components/clase/ReproductorVideo';
import ContenidoClase, { type MaterialAlumno } from '@/components/clase/ContenidoClase';
import ComprarTaller from '@/components/talleres/ComprarTaller';
import FormResena, { type EstadoResena } from '@/components/resenas/FormResena';
import ListaResenas from '@/components/resenas/ListaResenas';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { accesoTaller } from '@/lib/acceso';
import { precioTexto } from '@/lib/eventos/formato';
import { stripeActivo } from '@/lib/stripe';
import { precioTaller, procesarCompraTaller, tallerPorSlug } from '@/lib/talleres';
import { conciliarPagosDelAlumno } from '@/lib/pagos/conciliar';
import { opcionSaldo } from '@/lib/creditos';
import { resenasAprobadas } from '@/lib/resenas';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const t = await tallerPorSlug(slug);
  return { title: `${t?.titulo ?? 'Taller'} | Portal del Alumno` };
}

export default async function TallerPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const q = await searchParams;
  const [sesion, taller] = await Promise.all([getSesion(), tallerPorSlug(slug)]);
  const esAdmin = sesion?.perfil?.rol === 'admin';
  if (!taller || (!taller.visible && !esAdmin)) notFound();

  // Regreso desde Stripe: se confirma la compra aquí mismo por si el aviso de Stripe aún no llegó.
  let errorPago = '';
  if (q.pago === 'ok' && q.session_id) {
    try { await procesarCompraTaller(q.session_id); } catch (e) { errorPago = (e as Error).message; }
  }
  // Red de seguridad: si el alumno pagó en Stripe y la compra no quedó registrada, se registra ahora.
  if (sesion && taller.acceso === 'venta') await conciliarPagosDelAlumno(sesion.id, sesion.correo);

  const admin = supabaseAdmin();
  const { acceso, comprado, miembro } = await accesoTaller(taller, sesion);
  const [materiales, resenas, miResena, cobro] = await Promise.all([
    acceso && admin ? admin.from('materiales').select('id, titulo, nombre_archivo, tamano').eq('taller_id', taller.id).order('orden').order('creado_en').then(r => (r.data ?? []) as MaterialAlumno[]) : [],
    resenasAprobadas({ tallerId: taller.id, limite: 12 }),
    acceso && sesion && admin ? admin.from('resenas').select('calificacion, texto, estado, adjuntos').eq('usuario_id', sesion.id).eq('taller_id', taller.id).maybeSingle() : null,
    !acceso && sesion && taller.acceso === 'venta' ? precioTaller(taller, sesion.id) : null,
  ]);
  const previa = miResena?.data ? { calificacion: Number(miResena.data.calificacion), texto: (miResena.data.texto as string) ?? '', estado: miResena.data.estado as EstadoResena, adjuntos: ((miResena.data.adjuntos as unknown[]) ?? []).length } : null;
  // El descuento de miembro se aplica siempre; el saldo a favor, solo si el alumno marca «Usar mi saldo a favor».
  const notas = cobro?.descuento ? [`Precio de miembro: ${precioTexto(cobro.precio)} (${cobro.descuento} % de descuento).`] : [];
  const conVideo = Boolean(taller.video_ruta || taller.video_url);

  return <>
    <section className="lesson-head evento-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal/talleres" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Talleres grabados</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">{taller.titulo}</span>
        </nav>
        <div className="lesson-title"><div>
          <p className="eyebrow">{taller.acceso === 'miembros' ? <><Crown size={14} aria-hidden="true" /> Exclusivo para miembros</> : 'Taller grabado'}</p>
          <h1>{taller.titulo}</h1>
        </div></div>
        {taller.resumen && <p className="lead-sm">{taller.resumen}</p>}
        <ul className="evento-datos">
          {taller.duracion && <li><Clock3 size={18} aria-hidden="true" /> {taller.duracion}</li>}
          {acceso && <li><CheckCircle2 size={18} aria-hidden="true" /> {esAdmin && !comprado ? 'Vista de administración' : comprado ? 'Ya lo tienes' : taller.acceso === 'miembros' ? 'Incluido en tu membresía' : 'Gratis para alumnos'}</li>}
        </ul>
        {!taller.visible && <p className="evento-aviso evento-estado es-cerrado"><EyeOff size={18} aria-hidden="true" /> Oculto: solo tú lo ves (vista previa)</p>}
      </div>
    </section>

    <div className="wrap lesson-body evento-cuerpo">
      {errorPago && <p className="auth-error" role="alert"><AlertTriangle size={18} aria-hidden="true" /> Tu pago está en proceso. Si en unos minutos no ves el taller, escríbenos desde Soporte. ({errorPago})</p>}

      {acceso ? <>
        <section className="taller-video" aria-label="Video del taller">
          {conVideo
            ? <ReproductorVideo src={taller.video_ruta ? `/api/taller/${taller.id}/video` : undefined} enlace={taller.video_ruta ? undefined : taller.video_url} titulo={taller.titulo} detalle={taller.duracion} />
            : <p className="admin-vacio">El video de este taller estará disponible muy pronto.</p>}
        </section>
        <ContenidoClase materiales={materiales} grabaciones={[]} titulo="Material del taller" />
        {sesion && !esAdmin && <section className="evento-opinion" aria-labelledby="opinion-titulo">
          <h2 id="opinion-titulo">¿Qué te pareció el taller?</h2>
          <p className="evento-nota">Tu opinión ayuda a otros alumnos a decidirse.</p>
          <FormResena usuarioId={sesion.id} tallerId={taller.id} previa={previa} />
        </section>}
        <article className="evento-texto"><TextoEvento texto={taller.contenido} /></article>
      </> : <>
        {taller.portada && <div className="taller-portada-grande"><Image src={taller.portada} alt={`Portada del taller ${taller.titulo}`} fill sizes="(max-width: 860px) 100vw, 820px" priority /></div>}
        <article className="evento-texto"><TextoEvento texto={taller.contenido} /></article>
        <section className="evento-reserva" aria-labelledby="comprar-titulo">
          <h2 id="comprar-titulo">{taller.acceso === 'miembros' ? 'Exclusivo para miembros' : 'Obtén el taller'}</h2>
          {taller.acceso === 'miembros'
            ? <>
              <p>Este taller es parte del material exclusivo de la membresía{miembro ? '' : '. Hazte miembro para verlo junto con el resto del contenido exclusivo y tus descuentos.'}</p>
              <Link href="/portal/membresia" className="btn btn-green"><Crown size={18} aria-hidden="true" /> Conocer la membresía <ArrowRight size={18} aria-hidden="true" /></Link>
            </>
            // Sin pago con tarjeta, solo se puede obtener si el saldo a favor (o el descuento) lo cubre todo.
            : cobro && (stripeActivo || cobro.aPagar === 0)
              ? <ComprarTaller tallerId={taller.id} precio={precioTexto(taller.precio_centavos)} aPagar={{ texto: precioTexto(cobro.precio), centavos: cobro.precio }}
                notas={notas} saldo={opcionSaldo(cobro)} tarjeta={stripeActivo} />
              : <p className="evento-nota">La compra de talleres se habilita muy pronto. Si quieres este taller, escríbenos desde <Link href="/portal/soporte">Soporte</Link>.</p>}
        </section>
      </>}

      <ListaResenas resenas={resenas} titulo="Opiniones de este taller" mostrarClase={false} id="resenas-taller" />
    </div>
  </>;
}
