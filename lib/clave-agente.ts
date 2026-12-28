import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

function igual(a: string, b: string) {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

/** Rutas privadas de Claude: vale SOPORTE_AGENTE_CLAVE o la misma CRON_SECRET que ya usan los crons. */
export function claveAgenteValida(req: Request) {
  const llega = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!llega) return false;
  const claves = [process.env.SOPORTE_AGENTE_CLAVE, process.env.CRON_SECRET].filter((c): c is string => Boolean(c && c.length >= 16));
  return claves.some(c => igual(llega, c));
}
