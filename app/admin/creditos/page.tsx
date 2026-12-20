import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { TIPO_CREDITO, type MovimientoCredito } from '@/lib/creditos';
import { precioTexto } from '@/lib/eventos/formato';
import DarCredito from '@/components/admin/DarCredito';
import Hora from '@/components/soporte/Hora';

export const metadata: Metadata = { title: 'Saldo a favor | Administración' };
export const dynamic = 'force-dynamic';

type Fila = MovimientoCredito & { usuario_id: string; referencia: string | null };

export default async function CreditosPage() {
  const admin = supabaseAdmin();
  if (!admin) return <p className="admin-vacio">Supabase no está conectado.</p>;

  // Todos los movimientos (son pocos): con ellos se calcula el saldo de cada alumno.
  const { data, error } = await admin.from('creditos').select('id, usuario_id, monto_centavos, tipo, motivo, referencia, creado_en').order('creado_en', { ascending: false }).limit(5000);
  const sinTabla = faltaMigracion(error);
  const filas = (data ?? []) as Fila[];
  const saldos = new Map<string, number>();
  for (const f of filas) saldos.set(f.usuario_id, (saldos.get(f.usuario_id) ?? 0) + Number(f.monto_centavos));
  const conSaldo = [...saldos].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
  const recientes = filas.slice(0, 60);
  const usuarios = [...new Set([...conSaldo.map(([u]) => u), ...recientes.map(f => f.usuario_id)])];
  const { data: perfiles } = usuarios.length ? await admin.from('perfiles').select('id, nombre, correo').in('id', usuarios) : { data: [] as { id: string; nombre: string; correo: string }[] };
  const alumno = new Map((perfiles ?? []).map(p => [p.id as string, { nombre: (p.nombre as string) || '', correo: p.correo as string }]));
  const total = conSaldo.reduce((s, [, v]) => s + v, 0);
  const ticket = (ref: string | null) => (ref?.startsWith('ticket:') ? ref.slice(7) : null);

  return <>
    <header className="admin-cabecera">
      <h1>Saldo a favor</h1>
      <p>En lugar de devolver el dinero, puedes darle saldo al alumno: lo usa al pagar clases privadas, talleres y eventos (al pagar elige si lo usa) y lo ve en <strong>Mi cuenta</strong>. Si una compra no se completa, el saldo usado vuelve solo.</p>
    </header>

    {sinTabla && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}

    {!sinTabla && <>
      <section className="admin-panel"><DarCredito abierto /></section>

      <section className="admin-seccion" aria-labelledby="con-saldo">
        <h2 id="con-saldo">Alumnos con saldo {total > 0 && <small>· {precioTexto(total)} en total</small>}</h2>
        {conSaldo.length === 0
          ? <p className="admin-vacio">Nadie tiene saldo a favor por ahora.</p>
          : <div className="admin-tabla-contenedor"><table className="admin-tabla">
            <thead><tr><th>Alumno</th><th>Saldo</th></tr></thead>
            <tbody>{conSaldo.map(([u, s]) => <tr key={u}>
              <td data-titulo="Alumno"><strong>{alumno.get(u)?.nombre || '—'}</strong><small>{alumno.get(u)?.correo ?? 'Cuenta eliminada'}</small></td>
              <td data-titulo="Saldo"><strong>{precioTexto(s)}</strong></td>
            </tr>)}</tbody>
          </table></div>}
      </section>

      <section className="admin-seccion" aria-labelledby="movimientos">
        <h2 id="movimientos">Últimos movimientos</h2>
        {recientes.length === 0
          ? <p className="admin-vacio">Todavía no hay movimientos.</p>
          : <div className="admin-tabla-contenedor"><table className="admin-tabla">
            <thead><tr><th>Fecha</th><th>Alumno</th><th>Movimiento</th><th>Valor</th></tr></thead>
            <tbody>{recientes.map(f => <tr key={f.id}>
              <td data-titulo="Fecha"><Hora iso={f.creado_en} /></td>
              <td data-titulo="Alumno">{alumno.get(f.usuario_id)?.nombre || '—'}<small>{alumno.get(f.usuario_id)?.correo ?? ''}</small></td>
              <td data-titulo="Movimiento">{TIPO_CREDITO[f.tipo]}{f.motivo && <small>{f.motivo}</small>}
                {ticket(f.referencia) && <small><Link href={`/admin/soporte/${ticket(f.referencia)}`}>Ver la consulta de soporte</Link></small>}</td>
              <td data-titulo="Valor" className={f.monto_centavos > 0 ? 'credito-mas' : 'credito-menos'}>{f.monto_centavos > 0 ? '+' : '−'}{precioTexto(Math.abs(f.monto_centavos))}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
    </>}
  </>;
}
