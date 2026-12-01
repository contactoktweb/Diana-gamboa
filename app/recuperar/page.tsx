import type { Metadata } from 'next';
import { SIN_INDEXAR } from '@/lib/seo';
import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';
import AuthLayout from '@/components/AuthLayout';
import { getContenido } from '@/lib/contenido';
import { envioPropio } from '@/lib/correo/enviar';

export const metadata: Metadata = { title: 'Recuperar contraseña | Diana Gamboa', description: 'Recupera el acceso a tu cuenta de la academia de Diana Gamboa.', alternates: { canonical: '/recuperar' }, ...SIN_INDEXAR };
export default async function Page() {
  const { acceso: a } = await getContenido();
  return <AuthLayout title={a.recuperarTitulo} subtitle={a.recuperarTexto}>
    <Suspense><AuthForm mode="recuperar" envioPropio={envioPropio} /></Suspense>
  </AuthLayout>;
}
