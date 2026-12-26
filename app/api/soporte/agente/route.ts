import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createHash, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd, esId } from '@/lib/bd';
import { saldoDe } from '@/lib/creditos';
import { adjuntosDeTicket } from '@/lib/soporte-adjuntos';
import { encuestasRecientes } from '@/lib/soporte-encuestas';
import { avisarAlumno, tocaAvisar } from '@/lib/soporte-avisos';
import { CATEGORIAS_TICKET, MAX_MENSAJE, type AutorMensaje, type CategoriaTicket, type EstadoTicket } from '@/lib/soporte';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/*
 * Entrada privada para revisar y responder el soporte sin abrir el panel (la usa la revisión automática de Claude).
 * Solo funciona con la cabecera «Authorization: Bearer <clave>», donde la clave es SOPORTE_AGENTE_CLAVE
 * o la CRON_SECRET de Vercel. Sin ninguna de las dos variables, responde 401 siempre.
 *
 * GET  /api/soporte/agente?estado=abierto  → consultas con su conversación, compras y saldo del alumno.
 * GET  /api/soporte/agente?encuestas=1&dias=7 → respuestas de la encuesta de atención (revisión semanal).
 * POST /api/soporte/agente  { id, texto, cerrar? } → responde como soporte (el alumno recibe el correo de siempre).
 */

function igual(a: string, b: string) {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

/** Vale SOPORTE_AGENTE_CLAVE o la misma CRON_SECRET que ya usan los crons. */
function autorizado(req: Request) {
  const llega = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!llega) return false;
  const claves = [process.env.SOPORTE_AGENTE_CLAVE, process.env.CRON_SECRET].filter((c): c is string => Boolean(c && c.length >= 16));
  return claves.some(c => igual(llega, c));
}

const NO = () => NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
const ESTADOS: EstadoTicket[] = ['abierto', 'respondido', 'cerrado'];

