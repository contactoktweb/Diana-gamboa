/*
 * Reproductor de YouTube integrado.
 * Se carga directo (sin portada propia ni autoplay): el alumno pulsa «play» dentro del
 * reproductor de YouTube. Así el video siempre suena; con una portada propia + autoplay,
 * Safari (iPhone, iPad y Mac) arranca el video en silencio.
 * loading="lazy" evita cargarlo hasta que está cerca de la pantalla.
 */
export default function YouTubeEmbed({ videoId, listId, title }: { videoId: string; listId?: string; title: string; poster?: string }) {
  const src = `https://www.youtube-nocookie.com/embed/${listId ? `videoseries?list=${listId}&` : `${videoId}?`}rel=0&playsinline=1`;
  return <div className="video">
    <iframe src={src} title={title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
  </div>;
}
