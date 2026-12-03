import { parseYouTube } from '@/lib/youtube';

/** Cómo mostrar un video a partir de su enlace: YouTube, Vimeo y Google Drive se ven dentro de la web. */
export function videoIncrustable(url: string): { tipo: 'youtube'; videoId: string; listId?: string } | { tipo: 'iframe'; src: string } | null {
  const enlace = url.trim();
  if (/youtu\.?be/i.test(enlace)) {
    const yt = parseYouTube(enlace);
    return yt ? { tipo: 'youtube', ...yt } : null;
  }
  const vimeo = enlace.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([a-f0-9]{6,}))?/i);
  if (vimeo) {
    let h = vimeo[2] ?? '';
    try { h ||= new URL(enlace).searchParams.get('h') ?? ''; } catch { /* enlace raro */ }
    return { tipo: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}${h ? `?h=${h}` : ''}` };
  }
  const drive = enlace.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
  if (drive) return { tipo: 'iframe', src: `https://drive.google.com/file/d/${drive[1]}/preview` };
  return null;
}
