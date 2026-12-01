import type { Metadata } from 'next';
import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';
import AuthLayout from '@/components/AuthLayout';
import { getContenido } from '@/lib/contenido';
import { envioPropio } from '@/lib/correo/enviar';

export const metadata: Metadata = { title: 'Registro gratuito | Diana Gamboa', description: 'Crea tu cuenta gratuita y entra al Portal del Alumno de Diana Gamboa: clases, lives y recursos para aprender a leer el mercado.', alternates: { canonical: '/registro' } };
export default async function Page() {
  const { acceso: a } = await getContenido();
  return <AuthLayout title={a.registroTitulo} subtitle={a.registroTexto}>
    <Suspense><AuthForm mode="registro" envioPropio={envioPropio} confirmacion={{ titulo: a.confirmacionTitulo, texto: a.confirmacionTexto }} /></Suspense>
  </AuthLayout>;
}
