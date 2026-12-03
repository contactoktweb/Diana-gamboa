'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { comprarTaller } from '@/app/portal/talleres/acciones';

/** Botón de compra de un taller grabado (Stripe, o directo si el saldo a favor lo cubre). */
export default function ComprarTaller({ tallerId, precio, aPagar, notas = [] }: { tallerId: string; precio: string; aPagar: { texto: string; centavos: number }; notas?: string[] }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  function comprar() {
    setMensaje(null);
    iniciar(async () => {
      try {
        const r = await comprarTaller(tallerId);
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
    <p className="evento-pago-precio">{aPagar.texto !== precio ? <><s>{precio}</s> {aPagar.texto}</> : precio} <small>USD · pago único · acceso para siempre</small></p>
    {notas.map(n => <p key={n} className="evento-nota evento-descuento">{n}</p>)}
    <div className="evento-pago-botones">
      <button type="button" className="btn btn-green btn-lg" disabled={pendiente} onClick={comprar}>
        {pendiente ? 'Un momento…' : aPagar.centavos === 0 ? 'Obtener con mi saldo a favor' : `Comprar por ${aPagar.texto}`} <ArrowRight aria-hidden="true" /></button>
    </div>
    <p className="evento-nota"><Lock size={16} aria-hidden="true" /> Pago seguro con Stripe. Al pagar, el video y el PDF quedan en tu portal.</p>
    {mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{mensaje.texto}</p>}
  </div>;
}
