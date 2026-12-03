'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import { aInstante, precioTexto, ZONAS } from '@/lib/eventos/formato';
import { crearReunionZoom, zoomApiActiva } from '@/lib/zoom';
import { AVISO_CLASE_PRIVADA, nombreZona, zonaValida } from '@/lib/clases-privadas';
import { ajustesMembresia } from '@/lib/ajustes';
import { enviarCorreo } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { urlDelSitio } from '@/lib/sitio';
import { primerNombre } from '@/lib/eventos/pago';

type Simple = { ok: true; aviso?: string } | { ok: false; error: string };
const SIN_PERMISO = { ok: false as const, error: 'Tu sesión expiró o no tienes permiso. Vuelve a iniciar sesión.' };
const linea = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const texto = (s: unknown, max: number) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

async function servidor() {
  const sesion = await getSesion();
  return sesion?.perfil?.rol === 'admin' ? { admin: supabaseAdmin(), sesion } : null;
}

function refrescar() {
  revalidatePath('/admin', 'layout');
  revalidatePath('/portal', 'layout');
}

export interface DatosClasePrivada {
  solicitudId?: string; correo?: string; nombre?: string;
  titulo: string; tema: string; fecha: string; hora: string; zona: string;
  duracion: number; precio: string; crearZoom: boolean; nota: string;
}

/**
 * Programa una clase privada 1 a 1: crea un evento privado de un cupo (solo lo ven el alumno y la administración),
 * la sala de Zoom si se pide, y le avisa al alumno para que la confirme y la pague desde su portal.
 * Si el valor es 0, queda confirmada de una vez.
 */
