import type { Metadata } from 'next';
import { metaPagina } from '@/lib/seo';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = metaPagina('/terminos', 'Términos y condiciones | Diana Gamboa', 'Condiciones de uso de la academia de Diana Gamboa: contenido educativo (no asesoría financiera), cuentas, servicios de pago y prevención de estafas.');
export default function TerminosPage() { return <LegalPage title="Términos y condiciones" campo="terminos" />; }
