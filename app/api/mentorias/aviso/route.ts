import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { claveAgenteValida } from '@/lib/clave-agente';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorBd } from '@/lib/bd';
import { enviarCorreosLote, envioPropio } from '@/lib/correo/enviar';
import { correoGenerico, esc } from '@/lib/correo/plantillas';
import { primerNombre } from '@/lib/eventos/pago';
import { ETAPAS_ACTIVAS } from '@/lib/mentorias';
import { urlDelSitio } from '@/lib/sitio';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/*
 * Aviso por correo, de parte de Diana, a los alumnos con una solicitud de mentoría abierta (la usa Claude cuando Keyner lo pide).
 * Pide la misma clave que /api/soporte/agente. No cambia la etapa de ninguna solicitud.
 *
 * GET  → a quiénes les llegaría.
 * POST { asunto, titulo, parrafos: string[], correos: string[] } → un correo individual a cada uno.
 *      «correos» es la lista ya aprobada: si alguno no tiene una solicitud abierta, no se envía nada.
 */

const NO = () => NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
const limpio = (c: unknown) => String(c ?? '').trim().toLowerCase();

async function abiertas() {
  const admin = supabaseAdmin();
  if (!admin) return { error: 'Supabase no está conectado.', personas: [] };
  const { data, error } = await admin.from('solicitudes_privadas').select('nombre, correo, etapa').in('etapa', ETAPAS_ACTIVAS).order('creado_en').limit(1000);
  if (error) return { error: errorBd(error), personas: [] };
  const vistos = new Map((data ?? []).map(s => [limpio(s.correo), { correo: limpio(s.correo), nombre: String(s.nombre ?? ''), etapa: s.etapa as string }]));
  return { error: '', personas: [...vistos.values()] };
}

export async function GET(req: Request) {
  if (!claveAgenteValida(req)) return NO();
  const { error, personas } = await abiertas();
  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ total: personas.length, personas });
}

export async function POST(req: Request) {
  if (!claveAgenteValida(req)) return NO();
  if (!envioPropio) return NextResponse.json({ error: 'Falta configurar Resend o la clave secreta de Supabase.' }, { status: 500 });
  const body = await req.json().catch(() => ({})) as { asunto?: unknown; titulo?: unknown; parrafos?: unknown; correos?: unknown };
  const asunto = String(body.asunto ?? '').replace(/\s+/g, ' ').trim().slice(0, 150);
  const titulo = String(body.titulo ?? '').replace(/\s+/g, ' ').trim().slice(0, 150);
  const parrafos = (Array.isArray(body.parrafos) ? body.parrafos : []).map(p => String(p).trim().slice(0, 1500)).filter(Boolean).slice(0, 10);
  const correos = [...new Set((Array.isArray(body.correos) ? body.correos : []).map(limpio).filter(Boolean))].sort();
  if (!asunto || !titulo || !parrafos.length || !correos.length) return NextResponse.json({ error: 'Faltan el asunto, el título, el texto o los correos.' }, { status: 400 });

  const { error, personas } = await abiertas();
  if (error) return NextResponse.json({ error }, { status: 500 });
  const porCorreo = new Map(personas.map(p => [p.correo, p]));
  const sinSolicitud = correos.filter(c => !porCorreo.has(c));
  if (sinSolicitud.length) return NextResponse.json({ error: 'Hay correos sin una solicitud abierta. No se envió nada.', sin_solicitud: sinSolicitud }, { status: 409 });

  const sitio = await urlDelSitio();
  const lote = correos.map(c => {
    const nombre = primerNombre(porCorreo.get(c)!.nombre);
    return { para: c, ...correoGenerico({
      sitio, asunto, previa: parrafos[0].slice(0, 120), etiqueta: 'Mentorías 1:1', titulo,
      parrafos: [`Hola${nombre ? `, ${esc(nombre)}` : ''}:`, ...parrafos.map(p => esc(p).replace(/\n/g, '<br>\n'))],
      nota: '¿Tienes alguna duda? Responde a este correo.',
    }) };
  });
  const clave = `mentorias-${createHash('sha256').update(JSON.stringify([asunto, titulo, parrafos, correos])).digest('hex').slice(0, 40)}`;
  const r = await enviarCorreosLote(lote, clave);
  console.log('Aviso de mentorías', asunto, 'enviados:', r.enviados, 'fallidos:', r.fallidos.length);
  return NextResponse.json({ ok: !r.fallidos.length, ...r });
}
