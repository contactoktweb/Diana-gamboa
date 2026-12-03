import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import FormTaller from '@/components/admin/FormTaller';

export default function NuevoTallerPage() {
  return <>
    <p><Link href="/admin/talleres" className="admin-volver"><ArrowLeft size={16} aria-hidden="true" /> Talleres grabados</Link></p>
    <header className="admin-cabecera"><h1>Nuevo taller grabado</h1><p>Primero los datos; al crearlo podrás subir el video y el PDF. Guárdalo oculto hasta que esté listo.</p></header>
    <FormTaller inicial={{ slug: '', titulo: '', resumen: '', contenido: '', portada: '', video_url: '', duracion: '', acceso: 'venta', visible: false, orden: 0, precio: '' }} />
  </>;
}
