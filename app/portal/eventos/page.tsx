import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, FileDown, PlayCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { getSesion } from '@/lib/sesion';
import { tieneAccesoTotal } from '@/lib/acceso-total';
import { vincularPorCorreo } from '@/lib/eventos/pago';
import { tienePrioridad } from '@/lib/eventos/prioridad';
import { conciliarPagosDelAlumno } from '@/lib/pagos/conciliar';
import { fechaEvento, type Evento } from '@/lib/eventos/formato';
import { resumenesDelAlumno, type ResumenAlumno } from '@/lib/resumenes';

export const metadata: Metadata = { title: 'Eventos | Portal del Alumno' };
export const dynamic = 'force-dynamic';

export default async function EventosPage() {
  const supabase = await supabaseServidor();
  const sesion = await getSesion();
  let eventos: Evento[] = [];
  const cupo = new Map<string, boolean>();
  const inscrito = new Set<string>();
  const total = new Set<string>();
  const resumenes = new Map<string, ResumenAlumno>();
  // Moderadores (por ejemplo, Beto): moderan todas las clases, sin cupo y sin pagar.
  const moderador = sesion?.perfil?.rol === 'moderador';
  if (supabase) {
    // Red de seguridad: pagos de Stripe de este alumno que aún no quedaron como cupo (se registran ahora).
    if (sesion) await conciliarPagosDelAlumno(sesion.id, sesion.correo);
    // Todo lo que no depende de otra consulta sale a la vez: vincular cupos aprobados por correo,
    // los eventos visibles y las inscripciones de esta cuenta.
    const [, { data }, { data: mias }] = await Promise.all([
      sesion ? vincularPorCorreo(sesion.id, sesion.correo) : null,
      supabase.from('eventos_privados').select('*').eq('visible', true).order('creado_en', { ascending: false }),
      sesion ? supabase.from('inscripciones').select('evento_id, estado').eq('usuario_id', sesion.id) : Promise.resolve({ data: [] as { evento_id: string; estado: string }[] }),
    ]);
    // Clases privadas 1 a 1: cada alumno ve solo las suyas (la administración las ve en su sección).
    eventos = ((data as Evento[]) ?? []).filter(e => !e.privada || sesion?.perfil?.rol !== 'admin');
    const propias = new Set((mias ?? []).filter(m => m.estado === 'pagada' || m.estado === 'verificacion').map(m => m.evento_id as string));
    // Grupos fuera de la lista (etapa de prioridad): solo los ve su lista de espera (aunque ya haya salido de ella al recibir el correo) o quien ya tiene cupo.
    if (eventos.some(e => e.en_lista === false)) {
      const conPrioridad = new Set<string>();
      if (sesion) await Promise.all(eventos.filter(e => e.en_lista === false && e.lista_de).map(async e => {
        if (await tienePrioridad(e.id, e.lista_de!, sesion.id, sesion.correo)) conPrioridad.add(e.id);
      }));
      eventos = eventos.filter(e => e.en_lista !== false || e.privada || propias.has(e.id) || conPrioridad.has(e.id) || sesion?.perfil?.rol === 'admin' || moderador || tieneAccesoTotal(sesion?.correo));
    }
    await Promise.all(eventos.filter(e => !e.privada).map(async e => { const { data: hay } = await supabase.rpc('evento_hay_cupo', { p_evento: e.id }); cupo.set(e.id, Boolean(hay)); }));
    for (const id of propias) inscrito.add(id);
    // Acceso total: ve todas las clases (menos las privadas 1 a 1), sin contar como cupo pagado.
    if (tieneAccesoTotal(sesion?.correo)) for (const e of eventos) if (!e.privada) total.add(e.id);
    // Clases ya dadas con video o material publicado: el video y el PDF se ven y se descargan desde la tarjeta.
    if (sesion) for (const r of await resumenesDelAlumno(sesion.id, sesion.correo, moderador)) resumenes.set(r.eventoId, r);
  }

  // Los talleres ya dados van aparte, con su video resumen y su PDF a un clic (el más reciente primero).
  const hoy = new Date().toISOString().slice(0, 10);
  const fin = (e: Evento) => (e.fecha_fin && e.fecha && e.fecha_fin > e.fecha ? e.fecha_fin : e.fecha);
  const yaPaso = (e: Evento) => { const f = fin(e); return Boolean(f && f < hoy); };
  const proximos = eventos.filter(e => !yaPaso(e));
  const realizados = eventos.filter(yaPaso).sort((a, b) => (fin(b) ?? '').localeCompare(fin(a) ?? ''));

  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Eventos</span>
        </nav>
        <div className="lesson-title"><div><p className="eyebrow">Solo para alumnos</p><h1>Eventos</h1></div></div>
        <p className="lead-sm">Talleres y clases en vivo con Diana. Entra a cada evento para ver los detalles y reservar tu lugar.</p>
      </div>
    </section>

    <div className="wrap lesson-body eventos-cuerpo">
      {eventos.length === 0 && <p className="admin-vacio">Por ahora no hay eventos publicados. Te avisaremos cuando abramos el próximo.</p>}

      {proximos.length > 0 && <section aria-labelledby="proximos-titulo">
        {realizados.length > 0 && <h2 id="proximos-titulo" className="eventos-grupo">Próximos eventos</h2>}
        <ul className="eventos-lista">{proximos.map(e => <li key={e.id} className="evento-tarjeta">
          {(e.etiqueta || e.privada) && <p className="eyebrow evento-etiqueta">{e.privada ? 'Tu clase privada 1 a 1' : e.etiqueta}</p>}
          <h3>{e.titulo}</h3>
          <p className="evento-fecha"><CalendarDays size={16} aria-hidden="true" /> {fechaEvento(e)}</p>
          {e.subtitulo && <p className="evento-sub">{e.subtitulo}</p>}
          {e.resumen && <p>{e.resumen}</p>}
          <div className="evento-tarjeta-pie">
            {inscrito.has(e.id)
              ? <span className="evento-estado es-ok"><CheckCircle2 size={18} aria-hidden="true" /> {e.privada ? 'Clase confirmada' : 'Tu cupo está apartado'}</span>
              : moderador && !e.privada ? <span className="evento-estado es-ok"><ShieldCheck size={18} aria-hidden="true" /> Eres moderador de este evento</span>
              : total.has(e.id) ? <span className="evento-estado es-ok"><CheckCircle2 size={18} aria-hidden="true" /> Tienes acceso total</span>
              : e.privada ? <span className="evento-estado es-verificacion">Falta confirmar tu clase</span>
              : !e.inscripcion_abierta ? <span className="evento-estado es-cerrado">Inscripciones cerradas</span>
                : cupo.get(e.id) ? <span className="evento-estado es-disponible">Cupos disponibles</span>
                  : <span className="evento-estado es-agotado">Cupos agotados</span>}
            <Link href={`/portal/eventos/${e.slug}`} className="btn btn-green btn-sm">{e.privada ? 'Ver mi clase' : 'Ver el evento'} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </li>)}</ul>
      </section>}

      {realizados.length > 0 && <section id="realizados" aria-labelledby="realizados-titulo">
        <h2 id="realizados-titulo" className="eventos-grupo">Talleres ya realizados</h2>
        <p className="evento-nota">Si participaste, aquí tienes el video resumen y el PDF de cada taller para repasar cuando quieras.</p>
        <ul className="eventos-lista">{realizados.map(e => {
          const r = resumenes.get(e.id);
          return <li key={e.id} className={`evento-tarjeta${r ? ' evento-realizado' : ''}${r?.nuevo ? ' es-nuevo' : ''}`}>
            {r?.nuevo && <p className="evento-nuevo"><Sparkles size={14} aria-hidden="true" /> Nuevo: ya está el resumen</p>}
            {(e.etiqueta || e.privada) && <p className="eyebrow evento-etiqueta">{e.privada ? 'Tu clase privada 1 a 1' : e.etiqueta}</p>}
            <h3>{e.titulo}</h3>
            <p className="evento-fecha"><CalendarDays size={16} aria-hidden="true" /> {fechaEvento(e)}</p>
            {r ? <>
              <ul className="resumen-incluye" aria-label="Qué incluye el resumen">
                {r.videos > 0 && <li><PlayCircle size={16} aria-hidden="true" /> {r.videos > 1 ? `${r.videos} videos` : 'Video resumen'}</li>}
                {r.materiales.length > 0 && <li><FileDown size={16} aria-hidden="true" /> {r.materiales.length > 1 ? `${r.materiales.length} archivos para descargar` : 'PDF descargable'}</li>}
              </ul>
              <div className="resumen-acciones">
                {r.videos > 0 && <Link href={`/portal/eventos/${e.slug}#resumen`} className="btn btn-green btn-sm"><PlayCircle size={16} aria-hidden="true" /> Ver el video resumen</Link>}
                {r.materiales.map(m => <a key={m.id} href={`/api/material/${m.id}`} className="btn btn-outline btn-sm" download>
                  <FileDown size={18} aria-hidden="true" /> {r.materiales.length > 1 ? <>Descargar <strong>{m.titulo}</strong></> : 'Descargar el PDF'}
                </a>)}
                {!r.videos && <Link href={`/portal/eventos/${e.slug}#resumen`} className="btn btn-green btn-sm">Ver el resumen <ArrowRight size={16} aria-hidden="true" /></Link>}
              </div>
            </> : <div className="evento-tarjeta-pie">
              <span className="evento-estado es-cerrado">{inscrito.has(e.id) || total.has(e.id) || moderador ? 'El resumen estará aquí muy pronto' : 'Este taller ya se realizó'}</span>
              <Link href={`/portal/eventos/${e.slug}`} className="btn btn-outline btn-sm">Ver el evento <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>}
          </li>;
        })}</ul>
      </section>}
    </div>
  </>;
}
