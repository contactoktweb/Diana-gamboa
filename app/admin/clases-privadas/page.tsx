import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail, MessageCircle } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { ajustesMembresia, ajustesPrivadas } from '@/lib/ajustes';
import { zoomApiActiva } from '@/lib/zoom';
import { enlaceWhatsApp } from '@/lib/telefono';
import { fechaEvento, precioTexto, type Evento } from '@/lib/eventos/formato';
import { ESTADO_SOLICITUD, nombreZona, type EstadoSolicitud } from '@/lib/clases-privadas';
import Hora from '@/components/soporte/Hora';
import { AjustesPrivadasForm, DescartarSolicitud, ProgramarClase } from '@/components/admin/ClasesPrivadasAdmin';

export const metadata: Metadata = { title: 'Clases privadas 1 a 1 | Administración' };
export const dynamic = 'force-dynamic';

interface Solicitud { id: string; usuario_id: string; nombre: string; correo: string; telefono: string | null; tema: string; disponibilidad: string; zona: string; estado: EstadoSolicitud; evento_id: string | null; creado_en: string }
interface Clase { evento_id: string; usuario_id: string | null; correo: string; nombre: string; tema: string; duracion_min: number }

export default async function ClasesPrivadasAdminPage() {
  const admin = supabaseAdmin();
  if (!admin) return <p className="admin-vacio">Supabase no está conectado.</p>;
  const [ajustes, membresia, sol, cla] = await Promise.all([
    ajustesPrivadas(), ajustesMembresia(),
    admin.from('solicitudes_privadas').select('*').order('creado_en', { ascending: false }).limit(100),
    admin.from('clases_privadas').select('evento_id, usuario_id, correo, nombre, tema, duracion_min').order('creado_en', { ascending: false }).limit(200),
  ]);
  const sinTabla = faltaMigracion(sol.error) || faltaMigracion(cla.error);
  const solicitudes = (sol.data ?? []) as Solicitud[];
  const pendientes = solicitudes.filter(s => s.estado === 'pendiente').reverse();
  const anteriores = solicitudes.filter(s => s.estado !== 'pendiente').slice(0, 20);
  const clases = (cla.data ?? []) as Clase[];

  // Datos de cada clase: su evento, si ya está pagada y si tiene sala de Zoom.
  const ids = clases.map(c => c.evento_id);
  const [{ data: ev }, { data: pagos }, { data: salas }] = ids.length ? await Promise.all([
    admin.from('eventos_privados').select('*').in('id', ids),
    admin.from('inscripciones').select('evento_id, monto_centavos, credito_centavos').in('evento_id', ids).eq('estado', 'pagada'),
    admin.from('eventos_zoom').select('evento_id').in('evento_id', ids),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const eventos = new Map(((ev ?? []) as Evento[]).map(e => [e.id, e]));
  const pagadas = new Map((pagos ?? []).map(p => [p.evento_id as string, Number(p.monto_centavos ?? 0) + Number(p.credito_centavos ?? 0)]));
  const conSala = new Set((salas ?? []).map(s => s.evento_id as string));
  const ahora = new Date().toISOString();
  const filas = clases.filter(c => eventos.has(c.evento_id)).map(c => ({ ...c, evento: eventos.get(c.evento_id)! }));
  // Próxima: aún no empieza (o empezó hace menos de 3 horas).
  const limite = new Date(Date.now() - 3 * 3600000).toISOString();
  const esProxima = (e: Evento) => (e.hora_inicio ? e.hora_inicio >= limite : (e.fecha ?? '') >= ahora.slice(0, 10));
  const cuando = (e: Evento) => e.hora_inicio ?? e.fecha ?? '';
  const proximas = filas.filter(f => esProxima(f.evento)).sort((a, b) => cuando(a.evento).localeCompare(cuando(b.evento)));
  const pasadas = filas.filter(f => !esProxima(f.evento)).sort((a, b) => cuando(b.evento).localeCompare(cuando(a.evento))).slice(0, 30);

  const tabla = (lista: typeof filas, vacio: string) => lista.length === 0 ? <p className="admin-vacio">{vacio}</p>
    : <div className="admin-tabla-contenedor"><table className="admin-tabla">
      <thead><tr><th>Fecha</th><th>Alumno</th><th>Tema</th><th>Valor</th><th>Estado</th><th></th></tr></thead>
      <tbody>{lista.map(f => <tr key={f.evento_id}>
        <td data-titulo="Fecha">{f.evento.hora_inicio ? <Hora iso={f.evento.hora_inicio} tipo="larga" /> : fechaEvento(f.evento)}<small>{f.duracion_min} min</small></td>
        <td data-titulo="Alumno"><strong>{f.nombre || '—'}</strong><small>{f.correo}{!f.usuario_id && ' · aún sin cuenta'}</small></td>
        <td data-titulo="Tema">{f.tema ? (f.tema.length > 90 ? `${f.tema.slice(0, 90)}…` : f.tema) : '—'}</td>
        <td data-titulo="Valor">{f.evento.precio_centavos ? precioTexto(f.evento.precio_centavos) : 'Sin costo'}</td>
        <td data-titulo="Estado">
          <span className={`admin-insignia ${pagadas.has(f.evento_id) ? 'es-aprobada' : 'es-pendiente'}`}>{pagadas.has(f.evento_id) ? 'Confirmada' : 'Falta pagar'}</span>
          <small>{conSala.has(f.evento_id) ? 'Sala de Zoom lista' : 'Sin sala de Zoom'}</small></td>
        <td><Link href={`/admin/eventos/${f.evento_id}`} className="btn btn-outline btn-sm btn-mini">Gestionar</Link></td>
      </tr>)}</tbody>
    </table></div>;

  return <>
    <header className="admin-cabecera">
      <h1>Clases privadas 1 a 1</h1>
      <p>Los alumnos te piden una clase desde su portal y te llega un correo. Acuerdas la fecha con ellos (por ejemplo, por WhatsApp) y la programas aquí: les llega un correo para confirmarla y pagarla{membresia.descuento_privadas ? ` (los miembros con su ${membresia.descuento_privadas} % de descuento)` : ''}. Cada clase usa la misma sala de Zoom, recordatorios, grabación y material que los demás eventos, y solo la ven tú y ese alumno.</p>
    </header>

    {sinTabla && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}

    {!sinTabla && <>
      <section className="admin-seccion" aria-labelledby="solicitudes-titulo">
        <h2 id="solicitudes-titulo">Solicitudes por atender {pendientes.length > 0 && <small>· {pendientes.length}</small>}</h2>
        {pendientes.length === 0
          ? <p className="admin-vacio">No hay solicitudes nuevas. {ajustes.abiertas ? 'Cuando un alumno pida una clase, te llega un correo y aparece aquí.' : 'Las solicitudes están cerradas (puedes abrirlas abajo, en «Ajustes»).'}</p>
          : <ul className="privada-admin-lista">{pendientes.map(s => <li key={s.id} className="admin-panel">
            <div className="privada-admin-cabeza">
              <div>
                <strong>{s.nombre || 'Alumno'}</strong>
                <small><a href={`mailto:${s.correo}`}><Mail size={13} aria-hidden="true" /> {s.correo}</a>
                  {s.telefono && <> · <a href={enlaceWhatsApp(s.telefono)} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} aria-hidden="true" /> {s.telefono}</a></>}</small>
              </div>
              <small>Pedida el <Hora iso={s.creado_en} /></small>
            </div>
            <dl className="privada-admin-datos">
              <dt>Qué quiere trabajar</dt><dd>{s.tema}</dd>
              <dt>Cuándo puede</dt><dd>{s.disponibilidad}</dd>
              <dt>Zona horaria</dt><dd>{nombreZona(s.zona)}</dd>
            </dl>
            <details className="agregar-inscrito">
              <summary>Programar esta clase</summary>
              <ProgramarClase solicitud={{ id: s.id, nombre: s.nombre, correo: s.correo, tema: s.tema, zona: s.zona }} duracion={ajustes.duracion_min} precio={ajustes.precio_centavos} zoom={zoomApiActiva} />
            </details>
            <div className="admin-botones"><DescartarSolicitud id={s.id} /></div>
          </li>)}</ul>}
        <details className="agregar-inscrito">
          <summary>Programar una clase sin solicitud</summary>
          <p className="admin-nota">Para un alumno con quien ya acordaste la clase por otro medio.</p>
          <ProgramarClase duracion={ajustes.duracion_min} precio={ajustes.precio_centavos} zoom={zoomApiActiva} />
        </details>
      </section>

      <section className="admin-seccion" aria-labelledby="proximas-titulo">
        <h2 id="proximas-titulo">Próximas clases</h2>
        {tabla(proximas, 'No hay clases privadas programadas.')}
      </section>

      {pasadas.length > 0 && <section className="admin-seccion" aria-labelledby="pasadas-titulo">
        <h2 id="pasadas-titulo">Clases anteriores</h2>
        <p className="admin-nota">En «Gestionar» publicas la grabación de Zoom y subes el PDF para el alumno.</p>
        {tabla(pasadas, '')}
      </section>}

      {anteriores.length > 0 && <section className="admin-seccion" aria-labelledby="historial-titulo">
        <details>
          <summary><h2 id="historial-titulo" className="privada-historial-titulo">Solicitudes anteriores</h2></summary>
          <ul className="privada-solicitudes">{anteriores.map(s => <li key={s.id}>
            <span><strong>{s.nombre || s.correo}</strong><small>{s.tema.length > 120 ? `${s.tema.slice(0, 120)}…` : s.tema}</small></span>
            <span className={`admin-insignia ${s.estado === 'programada' ? 'es-aprobada' : 'es-rechazada'}`}>{ESTADO_SOLICITUD[s.estado]}</span>
          </li>)}</ul>
        </details>
      </section>}

      <section className="admin-seccion" aria-label="Ajustes">
        <AjustesPrivadasForm inicial={ajustes} />
      </section>
    </>}
  </>;
}
