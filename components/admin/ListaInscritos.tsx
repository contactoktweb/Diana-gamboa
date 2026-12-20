'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Users } from 'lucide-react';
import CopiarTexto from '@/components/admin/CopiarTexto';

export interface FilaInscrito {
  id: string; nombre: string; correo: string; correoPago: string | null; telefono: string | null;
  fecha: string; pago: string | null; comprobante: string | null;
  /** Por dónde entró: web, enlace de Stripe, transferencia o a mano. */
  origen?: string | null;
}

const POR_PAGINA = 10;
const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Lista plegable y por páginas de los inscritos de un evento (se abre al tocar el título).
export default function ListaInscritos({ filas, conTelefono, conPago, etiqueta }: { filas: FilaInscrito[]; conTelefono: boolean; conPago: boolean; etiqueta: string }) {
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const filtradas = useMemo(() => {
    const q = normalizar(busqueda.trim());
    if (!q) return filas;
    const digitos = q.replace(/\D/g, '');
    return filas.filter(f => normalizar(`${f.nombre} ${f.correo} ${f.correoPago ?? ''}`).includes(q)
      || (digitos.length >= 3 && (f.telefono ?? '').replace(/\D/g, '').includes(digitos)));
  }, [filas, busqueda]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const actual = Math.min(pagina, paginas);
  const visibles = filtradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA);
  const desde = filtradas.length ? (actual - 1) * POR_PAGINA + 1 : 0;

  return <details className="correos-plegable lista-inscritos">
    <summary><span className="correos-plegable-titulo"><Users size={20} aria-hidden="true" /> {etiqueta} ({filas.length})</span></summary>
    {filas.length > POR_PAGINA && <label className="lista-inscritos-buscar">
      <span className="sr-only">Buscar por nombre, correo o teléfono</span>
      <Search size={18} aria-hidden="true" />
      <input type="search" value={busqueda} placeholder="Buscar por nombre, correo o teléfono" onChange={ev => { setBusqueda(ev.target.value); setPagina(1); }} />
    </label>}
    {visibles.length === 0 ? <p className="admin-vacio">Nadie coincide con <strong>{busqueda}</strong>.</p> : <div className="admin-tabla-contenedor"><table className="admin-tabla">
      <thead><tr><th>Nombre</th><th>Correo</th>{conTelefono && <th>Teléfono</th>}<th>Fecha (hora del Este)</th>{conPago && <th>Pago</th>}</tr></thead>
      <tbody>{visibles.map(f => <tr key={f.id}>
        <td data-titulo="Nombre"><strong>{f.nombre || '—'}</strong></td>
        <td data-titulo="Correo"><a href={`mailto:${f.correo}`}>{f.correo}</a>
          {f.correoPago && <small className="correo-pago">Pagó en Stripe con: <strong>{f.correoPago}</strong></small>}</td>
        {conTelefono && <td data-titulo="Teléfono">{f.telefono
          ? <a href={`https://wa.me/${f.telefono.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">{f.telefono}</a>
          : <span className="admin-tenue">—</span>}</td>}
        <td data-titulo="Fecha">{f.fecha}</td>
        {conPago && <td data-titulo="Pago">{f.pago}{f.origen && <small className="correo-pago">Por dónde: <strong>{f.origen}</strong></small>}{f.comprobante && <small><a href={f.comprobante} target="_blank" rel="noopener noreferrer">Ver comprobante</a></small>}</td>}
      </tr>)}</tbody>
    </table></div>}
    {paginas > 1 && <nav className="admin-paginas" aria-label="Páginas de la lista">
      {actual > 1 ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setPagina(actual - 1)}><ChevronLeft size={16} aria-hidden="true" /> Anteriores</button> : <span />}
      <span>{desde} a {desde + visibles.length - 1} de {filtradas.length} · Página {actual} de {paginas}</span>
      {actual < paginas ? <button type="button" className="btn btn-outline btn-sm" onClick={() => setPagina(actual + 1)}>Siguientes <ChevronRight size={16} aria-hidden="true" /></button> : <span />}
    </nav>}
    <div className="admin-botones"><CopiarTexto texto={filas.map(f => f.correo).join(', ')} etiqueta="Copiar todos los correos" /></div>
  </details>;
}
