import type { Metadata } from 'next';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { stripeActivo } from '@/lib/stripe';
import { AVISO_MIGRACION, faltaMigracion } from '@/lib/bd';
import { ajustesMembresia, periodoTexto } from '@/lib/ajustes';
import { ESTADO_MEMBRESIA, ORIGEN_MEMBRESIA, vigente, type Membresia } from '@/lib/membresia';
import { precioTexto } from '@/lib/eventos/formato';
import AjustesMembresiaForm, { ActivarMiembro, QuitarMiembro } from '@/components/admin/AjustesMembresiaForm';

export const metadata: Metadata = { title: 'Membresía | Administración' };
export const dynamic = 'force-dynamic';

const fecha = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'America/New_York' }).format(new Date(d));

export default async function MembresiaAdminPage() {
  const admin = supabaseAdmin();
  const [ajustes, { data, error }] = await Promise.all([
    ajustesMembresia(),
    admin ? admin.from('membresias').select('*').order('actualizado_en', { ascending: false }).limit(500) : Promise.resolve({ data: null, error: null }),
  ]);
  const miembros = (data as Membresia[]) ?? [];
  const activos = miembros.filter(m => vigente(m));
  const porTarjeta = activos.filter(m => m.origen === 'stripe').length;

  return <>
    <header className="admin-cabecera">
      <h1>Membresía</h1>
      <p>Material exclusivo y descuentos para los miembros. Se paga con tarjeta cada {periodoTexto(ajustes.intervalo)} y se renueva sola; el alumno la cancela cuando quiera desde su portal.</p>
    </header>
    {faltaMigracion(error) && <p className="auth-error" role="alert">{AVISO_MIGRACION}</p>}

    <section className="cifras" aria-label="Cifras de la membresía">
      <div className="cifra"><span>Miembros activos</span><strong>{activos.length}</strong><small>{porTarjeta} con tarjeta · {activos.length - porTarjeta} a mano o YouTube</small></div>
      <div className="cifra"><span>Valor</span><strong>{ajustes.precio_centavos ? precioTexto(ajustes.precio_centavos) : '—'}</strong><small>{ajustes.activa ? `Abierta · cada ${periodoTexto(ajustes.intervalo)}` : 'Cerrada: no se puede comprar'}</small></div>
      <div className="cifra"><span>Ingreso recurrente aprox.</span><strong>{precioTexto(porTarjeta * ajustes.precio_centavos)}</strong><small>Por {periodoTexto(ajustes.intervalo)}, con el valor actual</small></div>
    </section>

    <AjustesMembresiaForm inicial={ajustes} stripe={stripeActivo} />

    <section className="admin-panel">
      <h2>Miembros ({miembros.length})</h2>
      <ActivarMiembro />
      {miembros.length === 0 ? <p className="admin-vacio">Todavía no hay miembros.</p>
        : <div className="admin-tabla-contenedor"><table className="admin-tabla">
          <thead><tr><th>Nombre</th><th>Origen</th><th>Estado</th><th>Vence o se renueva</th><th></th></tr></thead>
          <tbody>{miembros.map(m => {
            const activo = vigente(m);
            return <tr key={m.id}>
              <td data-titulo="Nombre"><strong>{m.nombre || '—'}</strong><small><a href={`mailto:${m.correo}`}>{m.correo}</a></small>{m.nota && <small>{m.nota}</small>}</td>
              <td data-titulo="Origen">{ORIGEN_MEMBRESIA[m.origen]}</td>
              <td data-titulo="Estado"><span className={`admin-insignia ${activo ? 'es-aprobada' : 'es-rechazada'}`}>{activo ? 'Activa' : m.estado === 'activa' ? 'Vencida' : ESTADO_MEMBRESIA[m.estado]}</span>
                {activo && m.cancelar_al_final && <small>No se renovará</small>}</td>
              <td data-titulo="Vence">{m.vence_en ? fecha(m.vence_en) : 'Sin vencimiento'}{m.origen === 'stripe' && activo && !m.cancelar_al_final && <small>Se renueva sola</small>}</td>
              <td>{activo && !(m.origen === 'stripe' && m.cancelar_al_final) && <QuitarMiembro usuarioId={m.usuario_id} nombre={m.nombre || m.correo} stripe={m.origen === 'stripe'} />}</td>
            </tr>;
          })}</tbody>
        </table></div>}
    </section>
  </>;
}
