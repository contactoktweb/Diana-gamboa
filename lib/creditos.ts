import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';

/*
 * Saldo a favor (créditos) de cada alumno: se da en lugar de una devolución y se usa
 * automáticamente en la siguiente compra (clases y talleres). Montos en centavos de dólar.
 */

/** Saldo disponible (0 si la tabla aún no existe). */
export async function saldoDe(usuarioId: string) {
  const admin = supabaseAdmin();
  if (!admin) return 0;
  const { data, error } = await admin.from('creditos').select('monto_centavos').eq('usuario_id', usuarioId);
  if (error) return 0;
  return Math.max(0, (data ?? []).reduce((s, f) => s + Number(f.monto_centavos ?? 0), 0));
}

/**
 * Cuánto saldo se puede usar en una compra: todo el precio si alcanza; si no, lo que haya,
 * dejando al menos US$0.50 por pagar con tarjeta (el mínimo que acepta Stripe).
 */
export function creditoAplicable(precio: number, saldo: number) {
  if (precio <= 0 || saldo <= 0) return 0;
  if (saldo >= precio) return precio;
  return Math.max(0, Math.min(saldo, precio - 50));
}

/** Descuenta saldo para una compra (una sola vez por referencia). Devuelve cuánto se usó. */
export async function usarCredito(usuarioId: string, monto: number, motivo: string, referencia: string) {
  const admin = supabaseAdmin();
  if (!admin || monto <= 0) return 0;
  const { data, error } = await admin.rpc('usar_credito', { p_usuario: usuarioId, p_monto: monto, p_motivo: motivo, p_referencia: referencia });
  if (error) {
    // Ya se había usado saldo en esta misma compra.
    if (/duplicate|unique/i.test(error.message)) {
      const { data: previo } = await admin.from('creditos').select('monto_centavos').eq('referencia', referencia).eq('tipo', 'uso').maybeSingle();
      return Math.abs(Number(previo?.monto_centavos ?? 0));
    }
    console.error('No se pudo usar el saldo a favor', error.message);
    return 0;
  }
  return Number(data ?? 0);
}

/** Devuelve el saldo usado en una compra que no se completó (no hace nada si ya se devolvió). */
export async function reintegrarCredito(referencia: string, motivo = 'Compra no completada') {
  const admin = supabaseAdmin();
  if (!admin) return 0;
  const { data, error } = await admin.rpc('reintegrar_credito', { p_referencia: referencia, p_motivo: motivo });
  if (error) { if (!/does not exist|schema cache/i.test(error.message)) console.error('No se pudo devolver el saldo', error.message); return 0; }
  return Number(data ?? 0);
}

export interface MovimientoCredito { id: string; monto_centavos: number; tipo: 'abono' | 'uso' | 'reintegro' | 'ajuste'; motivo: string; creado_en: string }

/** Últimos movimientos del saldo de un alumno. */
export async function movimientosDe(usuarioId: string, limite = 20): Promise<MovimientoCredito[]> {
  const admin = supabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin.from('creditos').select('id, monto_centavos, tipo, motivo, creado_en').eq('usuario_id', usuarioId).order('creado_en', { ascending: false }).limit(limite);
  return error ? [] : (data as MovimientoCredito[]) ?? [];
}

export const TIPO_CREDITO: Record<MovimientoCredito['tipo'], string> = { abono: 'Saldo a favor', uso: 'Usado en una compra', reintegro: 'Devuelto (compra no completada)', ajuste: 'Ajuste' };
