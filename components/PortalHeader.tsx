'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, Clapperboard, FolderDown, Home, LayoutDashboard, LifeBuoy, LogOut } from 'lucide-react';
import Brand from './Brand';
import { borrarAlumno } from '@/lib/alumno';
import { supabaseNavegador } from '@/lib/supabase/cliente';

export default function PortalHeader({ logo, nombre, admin, nuevos = 0 }: { logo: string; nombre: string; admin?: boolean; nuevos?: number }) {
  const path = usePathname();
  const router = useRouter();
  async function salir(ev: React.MouseEvent) {
    ev.preventDefault();
    borrarAlumno();
    await supabaseNavegador()?.auth.signOut();
    router.push('/');
    router.refresh();
  }
  return <header className="portal-header">
    <div className="wrap header-inner">
      <Brand href="/portal" logo={logo} nombre={nombre} />
      <nav className="portal-nav" aria-label="Navegación del portal">
        <Link href="/portal" className="portal-nav-home" aria-current={path === '/portal' ? 'page' : undefined}><Home size={20} aria-hidden="true" /> <span>Inicio<span className="solo-ancho"> del portal</span></span></Link>
        <Link href="/portal/eventos" aria-current={path.startsWith('/portal/eventos') ? 'page' : undefined}><span className="portal-nav-icono"><CalendarDays size={20} aria-hidden="true" />{nuevos > 0 && <span className="portal-nav-nuevo" aria-hidden="true">{nuevos}</span>}</span> <span>Eventos</span>{nuevos > 0 && <span className="sr-only"> ({nuevos === 1 ? '1 resumen nuevo' : `${nuevos} resúmenes nuevos`})</span>}</Link>
        <Link href="/portal/talleres" aria-current={path.startsWith('/portal/talleres') ? 'page' : undefined}><Clapperboard size={20} aria-hidden="true" /> <span>Talleres</span></Link>
        <Link href="/portal/biblioteca" aria-current={path === '/portal/biblioteca' ? 'page' : undefined}><FolderDown size={20} aria-hidden="true" /> <span>Recursos</span></Link>
        <Link href="/portal/soporte" aria-current={path.startsWith('/portal/soporte') ? 'page' : undefined}><LifeBuoy size={20} aria-hidden="true" /> <span>Soporte</span></Link>
        {admin && <Link href="/admin"><LayoutDashboard size={20} aria-hidden="true" /> <span>Admin<span className="solo-ancho">istración</span></span></Link>}
        <a href="/" className="portal-nav-out" onClick={salir}><LogOut size={20} aria-hidden="true" /> <span>Salir</span></a>
      </nav>
    </div>
  </header>;
}
