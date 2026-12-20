'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowRight, CheckCircle2, Clock3, Lock, X } from 'lucide-react';
import { iniciarInscripcion, inscribirGratis, unirseListaEspera } from '@/app/portal/eventos/acciones';
import type { SaldoDisponible } from '@/lib/creditos';
import UsarSaldo from './UsarSaldo';
import { negrilla } from '@/lib/contenido/texto';

export type EstadoUsuario = 'ninguno' | 'pagada' | 'verificacion' | 'preinscrita' | 'espera';
type Modo = 'stripe' | 'preinscripcion' | 'gratis';

/**
 * Inscripción a un evento. El valor solo aparece al pulsar «Reserva tu lugar».
 * Nunca se muestra cuántos cupos quedan: solo si hay o no.
 * Modos: pago con Stripe dentro de la plataforma, evento gratis o preinscripción (sin Stripe). No hay pago por enlace.
 */
export default function Inscripcion({ eventoId, precio, hayCupo, abierta, modo, estado, boton = 'Reserva tu cupo', bloqueo, aPagar, saldo, notasPrecio = [], etiquetaPrecio = 'Valor del evento' }: {
  eventoId: string; precio: string; hayCupo: boolean; abierta: boolean; modo: Modo;
  estado: EstadoUsuario; boton?: string;
  /** Grupo con prioridad para la lista de espera: mensaje para quien aún no puede comprar. */
  bloqueo?: string;
  /** Lo que se paga con el descuento de miembro, sin usar el saldo a favor (solo si cambia el precio). */
  aPagar?: { texto: string; centavos: number };
  /** Saldo a favor que el alumno puede elegir usar en este pago. */
  saldo?: SaldoDisponible;
  notasPrecio?: string[];
  etiquetaPrecio?: string;
}) {
  const router = useRouter();
  const [abiertoPanel, setAbiertoPanel] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [listo, setListo] = useState<EstadoUsuario | null>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [usarSaldo, setUsarSaldo] = useState(true);
  const [pendiente, iniciar] = useTransition();
  const actual = listo ?? estado;
  // Lo que se paga al final: con el saldo a favor si el alumno lo eligió.
  const conSaldo = Boolean(saldo) && usarSaldo;
  const total = conSaldo ? saldo!.aPagar : aPagar;
  const totalTexto = total?.texto ?? precio;

  if (actual === 'pagada') return <p className="evento-estado es-ok"><CheckCircle2 size={20} aria-hidden="true" /> Ya tienes tu cupo en este evento.</p>;
  if (actual === 'verificacion') return <div className="evento-inscripcion">
    <p className="evento-estado es-verificacion"><Clock3 size={20} aria-hidden="true" /> Pago en verificación</p>
    <p className="evento-nota">Tu cupo queda apartado mientras confirmamos tu pago. Te escribiremos al correo en cuanto esté listo.</p>
  </div>;
  if (!abierta) return <p className="evento-estado es-cerrado"><Lock size={20} aria-hidden="true" /> Las inscripciones están cerradas.</p>;
  // Con los cupos llenos se muestra «Cupos agotados» (no «Muy pronto para todos»).
  if (bloqueo && hayCupo) return <div className="evento-inscripcion">
    <p className="evento-estado es-cerrado"><Lock size={20} aria-hidden="true" /> Muy pronto para todos</p>
    <p className="evento-nota">{bloqueo}</p>
  </div>;

  function ejecutar(accion: () => ReturnType<typeof iniciarInscripcion>, siOk?: EstadoUsuario) {
    setMensaje(null);
    iniciar(async () => {
      const r = await accion();
      if (r.ok && 'url' in r) { window.location.href = r.url; return; }
      if (r.ok) {
        setAbiertoPanel(false);
        const nuevo = ('estado' in r && r.estado) || siOk;
        if (nuevo) setListo(nuevo); else setMensaje({ ok: true, texto: r.aviso });
        // Con el cupo confirmado, la página muestra el acceso a la clase.
        if (nuevo === 'pagada') router.refresh();
        return;
      }
      setMensaje({ ok: false, texto: r.error });
    });
  }

  if (!hayCupo || actual === 'espera') return <div className="evento-inscripcion">
    <p className="evento-estado es-agotado"><X size={20} aria-hidden="true" /> Cupos agotados</p>
    {actual === 'espera'
      ? <p className="evento-nota">Estás en la lista de espera. Si se libera un cupo, te escribiremos.</p>
      : <button type="button" className="btn btn-outline" disabled={pendiente} onClick={() => ejecutar(() => unirseListaEspera(eventoId), 'espera')}>{pendiente ? 'Un momento…' : 'Avisarme si se libera un cupo'}</button>}
    {mensaje && !mensaje.ok && <p className="auth-error" role="alert">{negrilla(mensaje.texto)}</p>}
  </div>;

  const politica = <label className="check"><input type="checkbox" checked={acepta} onChange={e => setAcepta(e.target.checked)} /> <span>Acepto la <Link href="/reembolsos" target="_blank">política de reembolsos</Link> y entiendo que es un evento educativo, no asesoría financiera.</span></label>;

  return <div className="evento-inscripcion">
    <p className="evento-estado es-disponible"><CheckCircle2 size={20} aria-hidden="true" /> Cupos disponibles</p>
    {actual === 'preinscrita' && modo === 'preinscripcion'
      ? <p className="evento-nota">Ya estás preinscrito. Te avisaremos por correo en cuanto se habilite el pago.</p>
      : !abiertoPanel
        ? <button type="button" className="btn btn-green btn-lg" onClick={() => setAbiertoPanel(true)}>{actual === 'preinscrita' ? 'Completar mi pago' : boton} <ArrowRight aria-hidden="true" /></button>
        : <div className="evento-pago" role="region" aria-label="Inscripción">
          <p className="evento-pago-etiqueta">{etiquetaPrecio}</p>
          <p className="evento-pago-precio">{modo === 'stripe' && totalTexto !== precio ? <><s>{precio}</s> {totalTexto}</> : precio} {modo !== 'gratis' && <small>USD · pago único</small>}</p>
          {modo === 'stripe' && notasPrecio.map(n => <p key={n} className="evento-nota evento-descuento">{n}</p>)}
          {modo === 'stripe' && saldo && <UsarSaldo saldo={saldo} usar={usarSaldo} cambiar={setUsarSaldo} />}

          {modo === 'gratis' && <>
            <p className="evento-nota">Este evento es gratuito. Al inscribirte queda tu cupo y te llega un correo con los detalles.</p>
            <label className="check"><input type="checkbox" checked={acepta} onChange={e => setAcepta(e.target.checked)} /> <span>Entiendo que es un evento educativo, no asesoría financiera.</span></label>
            <div className="evento-pago-botones">
              <button type="button" className="btn btn-green btn-lg" disabled={!acepta || pendiente} onClick={() => ejecutar(() => inscribirGratis(eventoId), 'pagada')}>{pendiente ? 'Un momento…' : 'Inscribirme gratis'} <ArrowRight aria-hidden="true" /></button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbiertoPanel(false)} disabled={pendiente}>Cancelar</button>
            </div>
          </>}

          {modo === 'stripe' && <>
            {total?.centavos === 0
              ? <p className="evento-nota"><CheckCircle2 size={16} aria-hidden="true" /> No necesitas tarjeta: tu cupo queda confirmado al instante.</p>
              : <p className="evento-nota"><Lock size={16} aria-hidden="true" /> Pago seguro con tarjeta de crédito o débito, Apple Pay o Google Pay, a través de Stripe. Tu cupo queda apartado mientras pagas.</p>}
            {politica}
            <div className="evento-pago-botones">
              <button type="button" className="btn btn-green btn-lg" disabled={!acepta || pendiente} onClick={() => ejecutar(() => iniciarInscripcion(eventoId, conSaldo))}>{pendiente ? 'Un momento…' : total?.centavos === 0 ? (conSaldo ? 'Confirmar con mi saldo a favor' : 'Confirmar mi cupo') : `Pagar ${totalTexto}`} <ArrowRight aria-hidden="true" /></button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbiertoPanel(false)} disabled={pendiente}>Cancelar</button>
            </div>
          </>}

          {modo === 'preinscripcion' && <>
            <p className="evento-nota"><Clock3 size={16} aria-hidden="true" /> Los pagos se habilitarán muy pronto. Preinscríbete y te avisaremos por correo para que completes tu pago aquí mismo.</p>
            {politica}
            <div className="evento-pago-botones">
              <button type="button" className="btn btn-green btn-lg" disabled={!acepta || pendiente} onClick={() => ejecutar(() => iniciarInscripcion(eventoId), 'preinscrita')}>{pendiente ? 'Un momento…' : 'Preinscribirme'} <ArrowRight aria-hidden="true" /></button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAbiertoPanel(false)} disabled={pendiente}>Cancelar</button>
            </div>
          </>}
        </div>}
    {mensaje && <p className={mensaje.ok ? 'auth-ok' : 'auth-error'} role={mensaje.ok ? 'status' : 'alert'}>{negrilla(mensaje.texto)}</p>}
  </div>;
}
