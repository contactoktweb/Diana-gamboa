import type { Metadata } from 'next';
import { metaPagina } from '@/lib/seo';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = metaPagina('/reembolsos', 'Política de reembolsos | Diana Gamboa', 'Cuándo y cómo pedir el reembolso de un taller o una sesión con Diana Gamboa, en qué plazos se devuelve el dinero y cómo contactarnos.');
export default function ReembolsosPage() { return <LegalPage title="Política de reembolsos" campo="reembolsos" />; }
