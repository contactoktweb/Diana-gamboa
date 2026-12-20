import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink, FileText } from 'lucide-react';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import type { Adjunto } from '@/lib/resenas';
import Estrellas from '@/components/resenas/Estrellas';
import ModerarResena from '@/components/admin/ModerarResena';

export const metadata: Metadata = { title: 'Reseñas | Administración' };
export const dynamic = 'force-dynamic';

type Estado = 'pendiente' | 'aprobada' | 'rechazada';
const PESTANAS: { estado: Estado; texto: string; vacio: string }[] = [
  { estado: 'pendiente', texto: 'Por revisar', vacio: 'No hay reseñas por revisar. Cuando un alumno deje una, te llega un correo y aparece aquí.' },
  { estado: 'aprobada', texto: 'Publicadas', vacio: 'Todavía no has aprobado ninguna reseña.' },
  { estado: 'rechazada', texto: 'Rechazadas', vacio: 'No hay reseñas rechazadas.' },
];
const ETIQUETA: Record<Estado, string> = { pendiente: 'Por revisar', aprobada: 'Publicada', rechazada: 'Rechazada' };

interface Fila { id: string; usuario_id: string | null; evento_id: string | null; taller_id: string | null; nombre: string; calificacion: number; texto: string; adjuntos: Adjunto[]; estado: Estado; creado_en: string; revisado_en: string | null }

const fecha = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' }).format(new Date(d));

export default async function ResenasAdminPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const q = await searchParams;
  const estado: Estado = PESTANAS.some(p => p.estado === q.estado) ? (q.estado as Estado) : 'pendiente';
  const admin = supabaseAdmin();
  if (!admin) return <p className="admin-vacio">Supabase no está conectado.</p>;

  const [lista, ...conteos] = await Promise.all([
    admin.from('resenas').select('*').eq('estado', estado).order('creado_en', { ascending: false }).limit(200),
    ...PESTANAS.map(p => admin.from('resenas').select('id', { count: 'exact', head: true }).eq('estado', p.estado)),
  ]);
  const sinTabla = faltaMigracion(lista.error);
  const filas = (lista.data ?? []) as Fila[];

  // Datos de cada reseña: correo del alumno, clase o taller, y enlaces temporales (1 hora) a los adjuntos.
  const usuarios = [...new Set(filas.map(f => f.usuario_id).filter(Boolean))] as string[];
  const eventos = [...new Set(filas.map(f => f.evento_id).filter(Boolean))] as string[];
  const talleres = [...new Set(filas.map(f => f.taller_id).filter(Boolean))] as string[];
  const rutas = filas.flatMap(f => (f.adjuntos ?? []).map(a => a.ruta));
  const [{ data: perfiles }, { data: ev }, { data: ta }, { data: firmados }] = await Promise.all([
    usuarios.length ? admin.from('perfiles').select('id, correo').in('id', usuarios) : Promise.resolve({ data: [] as { id: string; correo: string }[] }),
    eventos.length ? admin.from('eventos_privados').select('*').in('id', eventos) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    talleres.length ? admin.from('talleres').select('id, titulo, slug').in('id', talleres) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    rutas.length ? admin.storage.from('resenas').createSignedUrls(rutas, 3600) : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
  ]);
  const correos = new Map((perfiles ?? []).map(p => [p.id as string, p.correo as string]));
  const clases = new Map<string, { titulo: string; enlace: string }>([
    ...(ev ?? []).map(e => [e.id as string, { titulo: `${e.privada ? 'Clase privada 1 a 1 · ' : ''}${e.titulo as string}`, enlace: `/admin/eventos/${e.id as string}` }] as [string, { titulo: string; enlace: string }]),
    ...(ta ?? []).map(t => [t.id as string, { titulo: `Taller: ${t.titulo as string}`, enlace: `/admin/talleres/${t.id as string}` }] as [string, { titulo: string; enlace: string }]),
  ]);
  const enlaces = new Map((firmados ?? []).filter(x => x.path && x.signedUrl).map(x => [x.path as string, x.signedUrl]));

  return <>
    <header className="admin-cabecera">
      <h1>Reseñas</h1>
      <p>Lo que opinan los alumnos de las clases y los talleres. Solo se publican las que apruebas: se ven en la web (página de cada evento y <strong>Opiniones</strong>) y en el portal.</p>
    </header>

    {sinTabla && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}

    <nav className="admin-pestanas" aria-label="Estado de las reseñas">
      {PESTANAS.map((p, i) => <Link key={p.estado} href={`/admin/resenas?estado=${p.estado}`} aria-current={p.estado === estado ? 'page' : undefined}>
        {p.texto} <span>{conteos[i].count ?? 0}</span></Link>)}
      <a href="/opiniones" target="_blank" rel="noopener noreferrer" className="admin-pestanas-externo"><ExternalLink size={16} aria-hidden="true" /> Ver en la web</a>
    </nav>

    {!sinTabla && (filas.length === 0
      ? <p className="admin-vacio">{PESTANAS.find(p => p.estado === estado)!.vacio}</p>
      : <ul className="resenas-admin">{filas.map(f => {
        const clase = clases.get((f.evento_id ?? f.taller_id) ?? '');
        return <li key={f.id} className="admin-panel">
          <div className="resenas-admin-cabeza">
            <div>
              <strong>{f.nombre || 'Alumno'}</strong>
              {f.usuario_id && correos.get(f.usuario_id) && <small><a href={`mailto:${correos.get(f.usuario_id)}`}>{correos.get(f.usuario_id)}</a></small>}
            </div>
            <span className={`admin-insignia es-${f.estado}`}>{ETIQUETA[f.estado]}</span>
          </div>
          <p className="resenas-admin-clase">{clase ? <Link href={clase.enlace}>{clase.titulo}</Link> : 'Clase eliminada'} · {fecha(f.creado_en)}</p>
          <Estrellas valor={f.calificacion} tamano={20} />
          {f.texto ? <div className="resena-texto">{f.texto.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div> : <p className="admin-tenue">Sin comentario escrito.</p>}
          {f.adjuntos?.length > 0 && <div className="resena-adjuntos">{f.adjuntos.map((a, i) => {
            const url = enlaces.get(a.ruta);
            if (!url) return <span key={i} className="admin-tenue">{a.nombre} (no disponible)</span>;
            return a.tipo.startsWith('image/')
              // eslint-disable-next-line @next/next/no-img-element
              ? <a key={i} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={`Adjunto de ${f.nombre}: ${a.nombre}`} loading="lazy" /></a>
              : <a key={i} className="resena-pdf" href={url} target="_blank" rel="noopener noreferrer"><FileText size={18} aria-hidden="true" /> {a.nombre || 'Documento'}</a>;
          })}</div>}
          <ModerarResena id={f.id} estado={f.estado} />
        </li>;
      })}</ul>)}
  </>;
}
