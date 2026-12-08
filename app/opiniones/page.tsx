import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { metaPagina } from '@/lib/seo';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import MigasDePan from '@/components/MigasDePan';
import SigueAprendiendo from '@/components/SigueAprendiendo';
import ListaResenas from '@/components/resenas/ListaResenas';
import { resenasAprobadas } from '@/lib/resenas';

export const metadata: Metadata = metaPagina('/opiniones', 'Opiniones de los alumnos | Diana Gamboa', 'Lo que dicen los alumnos de las clases en vivo, las clases privadas y los talleres de Diana Gamboa. Opiniones reales de personas que tomaron las clases.');
export const dynamic = 'force-dynamic';

/** Reseñas aprobadas de toda la academia (clases, clases 1 a 1 y talleres). */
export default async function OpinionesPage() {
  const resenas = await resenasAprobadas({ limite: 120 });
  return <>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <SiteHeader />
    <main id="contenido" className="evento-publico">
      <section className="lesson-head">
        <div className="wrap">
          <MigasDePan migas={[{ nombre: 'Opiniones', ruta: '/opiniones' }]} className="migas-arriba" />
          <div className="lesson-title"><div><p className="eyebrow">Opiniones</p><h1>Lo que dicen los alumnos</h1></div></div>
          <p className="lead-sm">Opiniones de personas que tomaron las clases en vivo, las clases privadas y los talleres. Solo pueden opinar quienes participaron.</p>
        </div>
      </section>
      <div className="wrap lesson-body">
        {resenas.length
          ? <ListaResenas resenas={resenas} titulo="Todas las opiniones" id="opiniones" />
          : <p className="admin-vacio">Muy pronto verás aquí las opiniones de los alumnos.</p>}
        <p className="resenas-mas"><Link href="/eventos" className="btn btn-green">Ver los próximos eventos <ArrowRight size={18} aria-hidden="true" /></Link></p>
      </div>
    </main>
    <SigueAprendiendo actual="/opiniones" />
    <SiteFooter />
  </>;
}
