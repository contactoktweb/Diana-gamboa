'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileDown, PlayCircle, Sparkles, X } from 'lucide-react';
import { marcarResumenVisto } from '@/app/portal/resumenes-acciones';

export interface ResumenNuevo { eventoId: string; slug: string; titulo: string; videos: number; pdfs: number }

const LLAVE = 'resumenes-mas-tarde';

/** «el video resumen y el PDF», «el video resumen», «el PDF»… según lo que se haya subido. */
function queHay(r: ResumenNuevo) {
  const partes = [r.videos ? (r.videos > 1 ? 'los videos del resumen' : 'el video resumen') : '', r.pdfs ? (r.pdfs > 1 ? 'los PDF para descargar' : 'el PDF para descargar') : ''].filter(Boolean);
  return partes.join(' y ');
}

/**
 * Aviso flotante del portal: cuando hay un resumen nuevo (video y PDF de una clase ya dada),
 * aparece en cualquier página del portal hasta que el alumno lo abre.
 * «Más tarde» lo esconde solo mientras dure esta visita: la próxima vez que entre vuelve a salir.
 */
export default function AvisoResumenes({ nuevos }: { nuevos: ResumenNuevo[] }) {
  const path = usePathname();
  const [vistos, setVistos] = useState<Set<string>>(new Set());
  const [masTarde, setMasTarde] = useState(true);
  const marcados = useRef(new Set<string>());

  useEffect(() => { setMasTarde(sessionStorage.getItem(LLAVE) === '1'); }, []);

  // Al abrir la página de esa clase, el resumen queda visto (también si llegó desde el correo).
  useEffect(() => {
    for (const r of nuevos) {
      if (path === `/portal/eventos/${r.slug}` && !marcados.current.has(r.eventoId)) {
        marcados.current.add(r.eventoId);
        setVistos(v => new Set(v).add(r.eventoId));
        void marcarResumenVisto(r.eventoId);
      }
    }
  }, [path, nuevos]);

  const pendientes = nuevos.filter(r => !vistos.has(r.eventoId));
  if (!pendientes.length || masTarde) return null;

  function cerrar() {
    sessionStorage.setItem(LLAVE, '1');
    setMasTarde(true);
  }

  const uno = pendientes.length === 1 ? pendientes[0] : null;
  return <aside className="aviso-resumen" aria-labelledby="aviso-resumen-titulo">
    <button type="button" className="aviso-resumen-cerrar" onClick={cerrar} aria-label="Cerrar el aviso (te lo recordamos la próxima vez)"><X size={20} aria-hidden="true" /></button>
    <p className="aviso-resumen-etiqueta"><Sparkles size={16} aria-hidden="true" /> Nuevo en tu portal</p>
    {uno ? <>
      <h2 id="aviso-resumen-titulo">Ya está el resumen de <strong>{uno.titulo}</strong></h2>
      <p>Te dejamos {queHay(uno)}. Repásalo cuando quieras.</p>
      <div className="aviso-resumen-acciones">
        <Link href={`/portal/eventos/${uno.slug}#resumen`} className="btn btn-green btn-sm">
          {uno.videos ? <PlayCircle size={16} aria-hidden="true" /> : <FileDown size={16} aria-hidden="true" />} Ver el resumen
        </Link>
        <button type="button" className="aviso-resumen-tarde" onClick={cerrar}>Más tarde</button>
      </div>
    </> : <>
      <h2 id="aviso-resumen-titulo">Tienes {pendientes.length} resúmenes nuevos</h2>
      <p>Video y material para descargar de las clases que ya se dieron.</p>
      <ul className="aviso-resumen-lista">{pendientes.map(r => <li key={r.eventoId}>
        <Link href={`/portal/eventos/${r.slug}#resumen`}><PlayCircle size={18} aria-hidden="true" /> <span>{r.titulo}</span></Link>
      </li>)}</ul>
      <div className="aviso-resumen-acciones">
        <Link href="/portal/eventos#realizados" className="btn btn-green btn-sm">Ver los talleres realizados</Link>
        <button type="button" className="aviso-resumen-tarde" onClick={cerrar}>Más tarde</button>
      </div>
    </>}
  </aside>;
}
