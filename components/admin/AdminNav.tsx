'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, Clapperboard, Crown, ExternalLink, FilePenLine, LayoutDashboard, LifeBuoy, LogOut, Mail, Menu, MessageSquareQuote, MonitorPlay, Trophy, UserRound, Users, Wallet, X } from 'lucide-react';
import { supabaseNavegador } from '@/lib/supabase/cliente';

type Pendiente = 'soporte' | 'resenas' | 'privadas';
const ENLACES: { href: string; texto: string; icono: typeof Users; pendiente?: Pendiente }[] = [
  { href: '/admin', texto: 'Resumen', icono: LayoutDashboard },
  { href: '/admin/contenido', texto: 'Contenido de la web', icono: FilePenLine },
  { href: '/admin/academia', texto: 'Clases y recursos', icono: MonitorPlay },
  { href: '/admin/eventos', texto: 'Eventos', icono: CalendarDays },
  { href: '/admin/clases-privadas', texto: 'Mentorías 1:1', icono: UserRound, pendiente: 'privadas' },
  { href: '/admin/talleres', texto: 'Talleres grabados', icono: Clapperboard },
  { href: '/admin/membresia', texto: 'Membresía', icono: Crown },
  { href: '/admin/alumnos', texto: 'Alumnos', icono: Users },
  { href: '/admin/soporte', texto: 'Soporte', icono: LifeBuoy, pendiente: 'soporte' },
  { href: '/admin/resenas', texto: 'Reseñas', icono: MessageSquareQuote, pendiente: 'resenas' },
  { href: '/admin/creditos', texto: 'Saldo a favor', icono: Wallet },
  { href: '/admin/reto', texto: 'Resultados del Reto', icono: Trophy },
  { href: '/admin/correos', texto: 'Correos', icono: Mail },
  { href: '/admin/manual', texto: 'Manual de uso', icono: BookOpen },
];

export default function AdminNav({ logo, nombre, pendientes }: { logo: string; nombre: string; pendientes?: Record<Pendiente, number> }) {
  const path = usePathname();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const activo = (href: string) => href === '/admin' ? path === '/admin' : path.startsWith(href);
  const total = pendientes ? pendientes.soporte + pendientes.resenas + pendientes.privadas : 0;
  // Con el menú abierto en el celular, la página de fondo no se mueve y Escape lo cierra.
  useEffect(() => {
    if (!abierto) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    window.addEventListener('keydown', tecla);
    return () => { html.style.overflow = antes; window.removeEventListener('keydown', tecla); };
  }, [abierto]);
  async function salir() {
    await supabaseNavegador()?.auth.signOut();
    router.push('/');
    router.refresh();
  }
  return <aside className={`admin-nav ${abierto ? 'is-open' : ''}`}>
    <div className="admin-nav-top">
      <Link href="/admin" className="admin-logo"><Image src={logo} alt="Diana Gamboa" width={600} height={345} /><span>Administración</span></Link>
      <button type="button" className="admin-menu" onClick={() => setAbierto(v => !v)} aria-expanded={abierto} aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}>{abierto ? <X size={22} /> : <Menu size={22} />}<span>{abierto ? 'Cerrar' : 'Menú'}</span>
        {!abierto && total > 0 && <span className="admin-nav-pendientes" aria-hidden="true">{total}</span>}</button>
    </div>
    <nav aria-label="Administración" onClick={() => setAbierto(false)}>
      {ENLACES.map(({ href, texto, icono: I, pendiente }) => {
        const n = pendiente ? pendientes?.[pendiente] ?? 0 : 0;
        return <Link key={href} href={href} aria-current={activo(href) ? 'page' : undefined}><I size={20} aria-hidden="true" /> {texto}
          {n > 0 && <span className="admin-nav-pendientes" aria-label={`${n} por atender`}>{n}</span>}</Link>;
      })}
      <hr />
      <a href="/" target="_blank" rel="noopener noreferrer"><ExternalLink size={20} aria-hidden="true" /> Ver la web</a>
      <Link href="/portal"><ExternalLink size={20} aria-hidden="true" /> Ver el Portal del Alumno</Link>
      <button type="button" onClick={salir}><LogOut size={20} aria-hidden="true" /> Cerrar sesión</button>
    </nav>
    {nombre && <p className="admin-usuario">Sesión: <strong>{nombre}</strong></p>}
  </aside>;
}