export async function programarClasePrivada(d: DatosClasePrivada): Promise<{ ok: true; id: string; aviso: string } | { ok: false; error: string }> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  const admin = s.admin;

  // Para quién es: la persona de la solicitud o la del correo escrito.
  let alumno: { id: string | null; correo: string; nombre: string };
  let solicitudId: string | null = null;
  if (esId(d.solicitudId)) {
    const { data: sol, error } = await admin.from('solicitudes_privadas').select('id, usuario_id, correo, nombre, estado').eq('id', d.solicitudId).maybeSingle();
    if (error) return { ok: false, error: errorBd(error) };
    if (!sol) return { ok: false, error: 'No se encontró la solicitud.' };
    if (sol.estado === 'programada') return { ok: false, error: 'Esta solicitud ya tiene su clase programada.' };
    solicitudId = sol.id as string;
    alumno = { id: sol.usuario_id as string, correo: String(sol.correo).toLowerCase(), nombre: (sol.nombre as string) ?? '' };
  } else {
    const correo = linea(d.correo, 200).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(correo)) return { ok: false, error: 'Escribe el correo del alumno.' };
    const { data: p } = await admin.from('perfiles').select('id, nombre').eq('correo', correo).maybeSingle();
    alumno = { id: (p?.id as string) ?? null, correo, nombre: linea(d.nombre, 120) || (p?.nombre as string) || '' };
  }

  const tema = texto(d.tema, 2000);
  const nota = texto(d.nota, 2000);
  const duracion = Math.round(Number(d.duracion));
  const precio = Math.round(Number(String(d.precio || '0').replace(/\s|US\$|\$/g, '').replace(',', '.')) * 100);
  const zona = ZONAS.some(z => z.zona === d.zona) || zonaValida(d.zona) ? d.zona : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha ?? '')) return { ok: false, error: 'Elige la fecha de la clase.' };
  if (!/^\d{2}:\d{2}$/.test(d.hora ?? '')) return { ok: false, error: 'Elige la hora de la clase.' };
  if (!zona) return { ok: false, error: 'Elige la zona horaria de la hora que escribiste.' };
  if (!(duracion >= 15 && duracion <= 600)) return { ok: false, error: 'La duración debe ser de 15 a 600 minutos.' };
  if (!Number.isFinite(precio) || precio < 0 || (precio > 0 && precio < 50)) return { ok: false, error: 'Escribe el valor en dólares: 0 si es sin costo, o desde 0.50.' };
  const inicio = aInstante(d.fecha, d.hora, zona);
  if (new Date(inicio).getTime() < Date.now() - 60 * 60000) return { ok: false, error: 'La fecha y la hora ya pasaron. Revisa el día.' };
  const titulo = linea(d.titulo, 160) || `Clase privada 1 a 1 · ${primerNombre(alumno.nombre) || alumno.correo}`;

  // El evento: un solo cupo, fuera de la lista de eventos y visible solo para el alumno (reglas de la base de datos).
  const slug = `clase-privada-${randomBytes(4).toString('hex')}`;
  const contenido = [tema ? `## Lo que vamos a trabajar\n\n${tema}` : '', nota ? `## Antes de la clase\n\n${nota}` : ''].filter(Boolean).join('\n\n');
  const { data: ev, error: e1 } = await admin.from('eventos_privados').insert({
    slug, titulo, subtitulo: 'Clase privada 1 a 1 por Zoom con Diana Gamboa', detalles: '', resumen: '', contenido, acceso: '', aviso: AVISO_CLASE_PRIVADA,
    fecha_tipo: 'exacta', fecha: d.fecha, fecha_fin: null, hora_inicio: inicio, fecha_periodo: null, fecha_mes: null, fecha_anio: null,
    horario: `${duracion} minutos`, precio_centavos: precio, cupos: 1, inscripcion_abierta: true, visible: true, recordatorios: true,
    enlace_pago: '', etiqueta: 'CLASE PRIVADA 1 A 1', en_lista: false, solo_lista_espera: false, lista_de: null, privada: true,
  }).select('id').single();
  if (e1 || !ev) return { ok: false, error: errorBd(e1 ?? {}) };
  const eventoId = ev.id as string;

  const { error: e2 } = await admin.from('clases_privadas').insert({
    evento_id: eventoId, usuario_id: alumno.id, correo: alumno.correo, nombre: alumno.nombre, tema, duracion_min: duracion, solicitud_id: solicitudId,
  });
  if (e2) {
    await admin.from('eventos_privados').delete().eq('id', eventoId);
    return { ok: false, error: errorBd(e2) };
  }

  // Sin costo: queda confirmada de una vez (si aún no tiene cuenta, se une a ella al registrarse con ese correo).
  if (precio === 0) {
    await admin.from('inscripciones').insert({
      evento_id: eventoId, usuario_id: alumno.id, nombre: alumno.nombre, correo: alumno.correo, estado: 'pagada', monto_centavos: 0, pagado_en: new Date().toISOString(),
    });
  }

  const avisos: string[] = [];
  if (d.crearZoom) {
    if (!zoomApiActiva) avisos.push('La sala de Zoom no se creó: falta la app de Zoom en Vercel. Pégala desde «Gestionar la clase».');
    else {
      try {
        const { reunion, clave } = await crearReunionZoom({ titulo, inicio, dias: 1, duracionMin: duracion });
        const { error } = await admin.from('eventos_zoom').upsert({ evento_id: eventoId, reunion, clave, actualizado_en: new Date().toISOString() });
        if (error) throw new Error(error.message);
      } catch (e) {
        avisos.push(`La sala de Zoom no se creó (${(e as Error).message}). Créala desde «Gestionar la clase».`);
      }
    }
  }

  if (solicitudId) await admin.from('solicitudes_privadas').update({ estado: 'programada', evento_id: eventoId, actualizado_en: new Date().toISOString() }).eq('id', solicitudId);

  // Correo al alumno con la fecha en la zona elegida y el botón para confirmarla.
  try {
    const sitio = await urlDelSitio();
    const cuando = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: zona }).format(new Date(inicio));
    const membresia = await ajustesMembresia();
    const destino = `/portal/eventos/${slug}`;
    const enlace = alumno.id ? `${sitio}${destino}` : `${sitio}/registro?next=${encodeURIComponent(destino)}`;
    const nombre = primerNombre(alumno.nombre);
    await enviarCorreo({ para: alumno.correo, ...correoGenerico({
      sitio,
      asunto: precio ? 'Tu clase privada está lista: confírmala' : 'Tu clase privada está confirmada',
      previa: `${cuando} (${nombreZona(zona)}).`,
      etiqueta: 'Clase privada 1 a 1', titulo: `${nombre ? `${nombre}, t` : 'T'}u clase privada`,
      parrafos: [
        `Programamos tu clase privada con Diana para el <strong>${esc(cuando)}</strong> (hora de ${esc(nombreZona(zona))}). Dura ${duracion} minutos y es por Zoom.`,
        ...(tema ? [`<strong>Tema:</strong> ${esc(tema.length > 400 ? `${tema.slice(0, 400)}…` : tema)}`] : []),
        precio
          ? `Para confirmarla, entra a tu portal y paga <strong>${precioTexto(precio)}</strong>${membresia.descuento_privadas ? ` (si eres miembro, verás tu ${membresia.descuento_privadas} % de descuento al pagar)` : ''}. Si tienes saldo a favor, puedes usarlo al pagar.`
          : 'Ya está confirmada: no tienes que pagar nada.',
        alumno.id
          ? 'En tu portal encontrarás el botón para entrar a la clase, y después, la grabación y el material.'
          : `Para verla, crea tu cuenta gratis con este mismo correo (${esc(alumno.correo)}): la clase aparecerá en tu portal.`,
      ],
      boton: { texto: precio ? 'Confirmar mi clase' : 'Ver mi clase', enlace },
    }) });
  } catch (e) {
    console.error('Correo de clase privada no enviado', e);
    avisos.push('Ojo: el correo para el alumno no salió. Compártele el enlace de la clase.');
  }

  refrescar();
  return {
    ok: true, id: eventoId,
    aviso: [`Clase programada${precio ? '' : ' y confirmada'}. Le avisamos al alumno por correo para ${precio ? 'que la confirme y la pague' : 'que la vea en su portal'}.`, ...avisos].join(' '),
  };
}

/** Descarta una solicitud (por ejemplo, si se resolvió por otro medio). */
export async function descartarSolicitud(id: string): Promise<Simple> {
  const s = await servidor();
  if (!s?.admin) return SIN_PERMISO;
  if (!esId(id)) return { ok: false, error: 'Solicitud no válida.' };
  const { error } = await s.admin.from('solicitudes_privadas').update({ estado: 'descartada', actualizado_en: new Date().toISOString() }).eq('id', id).eq('estado', 'pendiente');
  if (error) return { ok: false, error: errorBd(error) };
  refrescar();
  return { ok: true, aviso: 'Solicitud descartada.' };
}
