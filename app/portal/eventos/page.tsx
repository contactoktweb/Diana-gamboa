import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronRight, PlayCircle } from 'lucide-react';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getSesion } from '@/lib/sesion';
import { tieneAccesoTotal } from '@/lib/acceso-total';
import { vincularPorCorreo } from '@/lib/eventos/pago';
import { fechaEvento, type Evento } from '@/lib/eventos/formato';

export const metadata: Metadata = { title: 'Eventos | Portal del Alumno' };
export const dynamic = 'force-dynamic';

export default async function EventosPage() {
  const supabase = await supabaseServidor();
  const sesion = await getSesion();
  let eventos: Evento[] = [];
  const cupo = new Map<string, boolean>();
  const inscrito = new Set<string>();
  const total = new Set<string>();
  const conResumen = new Set<string>();
  if (supabase) {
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
    // Grupos fuera de la lista (etapa de prioridad): solo los ve su lista de espera o quien ya tiene cupo.
    if (eventos.some(e => e.en_lista === false)) {
      const espera = new Set((mias ?? []).filter(m => m.estado === 'espera').map(m => m.evento_id as string));
      eventos = eventos.filter(e => e.en_lista !== false || e.privada || propias.has(e.id) || (e.lista_de && espera.has(e.lista_de)) || sesion?.perfil?.rol === 'admin' || tieneAccesoTotal(sesion?.correo));
    }
    await Promise.all(eventos.filter(e => !e.privada).map(async e => { const { data: hay } = await supabase.rpc('evento_hay_cupo', { p_evento: e.id }); cupo.set(e.id, Boolean(hay)); }));
    for (const id of propias) inscrito.add(id);
    // Acceso total: ve todas las clases (menos las privadas 1 a 1), sin contar como cupo pagado.
    if (tieneAccesoTotal(sesion?.correo)) for (const e of eventos) if (!e.privada) total.add(e.id);
    // Clases ya dadas con video o material publicado: el botón lleva directo al resumen.
    const admin = supabaseAdmin();
    const hoy = new Date().toISOString().slice(0, 10);
    const pasadas = eventos.filter(e => (inscrito.has(e.id) || total.has(e.id)) && e.fecha && (e.fecha_fin && e.fecha_fin > e.fecha ? e.fecha_fin : e.fecha) < hoy).map(e => e.id);
    if (admin && pasadas.length) {
      const [{ data: g }, { data: m }] = await Promise.all([
        admin.from('grabaciones').select('evento_id').in('evento_id', pasadas).eq('visible', true),
        admin.from('materiales').select('evento_id').in('evento_id', pasadas),
      ]);
      for (const f of [...(g ?? []), ...(m ?? [])]) conResumen.add(f.evento_id as string);
    }
  }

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

    <div className="wrap lesson-body">
      {eventos.length === 0
        ? <p className="admin-vacio">Por ahora no hay eventos publicados. Te avisaremos cuando abramos el próximo.</p>
        : <ul className="eventos-lista">{eventos.map(e => <li key={e.id} className="evento-tarjeta">
          {(e.etiqueta || e.privada) && <p className="eyebrow evento-etiqueta">{e.privada ? 'Tu clase privada 1 a 1' : e.etiqueta}</p>}
          <h2>{e.titulo}</h2>
          <p className="evento-fecha"><CalendarDays size={16} aria-hidden="true" /> {fechaEvento(e)}</p>
          {e.subtitulo && <p className="evento-sub">{e.subtitulo}</p>}
          {e.resumen && <p>{e.resumen}</p>}
          <div className="evento-tarjeta-pie">
            {inscrito.has(e.id)
              ? <span className="evento-estado es-ok"><CheckCircle2 size={18} aria-hidden="true" /> {e.privada ? 'Clase confirmada' : 'Tu cupo está apartado'}</span>
              : total.has(e.id) ? <span className="evento-estado es-ok"><CheckCircle2 size={18} aria-hidden="true" /> Tienes acceso total</span>
              : e.privada ? <span className="evento-estado es-verificacion">Falta confirmar tu clase</span>
              : !e.inscripcion_abierta ? <span className="evento-estado es-cerrado">Inscripciones cerradas</span>
                : cupo.get(e.id) ? <span className="evento-estado es-disponible">Cupos disponibles</span>
                  : <span className="evento-estado es-agotado">Cupos agotados</span>}
            {conResumen.has(e.id)
              ? <Link href={`/portal/eventos/${e.slug}#resumen`} className="btn btn-green btn-sm"><PlayCircle size={16} aria-hidden="true" /> Ver el resumen</Link>
              : <Link href={`/portal/eventos/${e.slug}`} className="btn btn-green btn-sm">{e.privada ? 'Ver mi clase' : 'Ver el evento'} <ArrowRight size={16} aria-hidden="true" /></Link>}
          </div>
        </li>)}</ul>}
    </div>
  </>;
}
