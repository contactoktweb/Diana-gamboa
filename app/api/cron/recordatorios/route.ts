import { NextResponse } from 'next/server';
import { ejecutarRecordatorios, simularRecordatorios } from '@/lib/eventos/recordatorios';
import { continuarAvisos } from '@/lib/eventos/avisos';
import { urlDelSitio } from '@/lib/sitio';
import { conciliarPagosRecientes, resumenPagos } from '@/lib/pagos/conciliar';
import { sincronizarEnlacesPago } from '@/lib/eventos/enlace-pago';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/*
 * Recordatorios automáticos de los eventos y aviso de nuevos grupos (a quienes falten). Vercel la llama cada mañana (vercel.json → crons)
 * con la cabecera «Authorization: Bearer CRON_SECRET». Sin esa clave, no hace nada.
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET ?? '';
  if (!secreto || req.headers.get('authorization') !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }
  // Modo simulación (?simular=1): comprueba la clave y muestra lo que se enviaría hoy, sin enviar nada.
  if (new URL(req.url).searchParams.get('simular')) {
    return NextResponse.json({ ok: true, clave: 'correcta', ...(await simularRecordatorios()) });
  }
  const sitio = await urlDelSitio();
  // Primero, la red de seguridad de los pagos: todo cobro de Stripe de los últimos 3 días queda inscrito.
  const pagos = await conciliarPagosRecientes(3).then(resumenPagos).catch(e => ({ error: (e as Error).message }));
  // Enlaces de pago de Stripe de los eventos: desactivados (los eventos se pagan solo en la plataforma).
  const enlaces = await sincronizarEnlacesPago().catch(() => 0);
  const r = { pagos, enlaces, ...(await ejecutarRecordatorios(sitio)), avisos: await continuarAvisos(sitio) };
  console.log('Recordatorios de eventos', JSON.stringify(r));
  return NextResponse.json(r);
}
