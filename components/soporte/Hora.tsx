'use client';

import { useEffect, useState } from 'react';

const OPCIONES: Record<'corta' | 'larga', Intl.DateTimeFormatOptions> = {
  corta: { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  larga: { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' },
};
const formato = (iso: string, tipo: 'corta' | 'larga', zona?: string) => new Intl.DateTimeFormat('es', { ...OPCIONES[tipo], ...(zona ? { timeZone: zona } : {}) }).format(new Date(iso));

/** Fecha y hora en la zona horaria de quien mira (mientras carga, la de Nueva York). */
export default function Hora({ iso, tipo = 'corta' }: { iso: string; tipo?: 'corta' | 'larga' }) {
  const [texto, setTexto] = useState(() => formato(iso, tipo, 'America/New_York'));
  useEffect(() => { try { setTexto(formato(iso, tipo)); } catch { /* se queda la de referencia */ } }, [iso, tipo]);
  return <time dateTime={iso}>{texto}</time>;
}
