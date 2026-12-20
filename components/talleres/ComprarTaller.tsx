'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { comprarTaller } from '@/app/portal/talleres/acciones';
import type { SaldoDisponible } from '@/lib/creditos';
import UsarSaldo from '@/components/eventos/UsarSaldo';
import { negrilla } from '@/lib/contenido/texto';

/**
 * Compra de un taller grabado: con tarjeta en Stripe, o directa si el saldo a favor lo cubre.
 * «aPagar»: el valor con el descuento de miembro, sin usar el saldo. «tarjeta»: si el pago con Stripe está activo.
 */
export default function ComprarTaller({ tallerId, precio, aPagar, notas = [], saldo, tarjeta = true }: {
  tallerId: string; precio: string; aPagar: { texto: string; centavos: number }; notas?: string[]; saldo?: SaldoDisponible; tarjeta?: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [usarSaldo, setUsarSaldo] = useState(true);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  // Sin pago con tarjeta, el saldo es la única forma de pagar.
  const conSaldo = Boolean(saldo) && (usarSaldo || !tarjeta);
  const total = conSaldo ? saldo!.aPagar : aPagar;

  function comprar() {
    setMensaje(null);
    iniciar(async () => {
      try {
        const r = await comprarTaller(tallerId, conSaldo);
        if (r.ok && 'url' in r) { window.location.href = r.url; return; }
        if (r.ok) { setMensaje({ ok: true, texto: r.aviso }); router.refresh(); return; }
        setMensaje({ ok: false, texto: r.error });
      } catch {
        setMensaje({ ok: false, texto: 'Se perdió la conexión. Recarga la página e inténtalo de nuevo.' });
      }
    });
  }

  return <div className="evento-pago taller-compra">
    <p className="evento-pago-etiqueta">Valor del taller</p>
    <p className="evento-pago-precio">{total.texto !== precio ? <><s>{precio}</s> {total.texto}</> : precio} <small>USD · pago único · acceso para siempre</small></p>
    {notas.map(n => <p key={n} className="evento-nota evento-descuento">{n}</p>)}
    {saldo && <UsarSaldo saldo={saldo} usar={conSaldo} cambiar={setUsarSaldo} fijo={!tarjeta} />}
    <div className="evento-pago-botones">
      <button type="button" className="btn btn-green btn-lg" disabled={pendiente} onClick={comprar}>
        {pendiente ? 'Un momento…' : total.centavos === 0 ? (conSaldo ? 'Obtener con mi saldo a favor' : 'Obtener el taller') : `Comprar por ${total.texto}`} <ArrowRight aria-hidden="true" /></button>
    </div>
    {total.centavos === 0
      ? <p className="evento-nota"><CheckCircle2 size={16} aria-hidden="true" /> No necesitas tarjeta: el video y el PDF quedan en tu portal al instante.</p>
      : <p className="evento-nota"><Lock size={16} aria-hidden="true" /> Pago seguro con Stripe. Al pagar, el video y el PDF quedan en tu portal.</p>}
    {mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{negrilla(mensaje.texto)}</p>}
  </div>;
}
