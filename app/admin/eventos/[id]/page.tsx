import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clapperboard, MessageCircle, UserPlus, UserRound } from 'lucide-react';
import InscribirAlumno from '@/components/admin/InscribirAlumno';
import CopiarTexto from '@/components/admin/CopiarTexto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import FormEvento from '@/components/admin/FormEvento';
import SalaZoomAdmin from '@/components/admin/SalaZoomAdmin';
import LanzamientoAdmin from '@/components/admin/LanzamientoAdmin';
import { estadoAviso, LIMITE_AVISOS } from '@/lib/eventos/avisos';
import { urlDelSitio } from '@/lib/sitio';
import RecordatoriosAdmin, { type FilaRecordatorio } from '@/components/admin/RecordatoriosAdmin';
import { planRecordatorios } from '@/lib/eventos/recordatorios';
import { enlaceUnirse, partesClave, zoomApiActiva, zoomSdkActivo } from '@/lib/zoom';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { diaLargo, fechaEvento, horaEnZona, precioTexto, type EstadoInscripcion, type Evento } from '@/lib/eventos/formato';
import MaterialAdmin, { type MaterialFila } from '@/components/admin/MaterialAdmin';
import GrabacionesAdmin, { type GrabacionFila } from '@/components/admin/GrabacionesAdmin';
import { enlaceWhatsApp } from '@/lib/telefono';

export const dynamic = 'force-dynamic';

interface Fila { id: string; nombre: string; correo: string; estado: EstadoInscripcion; monto_centavos: number | null; creado_en: string; pagado_en: string | null; comprobante: string | null; telefono: string | null; correo_pago: string | null }

const fecha = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(d));
const GRUPOS: { estado: EstadoInscripcion; titulo: string; nota: string }[] = [
  { estado: 'pagada', titulo: 'Inscritos (pago aprobado)', nota: 'Tienen su cupo, ven el acceso del evento en su portal y reciben los recordatorios. El teléfono (si lo escribieron en Stripe) abre WhatsApp.' },
  { estado: 'preinscrita', titulo: 'Preinscritos', nota: 'Se preinscribieron sin pagar (Stripe aún no estaba conectado). Envíales el enlace del evento para que paguen; no tienen cupo apartado.' },
  { estado: 'espera', titulo: 'Lista de espera', nota: 'Quisieron entrar con los cupos agotados. Te sirve para decidir si abres otra fecha o amplías cupos.' },
  { estado: 'reembolsada', titulo: 'Reembolsados', nota: 'Pagaron y se les devolvió el dinero desde Stripe. Ya no tienen acceso.' },
];

