import type { Metadata } from 'next';
import { SIN_INDEXAR } from '@/lib/seo';
import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';
import AuthLayout from '@/components/AuthLayout';
import { getContenido } from '@/lib/contenido';
import { envioPropio } from '@/lib/correo/enviar';

export const metadata: Metadata = { title: 'Iniciar sesión | Diana Gamboa', description: 'Entra a tu Portal del Alumno de la academia de Diana Gamboa.', alternates: { canonical: '/ingresar' }, ...SIN_INDEXAR };
export default async function Page() {
  const { acceso: a } = await getContenido();
  return <AuthLayout title={a.ingresarTitulo} subtitle={a.ingresarTexto}>
    <Suspense><AuthForm mode="ingresar" envioPropio={envioPropio} /></Suspense>
  </AuthLayout>;
}
