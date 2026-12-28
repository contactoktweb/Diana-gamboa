import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Mail, MessageCircle } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { ajustesMembresia, ajustesPrivadas } from '@/lib/ajustes';
import { zoomApiActiva } from '@/lib/zoom';
import { enlaceWhatsApp } from '@/lib/telefono';
import { fechaEvento, precioTexto, type Evento } from '@/lib/eventos/formato';
import { ETAPA_ADMIN, esActiva, type Etapa } from '@/lib/mentorias';
import Hora from '@/components/soporte/Hora';
import { AjustesPrivadasForm, InterruptorMentorias, ProgramarClase } from '@/components/admin/ClasesPrivadasAdmin';
import { negrilla } from '@/lib/contenido/texto';

export const metadata: Metadata = { title: 'Mentorías 1:1 | Administración' };
export const dynamic = 'force-dynamic';

interface Solicitud { id: string; usuario_id: string; nombre: string; correo: string; telefono: string | null; tema: string; objetivo?: string; estado: string; etapa?: Etapa; cuestionario_completo?: boolean; info_respuesta?: string; otro_horario?: string; creado_en: string; actualizado_en: string }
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
  const solicitudes = ((sol.data ?? []) as Solicitud[]);
  // Antes de ejecutar supabase/mentorias.sql no existe «etapa».
  const sinMentorias = solicitudes.length > 0 && solicitudes[0].etapa === undefined;
  const etapa = (x: Solicitud): Etapa => x.etapa ?? (x.estado === 'pendiente' ? 'recibida' : x.estado === 'descartada' ? 'cerrada' : 'finalizada');
  const activas = solicitudes.filter(x => esActiva(etapa(x)));
  const anteriores = solicitudes.filter(x => !esActiva(etapa(x))).slice(0, 30);
  const GRUPOS: { titulo: string; etapas: Etapa[]; vacio?: string }[] = [
    { titulo: 'Por evaluar', etapas: ['recibida', 'evaluacion'], vacio: !ajustes.activas ? 'No hay solicitudes nuevas. Las mentorías están apagadas para los alumnos.' : ajustes.abiertas ? 'No hay solicitudes nuevas. Cuando un alumno envíe el cuestionario, te llega un correo y aparece aquí.' : 'Las solicitudes están cerradas (puedes abrirlas abajo, en «Ajustes»).' },
    { titulo: 'Esperando información del alumno', etapas: ['informacion'] },
    { titulo: 'Sesión inicial', etapas: ['aprobada'] },
    { titulo: 'Propuesta enviada', etapas: ['propuesta'] },
    { titulo: 'Mentorías contratadas', etapas: ['contratada'] },
  ];
  const fila = (x: Solicitud) => <li key={x.id} className="admin-panel mentoria-admin-fila">
    <div className="privada-admin-cabeza">
      <div>
        <strong>{x.nombre || 'Alumno'}</strong>
        <small><a href={`mailto:${x.correo}`}><Mail size={13} aria-hidden="true" /> {x.correo}</a>
          {x.telefono && <> · <a href={enlaceWhatsApp(x.telefono)} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} aria-hidden="true" /> {x.telefono}</a></>}</small>
        <small>Recibida el <Hora iso={x.creado_en} />{x.cuestionario_completo === false && etapa(x) !== 'cerrada' ? ' · aún no responde el cuestionario nuevo' : ''}
          {etapa(x) === 'evaluacion' && x.info_respuesta ? ' · respondió tu pregunta' : ''}{etapa(x) === 'aprobada' && x.otro_horario ? ' · pide otro horario' : ''}</small>
      </div>
      <span className="mentoria-admin-acciones">
        <span className={`admin-insignia ${etapa(x) === 'cerrada' ? 'es-rechazada' : etapa(x) === 'recibida' ? 'es-pendiente' : 'es-aprobada'}`}>{ETAPA_ADMIN[etapa(x)]}</span>
        <Link href={`/admin/clases-privadas/${x.id}`} className="btn btn-green btn-sm">Gestionar mentoría <ArrowRight size={16} aria-hidden="true" /></Link>
      </span>
    </div>
  </li>;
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

  const tabla = (lista: typeof filas, vacio: string) => lista.length === 0 ? <p className="admin-vacio">{negrilla(vacio)}</p>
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
      <h1>Mentorías 1:1</h1>
      <p>Los alumnos envían el cuestionario desde su portal y te llega un correo. En <strong>Gestionar mentoría</strong> ves sus respuestas y decides: aprobar y programar la sesión inicial, pedir más información o cerrar la solicitud. Después envías la propuesta y programas las clases. Cada clase usa la misma sala de Zoom, recordatorios, grabación y material que los demás eventos, y solo la ven tú y ese alumno{membresia.descuento_privadas ? ` (los miembros pagan la sesión inicial con su ${membresia.descuento_privadas} % de descuento)` : ''}.</p>
    </header>

    {sinTabla && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}
    {sinMentorias && <p className="auth-error" role="alert">Falta ejecutar el archivo supabase/mentorias.sql en Supabase (SQL Editor → pegar → Run). Hasta entonces no se pueden gestionar las mentorías.</p>}

    <InterruptorMentorias activas={ajustes.activas} abiertas={ajustes.abiertas} />

    {!sinTabla && <>
      {GRUPOS.map(g => {
        const lista = activas.filter(x => g.etapas.includes(etapa(x)));
        if (!lista.length && !g.vacio) return null;
        return <section key={g.titulo} className="admin-seccion" aria-label={g.titulo}>
          <h2>{g.titulo} {lista.length > 0 && <small>· {lista.length}</small>}</h2>
          {lista.length ? <ul className="privada-admin-lista">{lista.map(fila)}</ul> : <p className="admin-vacio">{negrilla(g.vacio)}</p>}
        </section>;
      })}

      <section className="admin-seccion" aria-label="Clase sin solicitud">
        <details className="agregar-inscrito">
          <summary>Programar una clase privada sin solicitud</summary>
          <p className="admin-nota">Para un alumno con quien ya acordaste una clase suelta por otro medio.</p>
          <ProgramarClase duracion={ajustes.duracion_min} precio={ajustes.precio_centavos} zoom={zoomApiActiva} />
        </details>
      </section>

      <section className="admin-seccion" aria-labelledby="proximas-titulo">
        <h2 id="proximas-titulo">Próximas clases</h2>
        {tabla(proximas, 'No hay clases programadas.')}
      </section>

      {pasadas.length > 0 && <section className="admin-seccion" aria-labelledby="pasadas-titulo">
        <h2 id="pasadas-titulo">Clases anteriores</h2>
        <p className="admin-nota">En <strong>Gestionar</strong> publicas la grabación de Zoom y subes el PDF para el alumno.</p>
        {tabla(pasadas, '')}
      </section>}

      {anteriores.length > 0 && <section className="admin-seccion" aria-labelledby="historial-titulo">
        <details>
          <summary><h2 id="historial-titulo" className="privada-historial-titulo">Solicitudes cerradas y finalizadas</h2></summary>
          <ul className="privada-admin-lista">{anteriores.map(fila)}</ul>
        </details>
      </section>}

      <section className="admin-seccion" aria-label="Ajustes">
        <AjustesPrivadasForm inicial={ajustes} />
      </section>
    </>}
  </>;
}
