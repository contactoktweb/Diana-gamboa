import type { Metadata } from 'next';
import { metaPagina } from '@/lib/seo';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = metaPagina('/privacidad', 'Política de privacidad | Diana Gamboa', 'Qué datos recoge la academia de Diana Gamboa, para qué los usa, con quién se comparten y cómo ejercer tus derechos sobre ellos.');
export default function PrivacidadPage() { return <LegalPage title="Política de privacidad" campo="privacidad" />; }
