'use client';

import { useRef, useState } from 'react';
import { FileDown, FileText, Loader2, Save, Trash2, Upload } from 'lucide-react';
import { supabaseNavegador } from '@/lib/supabase/cliente';
import { AVISO_MIGRACION } from '@/lib/bd';
import { eliminarMaterial, registrarMaterial, renombrarMaterial } from '@/app/admin/eventos/contenido-acciones';
import { useAccion } from './useAccion';
import { negrilla } from '@/lib/contenido/texto';

export interface MaterialFila { id: string; titulo: string; nombre_archivo: string; tamano: number | null }

/** Límite de Supabase en el plan gratuito para cada archivo. */
const MAX_MB = 50;
export const tamanoTexto = (b: number | null) => (!b ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/**
 * Archivos descargables (PDF de la clase o del taller). Se suben directo al espacio privado
 * «materiales» desde el navegador (con la sesión de la administradora) y luego se registran.
 */
export default function MaterialAdmin({ eventoId, tallerId, materiales, texto }: { eventoId?: string; tallerId?: string; materiales: MaterialFila[]; texto?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [titulo, setTitulo] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const { ejecutar, enCurso, aviso, ocupado } = useAccion();

  async function subir(archivo: File) {
    setError('');
    const sb = supabaseNavegador();
    if (!sb) { setError('Supabase no está conectado.'); return; }
    if (archivo.size > MAX_MB * 1024 * 1024) { setError(`El archivo pesa más de ${MAX_MB} MB. Comprímelo (por ejemplo, con ilovepdf.com) y vuelve a subirlo.`); return; }
    setSubiendo(true);
    const limpio = archivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9.]+/g, '-').toLowerCase().slice(-80);
    const ruta = `${eventoId ? `eventos/${eventoId}` : `talleres/${tallerId}`}/${Date.now()}-${limpio}`;
    const { error: e } = await sb.storage.from('materiales').upload(ruta, archivo, { contentType: archivo.type || 'application/octet-stream' });
    setSubiendo(false);
    if (e) { setError(/bucket/i.test(e.message) ? AVISO_MIGRACION : `No se pudo subir: ${e.message}`); return; }
    const nombre = titulo.trim() || archivo.name.replace(/\.[a-z0-9]+$/i, '');
    ejecutar('subir', async () => {
      const r = await registrarMaterial({ eventoId, tallerId, ruta, titulo: nombre, nombre: archivo.name, tamano: archivo.size });
      if (r.ok) setTitulo('');
      return r;
    });
  }

  return <div className="material-admin">
    <p className="admin-nota">{texto ?? 'PDF u otros archivos de la clase. Solo los descargan los inscritos con pago aprobado, desde su portal (con enlaces que vencen a los pocos minutos).'}</p>
    {materiales.length > 0 && <ul className="material-lista">{materiales.map(m => <li key={m.id}>
      <FileText size={20} aria-hidden="true" />
      <input aria-label="Nombre que ven los alumnos" value={nombres[m.id] ?? m.titulo} onChange={e => setNombres(n => ({ ...n, [m.id]: e.target.value }))} />
      <small>{m.nombre_archivo}{m.tamano ? ` · ${tamanoTexto(m.tamano)}` : ''}</small>
      <div className="admin-botones">
        {nombres[m.id] !== undefined && nombres[m.id] !== m.titulo && <button type="button" className="btn btn-green btn-sm btn-mini" disabled={ocupado}
          onClick={() => ejecutar(`nombre-${m.id}`, () => renombrarMaterial(m.id, nombres[m.id]))}><Save size={14} aria-hidden="true" /> Guardar</button>}
        <a className="btn btn-outline btn-sm btn-mini" href={`/api/material/${m.id}`}><FileDown size={14} aria-hidden="true" /> Descargar</a>
        <button type="button" className="btn btn-outline btn-sm btn-mini es-peligro" disabled={ocupado}
          onClick={() => { if (confirm(`¿Eliminar «${m.titulo}»? Los alumnos dejarán de verlo.`)) ejecutar(`borrar-${m.id}`, () => eliminarMaterial(m.id)); }}>
          <Trash2 size={14} aria-hidden="true" /> Eliminar</button>
      </div>
      {aviso(`nombre-${m.id}`)}{aviso(`borrar-${m.id}`)}
    </li>)}</ul>}
    <div className="form-evento-fila material-subir">
      <label className="editor-campo"><span className="editor-etiqueta">Nombre que verán los alumnos (opcional)</span>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej.: Guía de la clase (PDF)" /></label>
      <button type="button" className="btn btn-green btn-sm" disabled={subiendo || ocupado} onClick={() => input.current?.click()}>
        {subiendo || enCurso('subir') ? <><Loader2 size={16} className="girando" aria-hidden="true" /> Subiendo…</> : <><Upload size={16} aria-hidden="true" /> Subir archivo</>}</button>
    </div>
    <input ref={input} type="file" hidden accept=".pdf,.xlsx,.xls,.docx,.doc,.pptx,.zip,.png,.jpg,.jpeg"
      onChange={e => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ''; }} />
    {error && <p className="auth-error" role="alert">{negrilla(error)}</p>}
    {aviso('subir')}
  </div>;
}
