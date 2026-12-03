'use client';

import { Wallet } from 'lucide-react';
import type { SaldoDisponible } from '@/lib/creditos';

/**
 * Casilla «Usar mi saldo a favor» al pagar una clase, un evento o un taller.
 * Viene marcada; el alumno la desmarca si prefiere guardar su saldo y pagar todo con tarjeta.
 * «fijo»: sin pago con tarjeta disponible, el saldo es la única forma de pagar.
 */
export default function UsarSaldo({ saldo, usar, cambiar, fijo = false }: { saldo: SaldoDisponible; usar: boolean; cambiar: (usar: boolean) => void; fijo?: boolean }) {
  const cubreTodo = saldo.aPagar.centavos === 0;
  return <label className={`check usar-saldo${usar ? ' es-activo' : ''}`}>
    <input type="checkbox" checked={usar} disabled={fijo} onChange={e => cambiar(e.target.checked)} />
    <span>
      <strong><Wallet size={18} aria-hidden="true" /> Usar mi saldo a favor</strong>
      <small>{usar
        ? <>Tienes {saldo.disponible}: {cubreTodo ? <>se usan {saldo.usa} y no pagas nada con tarjeta.</> : <>se descuentan {saldo.usa} y pagas {saldo.aPagar.texto} con tarjeta.</>}</>
        : <>Tienes {saldo.disponible}. {cubreTodo ? 'Márcalo para pagar con tu saldo, sin tarjeta' : <>Márcalo para descontar {saldo.usa} de este pago</>}; si no, queda guardado para otra compra.</>}
      </small>
    </span>
  </label>;
}
