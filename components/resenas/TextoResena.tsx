'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/** Renglones que se ven antes de «Leer completa» (mismo número que en .resena-texto.es-corto). */
const RENGLONES = 6;
const LETRAS_POR_RENGLON = 36;

/** Comentario de una reseña: los largos se recortan para que todas las tarjetas se lean de un vistazo. */
export default function TextoResena({ texto, nombre }: { texto: string; nombre: string }) {
  const id = useId();
  const [abierta, setAbierta] = useState(false);
  const limpio = texto.trim().replace(/\s*\n\s*/g, '\n');
  const renglones = limpio.split('\n').reduce((n, l) => n + Math.ceil(l.length / LETRAS_POR_RENGLON), 0);
  // Con un solo renglón de más no vale la pena recortar.
  const larga = renglones > RENGLONES + 1;
  return <>
    <p id={id} className={`resena-texto${larga && !abierta ? ' es-corto' : ''}`}>{abierta ? limpio.replace(/\n/g, '\n\n') : limpio}</p>
    {larga && <button type="button" className="resena-leer" aria-expanded={abierta} aria-controls={id} aria-label={`${abierta ? 'Ver menos' : 'Leer completa'}: opinión de ${nombre}`} onClick={() => setAbierta(!abierta)}>
      {abierta ? 'Ver menos' : 'Leer completa'} <ChevronDown size={18} aria-hidden="true" />
    </button>}
  </>;
}
