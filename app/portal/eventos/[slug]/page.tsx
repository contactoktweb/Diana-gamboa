import type { Metadata } from 'next';
import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, Clock3, ShieldCheck, Video, PlayCircle } from 'lucide-react';
import Inscripcion, { type EstadoUsuario } from '@/components/eventos/Inscripcion';
import ClaseTerminada from '@/components/eventos/ClaseTerminada';
import TextoEvento from '@/components/eventos/TextoEvento';
import HoraLocal from '@/components/eventos/HoraLocal';
import { Parrafos } from '@/lib/contenido/texto';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { getSesion } from '@/lib/sesion';
import { stripeActivo } from '@/lib/stripe';
import { procesarSesionPagada, vincularPorCorreo } from '@/lib/eventos/pago';
import { conciliarPagosDelAlumno } from '@/lib/pagos/conciliar';
import { salaLista } from '@/lib/eventos/sala';
import { zoomSdkActivo } from '@/lib/zoom';
import { MENSAJE_PRIORIDAD, sinPrioridad } from '@/lib/eventos/prioridad';
import { detallesSinVenta, fechaEvento, precioTexto, yaRealizado, type Evento } from '@/lib/eventos/formato';
import { precioEvento } from '@/lib/eventos/precio';
import { opcionSaldo } from '@/lib/creditos';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { tieneAccesoTotal } from '@/lib/acceso-total';
import { resenasAprobadas } from '@/lib/resenas';
import ContenidoClase, { type GrabacionAlumno, type MaterialAlumno } from '@/components/clase/ContenidoClase';
import ListaResenas from '@/components/resenas/ListaResenas';
import FormResena, { type EstadoResena } from '@/components/resenas/FormResena';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

