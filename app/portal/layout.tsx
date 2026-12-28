import type { Metadata } from 'next';
import Link from 'next/link';
import PortalHeader from '@/components/PortalHeader';
import AvisoResumenes from '@/components/resumenes/AvisoResumenes';
import { resumenesDelAlumno } from '@/lib/resumenes';
import { getContenido } from '@/lib/contenido';
import { exigirSesion } from '@/lib/sesion';
import { ajustesPrivadas } from '@/lib/ajustes';
import { tieneMentoriaPropia } from '@/lib/mentorias-servidor';
import { supabaseActivo } from '@/lib/supabase/config';

export const metadata: Metadata = { title: 'Portal del Alumno | Diana Gamboa', robots: { index: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [sesion, { global: g, portal }] = await Promise.all([exigirSesion('/portal'), getContenido()]);
  // Resúmenes nuevos (video y PDF de clases ya dadas): aviso flotante y número junto a «Eventos».
  const nuevos = sesion ? (await resumenesDelAlumno(sesion.id, sesion.correo)).filter(r => r.nuevo)
    .map(r => ({ eventoId: r.eventoId, slug: r.slug, titulo: r.titulo, videos: r.videos, pdfs: r.materiales.length })) : [];
  // Mentorías apagadas: el enlace solo le queda a quien ya tiene una.
  const verMentorias = (await ajustesPrivadas()).activas || (sesion ? await tieneMentoriaPropia(sesion.id, sesion.perfil?.correo || sesion.correo) : false);
  return <div className="portal">
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <PortalHeader logo={g.logo} nombre={g.nombreSitio} admin={sesion?.perfil?.rol === 'admin'} nuevos={nuevos.length} />
    <main id="contenido">{children}</main>
    {nuevos.length > 0 && <AvisoResumenes nuevos={nuevos} />}
    <footer className="portal-footer"><div className="wrap">
      <p className="portal-motto">{portal.lema}</p>
      <p>{g.avisoEducativo}</p>
      {supabaseActivo && <nav className="portal-cuenta" aria-label="Más secciones del portal">
        <Link href="/portal/cuenta">Mi cuenta</Link>
        {verMentorias && <Link href="/portal/clases-privadas">Mentorías 1:1</Link>}
        <Link href="/portal/membresia">Membresía</Link>
        <Link href="/portal/soporte">Soporte</Link>
      </nav>}
    </div></footer>
  </div>;
}