export default async function EventoAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const servidor = supabaseAdmin();
  // Todas las consultas del evento salen a la vez (antes iban una detrás de otra).
  const [{ data: e }, { data }, { data: todos }, { data: sala }, { data: enviados }, { data: perfiles }] = await Promise.all([
    supabase.from('eventos_privados').select('*').eq('id', id).maybeSingle<Evento>(),
    supabase.from('inscripciones').select('id, nombre, correo, estado, monto_centavos, creado_en, pagado_en, comprobante, telefono, correo_pago').eq('evento_id', id).order('creado_en', { ascending: false }),
    supabase.from('eventos_privados').select('id, titulo, fecha_tipo, fecha, fecha_fin, fecha_periodo, fecha_mes, fecha_anio').neq('id', id).order('creado_en', { ascending: false }),
    // Sala de Zoom y correos programados (tablas de supabase/sala-y-recordatorios.sql).
    servidor ? servidor.from('eventos_zoom').select('reunion, clave').eq('evento_id', id).maybeSingle() : Promise.resolve({ data: null }),
    servidor ? servidor.from('recordatorios_enviados').select('clave, enviados, fallidos, manual, creado_en').eq('evento_id', id) : Promise.resolve({ data: null }),
    (servidor ?? supabase).from('perfiles').select('nombre, correo').order('nombre').limit(5000),
  ]);
  if (!e) notFound();
  // Material, grabaciones y (en clases 1 a 1) el alumno de la clase. Si las tablas aún no existen, responden vacío.
  const [{ data: materiales }, { data: grabaciones }, { data: clase }] = await Promise.all([
    servidor ? servidor.from('materiales').select('id, titulo, nombre_archivo, tamano').eq('evento_id', id).order('orden').order('creado_en') : Promise.resolve({ data: null }),
    servidor ? servidor.from('grabaciones').select('id, titulo, origen, enlace, inicio, duracion_min, visible').eq('evento_id', id).order('inicio', { ascending: true, nullsFirst: false }).order('creado_en') : Promise.resolve({ data: null }),
    servidor && e.privada ? servidor.from('clases_privadas').select('nombre, correo, tema, duracion_min').eq('evento_id', id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const alumnos = (perfiles ?? []).filter(p => p.correo).map(p => ({ nombre: (p.nombre as string) || (p.correo as string), correo: (p.correo as string).toLowerCase() }));
  const filas = (data as Fila[]) ?? [];
  const pagadas = filas.filter(f => f.estado === 'pagada');
  // Teléfono de la cuenta del alumno cuando no lo escribió al pagar.
  const sinTelefono = pagadas.filter(f => !f.telefono).map(f => f.correo.toLowerCase());
  if (servidor && sinTelefono.length) {
    const { data: tels } = await servidor.from('perfiles').select('correo, telefono').in('correo', sinTelefono);
    const porCorreo = new Map((tels ?? []).filter(t => t.telefono).map(t => [(t.correo as string).toLowerCase(), t.telefono as string]));
    for (const f of pagadas) if (!f.telefono) f.telefono = porCorreo.get(f.correo.toLowerCase()) ?? null;
  }
  // Enlaces temporales (1 hora) a los comprobantes, que están en un espacio privado.
  const comprobantes = new Map<string, string>();
  const conComprobante = filas.filter(f => f.comprobante && (f.estado === 'verificacion' || f.estado === 'pagada'));
  // Panel de lanzamiento solo para grupos con prioridad de lista de espera (o ya anunciados).
  const conLanzamiento = Boolean(e.lista_de || e.aviso_publico_en);
  const [firmados, [espera, general], sitio] = await Promise.all([
    servidor && conComprobante.length ? servidor.storage.from('comprobantes').createSignedUrls(conComprobante.map(f => f.comprobante!), 3600).then(r => r.data) : null,
    conLanzamiento ? Promise.all([estadoAviso(e, 'lista_espera'), estadoAviso(e, 'nuevo_grupo')]) : [null, null],
    urlDelSitio(),
  ]);
  (firmados ?? []).forEach((x, k) => { if (x.signedUrl) comprobantes.set(conComprobante[k].id, x.signedUrl); });
  const otros = (todos ?? []).map(o => ({ id: o.id as string, titulo: o.titulo as string, fecha: fechaEvento(o as Evento) }));
  const total = pagadas.reduce((s, f) => s + (f.monto_centavos ?? 0), 0);
  // Evento gratis: sin ingresos ni pagos pendientes.
  const gratis = e.precio_centavos === 0;

  const listaNombre = e.lista_de ? otros.find(o => o.id === e.lista_de) : null;
  const ahora = Date.now();
  const recordatorios: FilaRecordatorio[] = planRecordatorios(e).map(r => {
    const hecho = enviados?.find(x => x.clave === r.clave);
    return {
      clave: r.clave, titulo: r.titulo, automatico: Boolean(r.envio),
      cuando: r.envio ? `${diaLargo(r.envio)}, 8:00 a. m. (Nueva York)` : 'Manual',
      vencido: Boolean(r.limite && ahora >= Date.parse(r.limite)),
      enviado: hecho && (hecho.enviados || hecho.fallidos) ? { fecha: fecha(hecho.creado_en as string), enviados: hecho.enviados as number, fallidos: hecho.fallidos as number, manual: Boolean(hecho.manual) } : null,
    };
  });

  return <>
    <p><Link href="/admin/eventos" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Eventos</Link></p>
    <header className="admin-cabecera"><h1>{e.titulo}</h1>
      {e.privada && <p className="admin-etiqueta-privada"><UserRound size={16} aria-hidden="true" /> Clase privada 1 a 1 · no aparece en la lista de eventos</p>}
      <div className="enlace-compartir">
        <span>Enlace para compartir:</span>
        <a href={`${sitio}/portal/eventos/${e.slug}`} target="_blank" rel="noopener noreferrer"><strong>{`${sitio}/portal/eventos/${e.slug}`}</strong></a>
        <CopiarTexto texto={`${sitio}/portal/eventos/${e.slug}`} etiqueta="Copiar enlace" pequeno />
        {e.visible && <CopiarTexto texto={`${sitio}/eventos/${e.slug}`} etiqueta="Copiar página pública (sin cuenta)" pequeno />}
      </div>
    </header>

    <section className="cifras" aria-label="Cifras del evento">
      <div className="cifra"><span>{gratis ? 'Inscritos' : 'Cupos pagados'}</span><strong>{pagadas.length} de {e.cupos}</strong><small>{e.cupos - pagadas.length > 0 ? `${e.cupos - pagadas.length} disponibles` : 'Cupos agotados'}</small></div>
      {!gratis && <div className="cifra"><span>Ingresos</span><strong>{precioTexto(total)}</strong><small>Antes de la comisión de Stripe</small></div>}
      {!gratis && <div className="cifra"><span>Preinscritos</span><strong>{filas.filter(f => f.estado === 'preinscrita').length}</strong><small>Sin pagar</small></div>}
      <div className="cifra"><span>Lista de espera</span><strong>{filas.filter(f => f.estado === 'espera').length}</strong><small>Con cupos agotados</small></div>
    </section>

    {e.privada && <section className="admin-panel clase-privada-alumno">
      <h2>Alumno de la clase</h2>
      {clase ? <>
        <p><strong>{(clase.nombre as string) || (clase.correo as string)}</strong> · <a href={`mailto:${clase.correo}`}>{clase.correo as string}</a>
          {pagadas[0]?.telefono && <> · <a href={enlaceWhatsApp(pagadas[0].telefono)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} aria-hidden="true" /> WhatsApp</a></>}</p>
        {clase.tema && <p className="admin-nota">Tema: {clase.tema as string}</p>}
        <p className="admin-nota">{pagadas.length ? 'Ya tiene su cupo confirmado: ve la sala de Zoom, el material y la grabación en su portal.' : 'Todavía no ha confirmado ni pagado su clase. Envíale el enlace de arriba (solo él o ella puede abrirlo con su cuenta).'}</p>
      </> : <p className="admin-nota">No se encontró el alumno de esta clase (revisa que el script de Supabase esté ejecutado).</p>}
    </section>}

    {conLanzamiento && espera && general && <LanzamientoAdmin eventoId={e.id} enlace={`${sitio}/portal/eventos/${e.slug}`} prioridad={Boolean(e.solo_lista_espera && e.lista_de)}
      listaNombre={listaNombre ? `${listaNombre.titulo} · ${listaNombre.fecha}` : ''} espera={espera} general={general} abierto={Boolean(e.aviso_publico_en)} limite={LIMITE_AVISOS} />}
    <SalaZoomAdmin eventoId={e.id} slug={e.slug} sala={sala ? { reunion: sala.reunion as string, clave: partesClave(sala.clave as string).codigo } : null}
      enlace={sala ? enlaceUnirse(sala.reunion as string, sala.clave as string) : ''} sdkActivo={zoomSdkActivo} apiActiva={zoomApiActiva} />
    <RecordatoriosAdmin eventoId={e.id} filas={recordatorios} activos={e.recordatorios !== false} cron={Boolean(process.env.CRON_SECRET)} inscritos={new Set(pagadas.map(f => f.correo.toLowerCase())).size} />

    <section className="admin-panel" aria-labelledby="contenido-clase">
      <h2 id="contenido-clase"><Clapperboard size={20} aria-hidden="true" /> Grabación y material de la clase</h2>
      <h3>Grabaciones</h3>
      <GrabacionesAdmin eventoId={e.id} grabaciones={(grabaciones ?? []) as GrabacionFila[]} zoomApi={zoomApiActiva} conSala={Boolean(sala)}
        inscritos={new Set(pagadas.map(f => f.correo.toLowerCase())).size} hayMaterial={Boolean(materiales?.length)} />
      <h3>PDF y archivos descargables</h3>
      <MaterialAdmin eventoId={e.id} materiales={(materiales ?? []) as MaterialFila[]} />
    </section>

    {GRUPOS.map(g => {
      const lista = filas.filter(f => f.estado === g.estado);
      if (!lista.length && g.estado !== 'pagada') return null;
      return <section className="admin-panel" key={g.estado}>
        <h2>{gratis && g.estado === 'pagada' ? 'Inscritos' : g.titulo} ({lista.length})</h2>
        <p className="admin-nota">{gratis && g.estado === 'pagada' ? 'Tienen su cupo, ven el acceso del evento en su portal y reciben los recordatorios.' : g.nota}</p>
        {g.estado === 'pagada' && <details className="agregar-inscrito">
          <summary><UserPlus size={16} aria-hidden="true" /> Agregar inscrito</summary>
          <p className="admin-nota">Busca al alumno por nombre o correo (o escribe un correo nuevo). Queda con su cupo en este evento, ve el acceso en su portal y recibe los recordatorios. Úsalo si hubo un error con un pago o si alguien pagó por fuera de la web.</p>
          <InscribirAlumno eventoId={e.id} alumnos={alumnos} />
        </details>}
        {lista.length === 0 ? <p className="admin-vacio">Todavía nadie.</p> : <>
          <div className="admin-tabla-contenedor"><table className="admin-tabla">
            <thead><tr><th>Nombre</th><th>Correo</th>{g.estado === 'pagada' && <th>Teléfono</th>}<th>Fecha (hora del Este)</th>{g.estado === 'pagada' && !gratis && <th>Pago</th>}</tr></thead>
            <tbody>{lista.map(f => <tr key={f.id}>
              <td data-titulo="Nombre"><strong>{f.nombre || '—'}</strong></td>
              <td data-titulo="Correo"><a href={`mailto:${f.correo}`}>{f.correo}</a>
                {f.correo_pago && <small className="correo-pago">Pagó en Stripe con: <strong>{f.correo_pago}</strong></small>}</td>
              {g.estado === 'pagada' && <td data-titulo="Teléfono">{f.telefono
                ? <a href={`https://wa.me/${f.telefono.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">{f.telefono}</a>
                : <span className="admin-tenue">—</span>}</td>}
              <td data-titulo="Fecha">{fecha(f.pagado_en ?? f.creado_en)}</td>
              {g.estado === 'pagada' && !gratis && <td data-titulo="Pago">{precioTexto(f.monto_centavos ?? 0)}{comprobantes.has(f.id) && <small><a href={comprobantes.get(f.id)} target="_blank" rel="noopener noreferrer">Ver comprobante</a></small>}</td>}
            </tr>)}</tbody>
          </table></div>
          <div className="admin-botones"><CopiarTexto texto={lista.map(f => f.correo).join(', ')} etiqueta="Copiar todos los correos" /></div>
        </>}
      </section>;
    })}

    <FormEvento otros={otros} inicial={{ ...e, precio: (e.precio_centavos / 100).toFixed(2), zona: 'America/New_York', hora_local: e.hora_inicio ? horaEnZona(e.hora_inicio, 'America/New_York') : '' }} />
  </>;
}
