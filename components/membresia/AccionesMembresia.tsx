'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowRight, CreditCard, RotateCcw, XCircle } from 'lucide-react';
import { cambiarRenovacion, portalDePagos, suscribirme } from '@/app/portal/membresia/acciones';
import { negrilla } from '@/lib/contenido/texto';

type R = Awaited<ReturnType<typeof suscribirme>>;

function useLlamada() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [activa, setActiva] = useState('');
  function llamar(clave: string, accion: () => Promise<R>) {
    setMensaje(null);
    setActiva(clave);
    iniciar(async () => {
      try {
        const r = await accion();
        if (r.ok && 'url' in r) { window.location.href = r.url; return; }
        setMensaje({ ok: r.ok, texto: r.ok ? r.aviso : r.error });
        if (r.ok) router.refresh();
      } catch { setMensaje({ ok: false, texto: 'Se perdió la conexión. Recarga la página e inténtalo de nuevo.' }); }
    });
  }
  const nota = mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{negrilla(mensaje.texto)}</p>;
  return { llamar, pendiente, activa, nota };
}

/** Botón «Hacerme miembro» (abre el pago de Stripe). */
export function BotonSuscribirme({ texto }: { texto: string }) {
  const { llamar, pendiente, nota } = useLlamada();
  return <div className="membresia-accion">
    <button type="button" className="btn btn-gold btn-lg" disabled={pendiente} onClick={() => llamar('s', suscribirme)}>{pendiente ? 'Un momento…' : texto} <ArrowRight aria-hidden="true" /></button>
    {nota}
  </div>;
}

/** Cancelar o reanudar la renovación y cambiar la tarjeta. */
export function GestionMembresia({ cancelada }: { cancelada: boolean }) {
  const { llamar, pendiente, activa, nota } = useLlamada();
  return <div className="membresia-accion">
    <div className="evento-pago-botones">
      <button type="button" className="btn btn-outline btn-sm" disabled={pendiente} onClick={() => llamar('tarjeta', portalDePagos)}>
        <CreditCard size={16} aria-hidden="true" /> {pendiente && activa === 'tarjeta' ? 'Abriendo…' : 'Cambiar tarjeta y ver recibos'}</button>
      {cancelada
        ? <button type="button" className="btn btn-green btn-sm" disabled={pendiente} onClick={() => llamar('reanudar', () => cambiarRenovacion(false))}><RotateCcw size={16} aria-hidden="true" /> Seguir con mi membresía</button>
        : <button type="button" className="btn btn-outline btn-sm es-peligro" disabled={pendiente}
          onClick={() => { if (confirm('¿Cancelar tu membresía? Seguirá activa hasta el final del periodo que ya pagaste y no se volverá a cobrar.')) llamar('cancelar', () => cambiarRenovacion(true)); }}>
          <XCircle size={16} aria-hidden="true" /> Cancelar mi membresía</button>}
    </div>
    {nota}
  </div>;
}
