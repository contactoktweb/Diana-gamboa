import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ChevronRight, Wallet } from 'lucide-react';
import MiCuenta from '@/components/MiCuenta';
import Hora from '@/components/soporte/Hora';
import { getSesion } from '@/lib/sesion';
import { supabaseActivo } from '@/lib/supabase/config';
import { movimientosDe, saldoDe, TIPO_CREDITO } from '@/lib/creditos';
import { precioTexto } from '@/lib/eventos/formato';

export const metadata: Metadata = { title: 'Mi cuenta | Portal del Alumno' };

export default async function CuentaPage() {
  if (!supabaseActivo) redirect('/portal');
  const sesion = await getSesion();
  if (!sesion?.perfil) redirect('/ingresar?next=/portal/cuenta');
  // Saldo a favor: la sección aparece solo si la persona alguna vez tuvo saldo.
  const [saldo, movimientos] = await Promise.all([saldoDe(sesion.id), movimientosDe(sesion.id, 12)]);
  return <>
    <section className="lesson-head">
      <div className="wrap">
        <nav className="breadcrumb" aria-label="Estás aquí">
          <Link href="/portal" className="back-link"><ArrowLeft size={18} aria-hidden="true" /> Inicio del portal</Link>
          <ChevronRight size={16} aria-hidden="true" />
          <span aria-current="page">Mi cuenta</span>
        </nav>
        <div className="lesson-title"><div><h1>Mi cuenta</h1></div></div>
        <p className="lead-sm">Tus datos, tus preferencias de correo y algunas preguntas opcionales para conocerte mejor.</p>
      </div>
    </section>
    <div className="wrap lesson-body">
      {movimientos.length > 0 && <section id="saldo" className="cuenta-saldo" aria-labelledby="saldo-titulo">
        <h2 id="saldo-titulo"><Wallet size={22} aria-hidden="true" /> Tu saldo a favor: {precioTexto(saldo)}</h2>
        <p className="evento-nota">{saldo > 0
          ? <>Puedes usarlo al pagar clases privadas, talleres o eventos: al pagar, marca <strong>Usar mi saldo a favor</strong> y verás cuánto se descuenta.</>
          : 'Ya usaste todo tu saldo. Aquí queda el historial.'}</p>
        <ul className="cuenta-movimientos">{movimientos.map(m => <li key={m.id}>
          <span><strong>{TIPO_CREDITO[m.tipo]}</strong>{m.motivo && <small>{m.motivo}</small>}<small><Hora iso={m.creado_en} /></small></span>
          <span className={m.monto_centavos > 0 ? 'credito-mas' : 'credito-menos'}>{m.monto_centavos > 0 ? '+' : '−'}{precioTexto(Math.abs(m.monto_centavos))}</span>
        </li>)}</ul>
      </section>}
      <MiCuenta perfil={sesion.perfil} />
    </div>
  </>;
}
