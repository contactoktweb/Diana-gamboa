import 'server-only';
import { ajustesMembresia } from '@/lib/ajustes';
import { conDescuento, esMiembro } from '@/lib/membresia';
import { creditoAplicable, saldoDe } from '@/lib/creditos';
import type { Evento } from './formato';

/**
 * Lo que paga un alumno por un evento: en las clases privadas, los miembros tienen su % de descuento;
 * después, si el alumno elige usarlo, se descuenta su saldo a favor, y el resto se paga con tarjeta.
 * «saldo» es lo que tiene disponible aunque elija no usarlo.
 */
export async function precioEvento(evento: Pick<Evento, 'precio_centavos' | 'privada'>, usuarioId: string | null, usarSaldo = true) {
  const base = evento.precio_centavos;
  let precio = base;
  let descuento = 0;
  if (usuarioId && evento.privada && base > 0) {
    const ajustes = await ajustesMembresia();
    if (ajustes.descuento_privadas > 0 && (await esMiembro(usuarioId))) {
      precio = conDescuento(base, ajustes.descuento_privadas);
      descuento = ajustes.descuento_privadas;
    }
  }
  const saldo = usuarioId && precio > 0 ? await saldoDe(usuarioId) : 0;
  const credito = usarSaldo ? creditoAplicable(precio, saldo) : 0;
  return { base, precio, descuento, saldo, credito, aPagar: precio - credito };
}
