import { redirect } from 'next/navigation';
import { Download, Search } from 'lucide-react';
import AccionesAlumno from '@/components/admin/AccionesAlumno';
import CrearAlumno from '@/components/admin/CrearAlumno';
import Paginas from '@/components/admin/Paginas';
import { envioPropio } from '@/lib/correo/enviar';
import { NIVELES } from '@/data/reto';
import { supabaseServidor } from '@/lib/supabase/servidor';
import { enlaceWhatsApp } from '@/lib/telefono';
import { esModeradorFijo } from '@/lib/moderadores';

interface Alumno {
  id: string; nombre: string; correo: string; rol: 'alumno' | 'admin' | 'moderador'; fijo?: boolean; creado_en: string; acepta_novedades: boolean; telefono?: string | null;
  pais: string | null; primer_nivel: string | null; primer_puntaje: number | null; ultimo_nivel: string | null; ultimo_puntaje: number | null; retos_completos: number;
}

const POR_PAGINA = 50;
const miles = (n: number) => new Intl.NumberFormat('es-CO').format(n);
const fecha = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(d));
type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function AlumnosPage({ searchParams }: Props) {
  const q = await searchParams;
  const filtros = { busqueda: q.busqueda ?? '', nivel: q.nivel ?? '', desde: q.desde ?? '', hasta: q.hasta ?? '' };
  const pagina = Math.max(1, Math.floor(Number(q.pagina)) || 1);
  const consulta = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();
  const supabase = await supabaseServidor();
  let alumnos: Alumno[] = [];
  let total = 0;
  let fallo = false;
  if (supabase) {
    const { data, count, error } = await supabase.rpc('admin_alumnos', {
      p_busqueda: filtros.busqueda || null, p_nivel: filtros.nivel || null, p_desde: filtros.desde || null, p_hasta: filtros.hasta || null,
    }, { count: 'exact' }).order('creado_en', { ascending: false }).order('id').range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
    // Página que ya no existe (enlace viejo o menos resultados): vuelve a la primera.
    if (pagina > 1 && (error?.code === 'PGRST103' || (!error && !data?.length))) redirect(`/admin/alumnos${consulta ? '?' + consulta : ''}`);
    fallo = Boolean(error);
    total = count ?? 0;
    alumnos = ((data as Alumno[]) ?? []).map(a => a.rol !== 'admin' && esModeradorFijo(a.correo) ? { ...a, rol: 'moderador' as const, fijo: true } : a);
  }
  const enlacePagina = (n: number) => { const u = new URLSearchParams(consulta); if (n > 1) u.set('pagina', String(n)); return `/admin/alumnos${u.size ? '?' + u : ''}`; };
  const enlace = (tipo: string, formato: string) => `/admin/exportar/${tipo}?formato=${formato}${consulta ? '&' + consulta : ''}`;

  return <>
    <header className="admin-cabecera">
      <h1>Alumnos</h1>
      <p>Consulta quién se ha registrado, su nivel en el Reto y descarga la información.</p>
    </header>

    <form className="admin-filtros" method="get">
      <label className="editor-campo"><span className="editor-etiqueta">Buscar por nombre, correo o teléfono</span><input name="busqueda" defaultValue={filtros.busqueda} placeholder="Ej.: maría, @gmail.com o 300" /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Nivel inicial</span>
        <select name="nivel" defaultValue={filtros.nivel}><option value="">Todos</option>{NIVELES.map(n => <option key={n.nombre}>{n.nombre}</option>)}<option>Sin reto</option></select></label>
      <label className="editor-campo"><span className="editor-etiqueta">Registrados desde</span><input type="date" name="desde" defaultValue={filtros.desde} /></label>
      <label className="editor-campo"><span className="editor-etiqueta">Hasta</span><input type="date" name="hasta" defaultValue={filtros.hasta} /></label>
      <div className="admin-filtros-botones">
        <button className="btn btn-green btn-sm"><Search size={16} aria-hidden="true" /> Filtrar</button>
        {consulta && <a href="/admin/alumnos" className="btn btn-outline btn-sm">Quitar filtros</a>}
      </div>
    </form>

    <div className="admin-barra-tabla">
      <p><strong>{miles(total)}</strong> {total === 1 ? 'persona' : 'personas'}{consulta ? ' con estos filtros' : ' en total'}
        {total > POR_PAGINA && <small className="admin-tenue"> · Viendo de la {miles((pagina - 1) * POR_PAGINA + 1)} a la {miles((pagina - 1) * POR_PAGINA + alumnos.length)}</small>}</p>
      <div className="admin-botones">
        <a className="btn btn-green btn-sm" href={enlace('alumnos', 'xlsx')}><Download size={16} aria-hidden="true" /> Descargar Excel</a>
        <a className="btn btn-outline btn-sm" href={enlace('alumnos', 'csv')}><Download size={16} aria-hidden="true" /> CSV</a>
        <a className="btn btn-outline btn-sm" href={enlace('reto', 'xlsx')}><Download size={16} aria-hidden="true" /> Detalle de cada intento del Reto</a>
        <CrearAlumno disponible={envioPropio} />
      </div>
    </div>

    {alumnos.length === 0
      ? <p className="admin-vacio">{fallo ? 'No se pudo cargar la lista. Actualiza la página para intentarlo de nuevo.' : supabase ? 'No hay alumnos que coincidan.' : 'Cuando Supabase esté conectado, aquí aparecerán los alumnos registrados.'}</p>
      : <div className="admin-tabla-contenedor"><table className="admin-tabla">
        <thead><tr><th>Nombre</th><th>Contacto</th><th>Registro</th><th>Nivel inicial</th><th>Nivel actual</th><th>Novedades</th><th><span className="sr-only">Acciones</span></th></tr></thead>
        <tbody>{alumnos.map(a => <tr key={a.id}>
          <td data-titulo="Nombre"><strong>{a.nombre}</strong>{a.rol === 'admin' && <span className="admin-insignia">Administración</span>}{a.rol === 'moderador' && <span className="admin-insignia">Moderador</span>}{a.pais && <small>{a.pais}</small>}</td>
          <td data-titulo="Contacto"><a href={`mailto:${a.correo}`}>{a.correo}</a>{a.telefono && <small><a href={enlaceWhatsApp(a.telefono)} target="_blank" rel="noopener noreferrer" title="Escribir por WhatsApp">{a.telefono}</a></small>}</td>
          <td data-titulo="Registro">{fecha(a.creado_en)}</td>
          <td data-titulo="Nivel inicial">{a.primer_nivel ? <>{a.primer_nivel} ({a.primer_puntaje}/20)<small><a href={`/admin/reto?usuario=${a.id}&estado=todos`}>Ver {a.retos_completos === 1 ? 'su reto' : `sus ${a.retos_completos} retos`}</a></small></> : <span className="admin-tenue">Sin reto</span>}</td>
          <td data-titulo="Nivel actual">{a.ultimo_nivel && a.retos_completos > 1 ? `${a.ultimo_nivel} (${a.ultimo_puntaje}/20)` : <span className="admin-tenue">—</span>}</td>
          <td data-titulo="Novedades">{a.acepta_novedades ? 'Sí' : 'No'}</td>
          <td><AccionesAlumno id={a.id} nombre={a.nombre} esAdmin={a.rol === 'admin'} esModerador={a.rol === 'moderador'} moderadorFijo={a.fijo} /></td>
        </tr>)}</tbody>
      </table></div>}
    <Paginas pagina={pagina} paginas={Math.ceil(total / POR_PAGINA)} enlace={enlacePagina} />
  </>;
}