export async function GET(req: Request) {
  if (!autorizado(req)) return NO();
  const admin = supabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase no está conectado.' }, { status: 500 });
  const q = new URL(req.url).searchParams;
  if (q.get('encuestas') === '1') {
    const dias = Math.min(Math.max(Math.round(Number(q.get('dias'))) || 7, 1), 365);
    try {
      const encuestas = await encuestasRecientes(admin, { dias });
      const { count, error } = await admin.from('tickets').select('id', { count: 'exact', head: true }).gte('cerrado_en', new Date(Date.now() - dias * 86400000).toISOString());
      if (error) throw error;
      const suma = encuestas.reduce((s, e) => s + e.calificacion, 0);
      return NextResponse.json({ dias, consultas_cerradas: count ?? 0, respuestas: encuestas.length, promedio: encuestas.length ? Math.round((suma / encuestas.length) * 10) / 10 : null, encuestas });
    } catch (e) { console.error('Encuestas de soporte', e); return NextResponse.json({ error: 'No se pudieron leer las encuestas.' }, { status: 500 }); }
  }
  const estado = ESTADOS.find(e => e === q.get('estado')) ?? 'abierto';
  const limite = Math.min(Math.max(Number(q.get('limite')) || 50, 1), 100);

  const { data: tickets, error } = await admin.from('tickets').select('*').eq('estado', estado).order('actualizado_en', { ascending: true }).limit(limite);
  if (error) return NextResponse.json({ error: errorBd(error) }, { status: 500 });

  const salida = [];
  for (const t of tickets ?? []) {
    const usuario = t.usuario_id as string | null;
    const [{ data: mensajes }, saldo, inscripciones, compras, adjuntos] = await Promise.all([
      admin.from('tickets_mensajes').select('id, autor, texto, creado_en').eq('ticket_id', t.id).order('creado_en'),
      usuario ? saldoDe(usuario) : 0,
      usuario ? admin.from('inscripciones').select('evento_id, estado, monto_centavos, pagado_en, creado_en').eq('usuario_id', usuario).order('creado_en', { ascending: false }).limit(10).then(r => r.data ?? []) : [],
      usuario ? admin.from('compras_talleres').select('taller_id, estado, monto_centavos, creado_en').eq('usuario_id', usuario).order('creado_en', { ascending: false }).limit(10).then(r => r.data ?? []) : [],
      adjuntosDeTicket(admin, t.id as string),
    ]);
    const eventosIds = [...new Set(inscripciones.map(i => i.evento_id as string))];
    const talleresIds = [...new Set(compras.map(c => c.taller_id as string))];
    const [{ data: ev }, { data: ta }] = await Promise.all([
      eventosIds.length ? admin.from('eventos_privados').select('*').in('id', eventosIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      talleresIds.length ? admin.from('talleres').select('id, titulo').in('id', talleresIds) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);
    const eventos = new Map((ev ?? []).map(e => [e.id as string, e]));
    const talleres = new Map((ta ?? []).map(x => [x.id as string, x.titulo as string]));
    salida.push({
      id: t.id, numero: t.numero, asunto: t.asunto, tema: CATEGORIAS_TICKET[t.categoria as CategoriaTicket] ?? t.categoria,
      estado: t.estado, nombre: t.nombre, correo: t.correo, abierta: t.creado_en, actualizada: t.actualizado_en,
      saldo_a_favor_usd: Number(saldo) / 100,
      mensajes: (mensajes ?? []).map(m => ({ autor: m.autor, texto: m.texto, fecha: m.creado_en, adjuntos: (adjuntos[m.id as string] ?? []).map(a => `${a.tipo}: ${a.nombre}`) })),
      inscripciones: inscripciones.map(i => {
        const e = eventos.get(i.evento_id as string);
        return { evento: e ? (e.privada ? 'Clase privada 1 a 1' : e.titulo) : 'Evento', evento_slug: e?.slug ?? null, fecha_evento: e?.fecha ?? null, estado: i.estado, monto_usd: Number(i.monto_centavos ?? 0) / 100, fecha: i.pagado_en ?? i.creado_en };
      }),
      talleres: compras.map(c => ({ taller: talleres.get(c.taller_id as string) ?? 'Taller', estado: c.estado, monto_usd: Number(c.monto_centavos ?? 0) / 100, fecha: c.creado_en })),
    });
  }
  return NextResponse.json({ estado, total: salida.length, tickets: salida });
}

export async function POST(req: Request) {
  if (!autorizado(req)) return NO();
  const admin = supabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase no está conectado.' }, { status: 500 });
  const body = await req.json().catch(() => ({})) as { id?: string; texto?: string; cerrar?: boolean };
  const id = String(body.id ?? '');
  if (!esId(id)) return NextResponse.json({ error: 'Consulta no válida.' }, { status: 400 });
  const texto = String(body.texto ?? '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_MENSAJE);
  if (!texto) return NextResponse.json({ error: 'Escribe la respuesta.' }, { status: 400 });
  const cerrar = body.cerrar === true;

  const { data: t, error: e1 } = await admin.from('tickets').select('*').eq('id', id).maybeSingle();
  if (e1) return NextResponse.json({ error: errorBd(e1) }, { status: 500 });
  if (!t) return NextResponse.json({ error: 'No encontramos esta consulta.' }, { status: 404 });
  if (t.estado === 'cerrado') return NextResponse.json({ error: 'La consulta está cerrada.' }, { status: 409 });

  const { data: anteriores } = await admin.from('tickets_mensajes').select('autor, creado_en').eq('ticket_id', id).order('creado_en', { ascending: false }).limit(1);
  const { error: e2 } = await admin.from('tickets_mensajes').insert({ ticket_id: id, autor: 'soporte', autor_id: null, texto });
  if (e2) return NextResponse.json({ error: errorBd(e2) }, { status: 500 });
  const ahora = new Date().toISOString();
  await admin.from('tickets').update(cerrar ? { estado: 'cerrado', cerrado_en: ahora, actualizado_en: ahora } : { estado: 'respondido', actualizado_en: ahora }).eq('id', id);

  let correo = 'no hacía falta (ya tenía un aviso reciente)';
  if (cerrar || tocaAvisar((anteriores ?? []) as { autor: AutorMensaje; creado_en: string }[], 'soporte')) {
    try {
      await avisarAlumno({ id, numero: Number(t.numero), asunto: t.asunto as string, categoria: t.categoria as CategoriaTicket, nombre: (t.nombre as string) ?? '', correo: t.correo as string }, texto, cerrar);
      correo = 'enviado';
    } catch (e) { console.error('Aviso de soporte no enviado', e); correo = 'falló (lo verá en su portal)'; }
  }
  revalidatePath('/admin/soporte', 'layout');
  revalidatePath('/admin');
  revalidatePath('/portal/soporte', 'layout');
  revalidatePath(`/portal/soporte/${id}`);
  console.log('Soporte respondido por el agente', id, cerrar ? '(cerrada)' : '');
  return NextResponse.json({ ok: true, numero: t.numero, estado: cerrar ? 'cerrado' : 'respondido', correo });
}
