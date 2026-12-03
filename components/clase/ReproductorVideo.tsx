'use client';

import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import YouTubeEmbed from '@/components/YouTubeEmbed';
import { videoIncrustable } from '@/lib/video';

/**
 * Video de una clase o un taller.
 * - src: video que entrega la web (grabación de Zoom o archivo subido); se carga solo al pulsar «play».
 * - enlace: YouTube, Vimeo o Google Drive se ven aquí mismo; otros enlaces se abren en otra pestaña.
 */
export default function ReproductorVideo({ src, enlace, clave, titulo, detalle }: { src?: string; enlace?: string; clave?: string; titulo: string; detalle?: string }) {
  const [play, setPlay] = useState(false);
  const [error, setError] = useState(false);

  if (src) return <div className="video video-clase">
    {error
      ? <p className="video-error" role="alert">No se pudo cargar el video. Recarga la página; si sigue igual, escríbenos desde Soporte.</p>
      : play
        ? <video src={src} controls autoPlay playsInline controlsList="nodownload" onContextMenu={e => e.preventDefault()} onError={() => setError(true)} title={titulo} />
        : <button type="button" className="video-poster video-poster-clase" onClick={() => setPlay(true)} aria-label={`Reproducir: ${titulo}`}>
          <span className="video-play"><Play size={30} fill="currentColor" aria-hidden="true" /></span>
          <span className="video-titulo"><strong>{titulo}</strong>{detalle && <small>{detalle}</small>}</span>
        </button>}
  </div>;

  const forma = enlace ? videoIncrustable(enlace) : null;
  if (forma?.tipo === 'youtube') return <YouTubeEmbed videoId={forma.videoId} listId={forma.listId} title={titulo} />;
  if (forma?.tipo === 'iframe') return <div className="video">
    {play
      ? <iframe src={forma.src} title={titulo} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
      : <button type="button" className="video-poster video-poster-clase" onClick={() => setPlay(true)} aria-label={`Reproducir: ${titulo}`}>
        <span className="video-play"><Play size={30} fill="currentColor" aria-hidden="true" /></span>
        <span className="video-titulo"><strong>{titulo}</strong>{detalle && <small>{detalle}</small>}</span>
      </button>}
  </div>;
  if (!enlace) return null;
  return <div className="video-externo">
    <a className="btn btn-green" href={enlace} target="_blank" rel="noopener noreferrer"><Play size={18} aria-hidden="true" /> Ver: {titulo} <ExternalLink size={16} aria-hidden="true" /></a>
    {clave && <p className="evento-nota">Código de acceso: <strong>{clave}</strong></p>}
  </div>;
}
