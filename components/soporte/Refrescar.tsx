'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Vuelve a pedir la página cada cierto tiempo (solo si la pestaña está a la vista), para que
 * las respuestas nuevas aparezcan sin recargar. Lo que se está escribiendo no se pierde.
 */
export default function Refrescar({ segundos = 20 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, segundos * 1000);
    const alVolver = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', alVolver); };
  }, [router, segundos]);
  return null;
}
