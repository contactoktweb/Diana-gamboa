import { NextResponse } from 'next/server';
import { conciliarPagosRecientes, resumenPagos } from '@/lib/pagos/conciliar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/*
 * Revisión de pagos de Stripe (también corre dentro del cron diario de recordatorios).
 * Se puede llamar a mano con la cabecera «Authorization: Bearer CRON_SECRET» y ?dias=7 (máximo 90).
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET ?? '';
  if (!secreto || req.headers.get('authorization') !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }
  const dias = Number(new URL(req.url).searchParams.get('dias')) || 3;
  const r = resumenPagos(await conciliarPagosRecientes(dias));
  console.log('Revisión de pagos de Stripe', JSON.stringify(r));
  return NextResponse.json(r);
}