/** El evento se busca una sola vez por visita (lo usan el título de la pestaña y la página). */
const buscarEvento = cache(async (slug: string) => {
  const supabase = await supabaseServidor();
  if (!supabase) return null;
  const { data } = await supabase.from('eventos_privados').select('*').eq('slug', slug).maybeSingle<Evento>();
  return data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const evento = await buscarEvento(slug);
  return { title: `${evento?.titulo ?? 'Evento'} | Portal del Alumno` };
}

export default async function EventoPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const q = await searchParams;
  const supabase = await supabaseServidor();
  if (!supabase) notFound();
  const [sesion, evento] = await Promise.all([getSesion(), buscarEvento(slug)]);
  // La administradora también ve los eventos ocultos (vista previa antes de publicarlos).
  const esAdmin = sesion?.perfil?.rol === 'admin';
  const esModerador = sesion?.perfil?.rol === 'moderador';
  if (!evento || (!evento.visible && !esAdmin)) notFound();

  // Regreso desde Stripe: se confirma el pago aquí mismo por si el aviso de Stripe aún no llegó.
  let errorPago = '';
  if (q.pago === 'ok' && q.session_id) {
    try { await procesarSesionPagada(q.session_id); } catch (e) { errorPago = (e as Error).message; }
  }
  // Red de seguridad: si el alumno pagó en Stripe y su cupo no quedó registrado, se registra ahora.
  if (sesion && evento.precio_centavos > 0) await conciliarPagosDelAlumno(sesion.id, sesion.correo);

  const misInscripciones = () => sesion
    ? supabase.from('inscripciones').select('estado').eq('evento_id', evento.id).eq('usuario_id', sesion.id).in('estado', ['pagada', 'verificacion', 'preinscrita', 'espera'])
    : Promise.resolve({ data: null as { estado: string }[] | null });
  // Todo lo que no depende de otra consulta sale a la vez (antes iba una detrás de otra).
  const [vinculados, primera, { data: hayCupo }, salaGuardada, sinPrio] = await Promise.all([
    // Cupos aprobados desde la administración con el correo de esta cuenta.
    sesion ? vincularPorCorreo(sesion.id, sesion.correo) : 0,
    misInscripciones(),
    evento.visible
      ? supabase.rpc('evento_hay_cupo', { p_evento: evento.id })
      // Vista previa de un evento oculto: la función de la base de datos solo cuenta eventos publicados.
      : supabase.from('inscripciones').select('id', { count: 'exact', head: true }).eq('evento_id', evento.id).in('estado', ['pagada', 'verificacion'])
        .then(r => ({ data: evento.inscripcion_abierta && (r.count ?? 0) < evento.cupos })),
    sesion ? salaLista(evento.id) : false,
    // Etapa de prioridad: solo compra la lista de espera del grupo anterior.
    sesion ? sinPrioridad(evento, sesion.id, sesion.correo, esAdmin) : false,
  ]);
  // Si se acaba de asignar un cupo por correo, se vuelve a leer el estado de esta cuenta.
  const { data: mias } = vinculados ? await misInscripciones() : primera;
  let estado: EstadoUsuario = 'ninguno';
  if (sesion) {
    const estados = (mias ?? []).map(m => m.estado as string);
    estado = estados.includes('pagada') ? 'pagada' : estados.includes('verificacion') ? 'verificacion' : estados.includes('preinscrita') ? 'preinscrita' : estados.includes('espera') ? 'espera' : 'ninguno';
  }
  const precio = evento.precio_centavos === 0 ? 'Gratis' : precioTexto(evento.precio_centavos);
  // Solo se paga dentro de la plataforma: el enlace de pago de Stripe ya no se muestra (sin Stripe, preinscripción).
  const modo = evento.precio_centavos === 0 ? 'gratis' : stripeActivo ? 'stripe' : 'preinscripcion';
  const bloqueo = sesion && estado === 'ninguno' && sinPrio ? MENSAJE_PRIORIDAD : undefined;
  const privada = Boolean(evento.privada);
  // Sesión inicial o clase de una mentoría 1:1.
  const mentoria = privada && evento.etiqueta === 'MENTORÍA 1:1';

  // Grabaciones y material (solo con cupo pagado o para el equipo), reseñas y precio con descuento o saldo a favor.
  // Si las tablas nuevas aún no existen, estas consultas responden vacío y la página sigue igual.
  const admin = supabaseAdmin();
  // Acceso total: ve todo, pero no cuenta como cupo pagado ni ocupa cupo (no en las privadas 1 a 1 de otros).
  const total = Boolean(sesion && tieneAccesoTotal(sesion.correo) && !evento.privada);
  const conContenido = estado === 'pagada' || total || esAdmin || esModerador;
  const hoy = new Date().toISOString().slice(0, 10);
  const [contenido, resenas, miResena, cobro] = await Promise.all([
    conContenido && admin ? Promise.all([
      admin.from('materiales').select('id, titulo, nombre_archivo, tamano').eq('evento_id', evento.id).order('orden').order('creado_en'),
      admin.from('grabaciones').select('id, titulo, origen, enlace, clave, inicio, duracion_min').eq('evento_id', evento.id).eq('visible', true).order('inicio', { ascending: true, nullsFirst: false }).order('creado_en'),
    ]) : null,
    resenasAprobadas({ eventoId: evento.id, limite: 12 }),
    sesion && estado === 'pagada' && admin ? admin.from('resenas').select('calificacion, texto, estado, adjuntos').eq('usuario_id', sesion.id).eq('evento_id', evento.id).maybeSingle() : null,
    sesion && modo === 'stripe' && estado !== 'pagada' && evento.precio_centavos > 0 ? precioEvento(evento, sesion.id) : null,
  ]);
  const materiales = ((contenido?.[0].data ?? []) as MaterialAlumno[]);
  const grabaciones = ((contenido?.[1].data ?? []) as GrabacionAlumno[]);
  const previa = miResena?.data ? { calificacion: Number(miResena.data.calificacion), texto: (miResena.data.texto as string) ?? '', estado: miResena.data.estado as EstadoResena, adjuntos: ((miResena.data.adjuntos as unknown[]) ?? []).length } : null;
  // La reseña se puede dejar desde el día de la clase.
  const puedeOpinar = Boolean(sesion && estado === 'pagada' && !esModerador && (!evento.fecha || evento.fecha <= hoy || grabaciones.length));
  // El descuento de miembro se aplica siempre; el saldo a favor, solo si el alumno marca «Usar mi saldo a favor».
  const notasPrecio = cobro?.descuento ? [`Precio de miembro: ${precioTexto(cobro.precio)} (${cobro.descuento} % de descuento).`] : [];

  // Clase terminada: sin precio, cupos ni compra. (Una clase privada sin pagar sí conserva su pago.)
  const terminada = yaRealizado(evento) && (!privada || estado === 'pagada');
  const detalles = terminada ? detallesSinVenta(evento.detalles) : evento.detalles;

  const inscripcion = (boton?: string) => <Inscripcion eventoId={evento.id} precio={precio} hayCupo={Boolean(hayCupo)} abierta={evento.inscripcion_abierta}
    modo={modo} estado={estado} boton={boton ?? (mentoria ? 'Realizar pago' : privada ? 'Confirmar mi clase' : undefined)} bloqueo={bloqueo}
    aPagar={cobro && cobro.precio !== cobro.base ? { texto: precioTexto(cobro.precio), centavos: cobro.precio } : undefined}
    saldo={cobro ? opcionSaldo(cobro) : undefined} notasPrecio={notasPrecio}
    etiquetaPrecio={mentoria ? 'Valor de tu sesión' : privada ? 'Valor de tu clase privada' : undefined} />;
  const conSala = (estado === 'pagada' || total) && salaGuardada;
  // Después de la clase, el video y el PDF son el «Resumen de la clase» y van primero.
  const yaPaso = Boolean(evento.fecha && (evento.fecha_fin && evento.fecha_fin > evento.fecha ? evento.fecha_fin : evento.fecha) < hoy);
  const hayResumen = conContenido && (materiales.length > 0 || grabaciones.length > 0);
  const resumen = hayResumen && <ContenidoClase materiales={materiales} grabaciones={grabaciones}
    titulo={yaPaso ? 'Resumen de la clase' : undefined}
    intro={yaPaso ? 'Repasa la clase cuando quieras: el video y el material quedan aquí, solo para quienes participaron.' : undefined} />;

  return <>
    <section className="lesson-head evento-head">
      <div className="wrap">
        {!evento.visible && <p className="admin-aviso" role="status"><strong>Vista previa:</strong> este evento está oculto y solo tú puedes verlo. Para publicarlo, en Administración → Eventos elige <strong>Publicado</strong> en <strong>¿Quién puede ver el evento?</strong>. La compra se puede probar cuando esté publicado.</p>}
        <nav className="breadcrumb" aria-label="Estás aquí">
          {privada
            ? <Link href="/portal/clases-privadas" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Mentorías 1:1</Link>
            : <Link href="/portal/eventos" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Eventos</Link>}
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">{evento.titulo}</span>
        </nav>
        <div className="lesson-title"><div>
          {(evento.etiqueta || detalles || privada) && <p className="eyebrow">{evento.etiqueta || detalles || 'Clase privada 1 a 1'}</p>}
          <h1>{evento.titulo}</h1>
        </div></div>
        {evento.subtitulo && <p className="lead-sm">{evento.subtitulo}</p>}
        <ul className="evento-datos">
          <li><CalendarDays size={18} aria-hidden="true" /> {fechaEvento(evento)}</li>
          {evento.horario && <li><Clock3 size={18} aria-hidden="true" /> {evento.horario}</li>}
          {evento.hora_inicio && <HoraLocal iso={evento.hora_inicio} />}
        </ul>
        {evento.etiqueta && detalles && <p className="evento-detalles">{detalles}</p>}
        {q.pago === 'ok' && estado === 'pagada' && <p className="auth-ok evento-aviso" role="status"><CheckCircle2 size={18} aria-hidden="true" /> ¡Gracias por tu confianza! Tu pago fue aprobado y ya tienes tu cupo. Te enviamos la confirmación por correo.</p>}
        {q.pago === 'ok' && estado !== 'pagada' && <p className="auth-ok evento-aviso" role="status">Estamos confirmando tu pago con Stripe. Si en unos minutos no aparece tu cupo, recarga esta página. {errorPago}</p>}
        {q.pago === 'cancelado' && <p className="auth-error evento-aviso" role="alert">El pago no se completó y no se te cobró nada. Puedes intentarlo de nuevo.</p>}
        {esModerador ? <p className="evento-estado es-ok"><ShieldCheck size={20} aria-hidden="true" /> Eres moderador de este evento: no necesitas inscribirte.</p>
          : terminada && estado !== 'verificacion' ? <ClaseTerminada eventoId={evento.id} hayResumen={hayResumen} esperaResumen={estado === 'pagada' || total}
            enEspera={estado === 'espera'} puedeEsperar={!privada && evento.inscripcion_abierta && !hayCupo} />
          : inscripcion()}
        {hayResumen && yaPaso && <a href="#resumen" className="btn btn-green btn-lg evento-ver-resumen"><PlayCircle size={20} aria-hidden="true" /> Ver el resumen de la clase</a>}
      </div>
    </section>

    <div className="wrap lesson-body evento-cuerpo">
      {esModerador && <section className="evento-acceso evento-moderacion" aria-label="Moderación">
        <h2><ShieldCheck size={22} aria-hidden="true" /> Moderación de la clase</h2>
        {salaGuardada ? <>
          <a href={`/api/zoom/moderar?evento=${encodeURIComponent(evento.slug)}`} target="_blank" rel="noopener noreferrer" className="btn btn-green btn-lg"><Video size={20} aria-hidden="true" /> Entrar como moderador (Zoom)</a>
          <ol className="evento-moderacion-pasos">
            <li>Se abre la clase en tu <strong>aplicación de Zoom</strong>, con tu nombre (moderador).</li>
            <li>Diana te nombra <strong>coanfitrión</strong> (Participantes → tu nombre → Más → Nombrar coanfitrión).</li>
            <li>Desde <strong>Participantes</strong> puedes silenciar, detener el video o sacar a alguien; en el <strong>chat</strong>, borrar mensajes y elegir quién puede escribir.</li>
            <li>Para cambiar lo que Diana muestra: cuando comparta su pantalla completa, pulsa <strong>Ver opciones → Solicitar control remoto</strong>. O comparte tú la pantalla desde tu computador.</li>
          </ol>
        </> : <p className="evento-sala-pronto"><Clock3 size={18} aria-hidden="true" /><span>El botón para entrar como moderador aparecerá aquí cuando la sala de la clase esté creada.</span></p>}
      </section>}

      {yaPaso && resumen}

      {(estado === 'pagada' || total) && !esModerador && (!terminada || evento.acceso) && <section className="evento-acceso" aria-label="Tu acceso">
        <h2><CheckCircle2 size={22} aria-hidden="true" /> {estado === 'pagada' ? 'Tu acceso al evento' : 'Tienes acceso total'}</h2>
        {!terminada && !conSala && <p className="evento-sala-pronto"><Clock3 size={18} aria-hidden="true" /><span>El botón <strong>Entrar a la clase</strong> aparecerá aquí cuando la sala esté disponible, antes de la hora de inicio. También te avisaremos por correo.</span></p>}
        {!terminada && conSala && <div className="evento-sala">
          <p>{zoomSdkActivo ? 'La clase se abre aquí mismo, dentro de la web. No necesitas instalar Zoom.' : 'La clase es por Zoom.'} Entra unos 10 minutos antes.</p>
          <Link href={`/portal/eventos/${evento.slug}/sala`} className="btn btn-green btn-lg"><Video size={20} aria-hidden="true" /> {mentoria ? 'Unirme a mi sesión por Zoom' : 'Entrar a la clase'}</Link>
        </div>}
        {evento.acceso && <TextoEvento texto={evento.acceso} />}
      </section>}

      {!yaPaso && resumen}

      {puedeOpinar && sesion && <section className="evento-opinion" aria-labelledby="opinion-titulo">
        <h2 id="opinion-titulo">¿Cómo te pareció la clase?</h2>
        <p className="evento-nota">Tu opinión ayuda a otros alumnos a decidirse y a Diana a mejorar cada clase.</p>
        <FormResena usuarioId={sesion.id} eventoId={evento.id} previa={previa} />
      </section>}

      <article className="evento-texto"><TextoEvento texto={evento.contenido} /></article>

      {estado !== 'pagada' && !total && !esModerador && !terminada && <section className="evento-reserva" id="pagar" aria-labelledby="reserva-titulo">
        <h2 id="reserva-titulo">{mentoria ? 'Realiza el pago de tu sesión' : privada ? 'Confirma tu clase' : 'Reserva tu cupo'}</h2>
        {evento.detalles && <p>{evento.detalles}</p>}
        {!privada && <p className="evento-nota">Inscripciones abiertas hasta llenar los cupos.</p>}
        {inscripcion()}
      </section>}

      <ListaResenas resenas={resenas} titulo="Opiniones de esta clase" mostrarClase={false} />

      {evento.aviso && <aside className="evento-riesgo" aria-label="Aviso de riesgo">
        <h2><AlertTriangle size={20} aria-hidden="true" /> Aviso de riesgo</h2>
        <Parrafos texto={evento.aviso} />
      </aside>}
    </div>
  </>;
}
