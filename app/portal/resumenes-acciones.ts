'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getSesion } from '@/lib/sesion';
import { esId } from '@/lib/bd';
import { COOKIE_VISTOS, guardarVisto } from '@/lib/resumenes';

/**
 * El alumno abrió el resumen de una clase (o pulsó «Ahora no» en el aviso): deja de salir como nuevo.
 * Se refresca el portal para que el número de «Eventos» y la etiqueta «Nuevo» se actualicen.
 */
export async function marcarResumenVisto(eventoId: string): Promise<void> {
  const sesion = await getSesion();
  if (!sesion || !esId(eventoId)) return;
  const guardado = await guardarVisto(sesion.id, eventoId);
  if (!guardado) {
    // Sin la tabla (falta supabase/resumenes-vistos.sql): se recuerda en este navegador por un año.
    const almacen = await cookies();
    let vistos: Record<string, string> = {};
    try { vistos = JSON.parse(almacen.get(COOKIE_VISTOS)?.value ?? '{}') ?? {}; } catch { /* cookie dañada: se reemplaza */ }
    vistos[eventoId] = new Date().toISOString();
    almacen.set(COOKIE_VISTOS, JSON.stringify(vistos), { maxAge: 60 * 60 * 24 * 365, path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' });
  }
  revalidatePath('/portal', 'layout');
}
