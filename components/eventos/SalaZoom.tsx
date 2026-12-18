'use client';

import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

type ElementoCompleto = HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type DocCompleto = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };

/**
 * La sala de Zoom dentro de la web (marco aislado para que Zoom no afecte el diseño de la página).
 * «Pantalla completa» usa la del navegador cuando existe; en iPhone (Safari no la permite fuera de un video)
 * la sala ocupa toda la pantalla del celular y aparece «Salir de pantalla completa».
 */
export default function SalaZoom({ slug, token }: { slug: string; token?: string }) {
  const caja = useRef<ElementoCompleto>(null);
  const [completa, setCompleta] = useState(false);
  const [simulada, setSimulada] = useState(false);

  useEffect(() => {
    const d = document as DocCompleto;
    const cambio = () => setCompleta(Boolean(d.fullscreenElement || d.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', cambio);
    document.addEventListener('webkitfullscreenchange', cambio);
    return () => { document.removeEventListener('fullscreenchange', cambio); document.removeEventListener('webkitfullscreenchange', cambio); };
  }, []);

  // En la pantalla completa simulada la página de atrás no se desplaza.
  useEffect(() => {
    if (!simulada) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setSimulada(false); };
    window.addEventListener('keydown', tecla);
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', tecla); };
  }, [simulada]);

  async function alternar() {
    const d = document as DocCompleto;
    if (simulada) { setSimulada(false); return; }
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
      return;
    }
    const el = caja.current;
    try {
      if (el?.requestFullscreen) { await el.requestFullscreen(); return; }
      if (el?.webkitRequestFullscreen) { await el.webkitRequestFullscreen(); return; }
    } catch { /* el navegador no la permite: se usa la simulada */ }
    setSimulada(true);
  }

  const activa = completa || simulada;
  return <div ref={caja} className={`sala-zoom${simulada ? ' sala-zoom-completa' : ''}${completa ? ' sala-zoom-nativa' : ''}`}>
    <button type="button" className={`btn sala-completa${activa ? ' es-activa' : ''}`} onClick={alternar}>
      {activa ? <><Minimize2 size={20} aria-hidden="true" /> Salir de pantalla completa</> : <><Maximize2 size={20} aria-hidden="true" /> Ver la clase en pantalla completa</>}
    </button>
    <iframe src={`/zoom/sala.html?evento=${encodeURIComponent(slug)}${token ? `&t=${encodeURIComponent(token)}` : ''}`} title="Sala de clase"
      allow="camera; microphone; display-capture; fullscreen; autoplay; clipboard-write" allowFullScreen />
  </div>;
}
