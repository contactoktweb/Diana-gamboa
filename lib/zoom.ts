import 'server-only';
import { createHmac } from 'node:crypto';
import { CORREO_ADMINISTRADORA } from '@/lib/administradora';

/*
 * Sala de clase con Zoom dentro de la web (Zoom Meeting SDK).
 * Variables (solo en Vercel, nunca en el código ni en el chat):
 * - ZOOM_SDK_CLIENT_ID y ZOOM_SDK_CLIENT_SECRET: app «General App» con Meeting SDK (marketplace.zoom.us).
 *   Con ellas los alumnos entran a la clase sin salir de la web.
 * - Opcionales, app «Server-to-Server OAuth»: ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID y ZOOM_CLIENT_SECRET.
 *   Con ellas Diana puede iniciar la clase como anfitriona desde la web y crear la reunión con un botón.
 * - Opcional: ZOOM_ANFITRIONA, correo de la cuenta de Zoom Pro (por defecto, el de la administradora).
 */
const SDK_ID = process.env.ZOOM_SDK_CLIENT_ID ?? '';
const SDK_SECRETO = process.env.ZOOM_SDK_CLIENT_SECRET ?? '';
const CUENTA = process.env.ZOOM_ACCOUNT_ID ?? '';
const API_ID = process.env.ZOOM_CLIENT_ID ?? '';
const API_SECRETO = process.env.ZOOM_CLIENT_SECRET ?? '';
const ANFITRIONA = (process.env.ZOOM_ANFITRIONA || CORREO_ADMINISTRADORA).toLowerCase();

export const zoomSdkActivo = Boolean(SDK_ID && SDK_SECRETO);
export const zoomApiActiva = Boolean(CUENTA && API_ID && API_SECRETO);

const b64url = (v: string | Buffer) => Buffer.from(v).toString('base64url');

/**
 * Firma (JWT) para entrar a una reunión con el Meeting SDK.
 * role 0 = participante, role 1 = anfitriona. Vale 2 horas.
 */
export function firmaZoom(reunion: string, rol: 0 | 1) {
  const iat = Math.floor(Date.now() / 1000) - 30;
  const exp = iat + 2 * 60 * 60;
  const cabecera = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const datos = b64url(JSON.stringify({ appKey: SDK_ID, sdkKey: SDK_ID, mn: reunion, role: rol, iat, exp, tokenExp: exp, video_webrtc_mode: 1 }));
  const firma = createHmac('sha256', SDK_SECRETO).update(`${cabecera}.${datos}`).digest('base64url');
  return `${cabecera}.${datos}.${firma}`;
}

let token: { valor: string; vence: number } | null = null;

/** Token de la API de Zoom (Server-to-Server OAuth). Se reutiliza mientras no venza. */
async function tokenApi() {
  if (!zoomApiActiva) throw new Error('Falta configurar la app Server-to-Server OAuth de Zoom.');
  if (token && token.vence > Date.now() + 60_000) return token.valor;
  const r = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(CUENTA)}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${API_ID}:${API_SECRETO}`).toString('base64')}` },
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(`Zoom rechazó las credenciales (${r.status}). Revisa ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID y ZOOM_CLIENT_SECRET.`);
  const d = await r.json() as { access_token: string; expires_in: number };
  token = { valor: d.access_token, vence: Date.now() + d.expires_in * 1000 };
  return token.valor;
}

/** Error de la API de Zoom con su código (por ejemplo 3301 = «no hay grabación»). */
export class ErrorZoom extends Error {
  constructor(mensaje: string, public estado: number, public codigo: number) { super(mensaje); }
}

async function api<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const r = await fetch(`https://api.zoom.us/v2${ruta}`, {
    ...opciones,
    headers: { Authorization: `Bearer ${await tokenApi()}`, 'Content-Type': 'application/json', ...opciones.headers },
    cache: 'no-store',
  });
  if (!r.ok) {
    const detalle = await r.text().catch(() => '');
    console.error('Zoom API', ruta.replace(/\?.*/, ''), r.status, detalle);
    let codigo = 0;
    let mensaje = '';
    try { ({ code: codigo = 0, message: mensaje = '' } = JSON.parse(detalle) as { code?: number; message?: string }); } catch { /* sin JSON */ }
    // Falta un permiso (scope) en la app Server-to-Server: Zoom dice cuál.
    if (codigo === 4711 || codigo === 4700 || /scope/i.test(mensaje)) {
      const permisos = mensaje.match(/scopes?:?\s*\[([^\]]+)\]/i)?.[1];
      throw new ErrorZoom(`La app Server-to-Server de Zoom no tiene permiso para esto. En marketplace.zoom.us → Manage → tu app → Scopes, agrega ${permisos ? `«${permisos}»` : 'los permisos de grabaciones en la nube (Cloud Recording: ver grabaciones)'}, guarda y vuelve a intentarlo.`, r.status, codigo);
    }
    throw new ErrorZoom(`Zoom respondió con un error (${r.status}${mensaje ? `: ${mensaje}` : ''}).${(r.status === 400 || r.status === 404) && !ruta.includes('/recordings') ? ` Revisa que ${ANFITRIONA} sea la cuenta de Zoom Pro.` : ''}`, r.status, codigo);
  }
  return (r.status === 204 ? null : await r.json()) as T;
}

/** Enlace para que la anfitriona inicie la reunión en Zoom (aplicación o zoom.us). Vence en unas horas: se pide al momento. */
export async function enlaceInicio(reunion: string) {
  const d = await api<{ start_url?: string }>(`/meetings/${encodeURIComponent(reunion)}`);
  if (!d.start_url) throw new Error('Zoom no devolvió el enlace de inicio.');
  return d.start_url;
}

/** Clave ZAK de la anfitriona: permite iniciar la reunión desde la web. */
export async function zakAnfitriona() {
  const d = await api<{ token: string }>(`/users/${encodeURIComponent(ANFITRIONA)}/token?type=zak`);
  return d.token;
}

/**
 * Crea una reunión recurrente (un día por cada día del evento, a la misma hora),
 * sin sala de espera (los inscritos entran directo cuando la anfitriona inicia) y con código. Devuelve el número y el código de la reunión.
 */
export async function crearReunionZoom({ titulo, inicio, dias, duracionMin }: { titulo: string; inicio: string; dias: number; duracionMin: number }) {
  const cuerpo = {
    topic: titulo.slice(0, 200),
    type: dias > 1 ? 8 : 2,
    start_time: inicio.replace(/\.\d{3}Z$/, 'Z'),
    duration: duracionMin,
    timezone: 'America/New_York',
    ...(dias > 1 ? { recurrence: { type: 1, repeat_interval: 1, end_times: dias } } : {}),
    settings: {
      waiting_room: false, join_before_host: false, mute_upon_entry: true,
      host_video: true, participant_video: false, approval_type: 2,
      auto_recording: 'cloud', meeting_authentication: false,
    },
  };
  const d = await api<{ id: number; password?: string; join_url?: string }>(`/users/${encodeURIComponent(ANFITRIONA)}/meetings`, { method: 'POST', body: JSON.stringify(cuerpo) });
  return { reunion: String(d.id), clave: unirClave(d.password ?? '', pwdDeEnlace(d.join_url ?? '')) };
}

/** «https://us06web.zoom.us/j/81234567890?pwd=…» o «812 3456 7890» → «81234567890». */
export function numeroReunion(texto: string) {
  const enlace = texto.match(/\/(?:j|wc|s)\/(\d{9,12})/);
  if (enlace) return enlace[1];
  const solo = texto.replace(/[\s-]/g, '');
  return /^\d{9,12}$/.test(solo) ? solo : '';
}

/*
 * La columna «clave» guarda el código de acceso y, si se pegó el enlace de invitación,
 * su parte cifrada «pwd» (así el enlace abre Zoom sin pedir el código): «482913#pwd=Abc…».
 */
export function pwdDeEnlace(texto: string) {
  return texto.match(/[?&]pwd=([A-Za-z0-9._-]+)/)?.[1] ?? '';
}
export function unirClave(codigo: string, pwd: string) {
  return pwd ? `${codigo}#pwd=${pwd}` : codigo;
}
export function partesClave(guardada: string) {
  const [codigo, pwd = ''] = (guardada ?? '').split('#pwd=');
  return { codigo, pwd };
}
/** Enlace para entrar a la reunión con la aplicación de Zoom. */
export function enlaceUnirse(reunion: string, guardada: string) {
  const { pwd } = partesClave(guardada);
  return `https://zoom.us/j/${reunion}${pwd ? `?pwd=${pwd}` : ''}`;
}

/* ------------------------------------------------------------------
 * Grabaciones en la nube de Zoom: se buscan con la app Server-to-Server y se reproducen
 * dentro de la web. El enlace de descarga se pide en el momento (vence a las pocas horas)
 * y nunca se entrega el token de la cuenta.
 * ------------------------------------------------------------------ */

interface ArchivoZoom {
  id?: string; recording_start?: string; recording_end?: string; file_type?: string; file_extension?: string;
  file_size?: number; download_url?: string; status?: string; recording_type?: string;
}
interface ReunionZoom {
  uuid: string; id: number | string; topic?: string; start_time?: string; duration?: number;
  share_url?: string; recording_play_passcode?: string; recording_files?: ArchivoZoom[]; download_access_token?: string;
}

export interface ArchivoGrabacion { id: string; inicio: string; fin: string; tamano: number; vista: string; listo: boolean }
export interface ReunionGrabada { uuid: string; inicio: string; duracion: number; tema: string; enlace: string; archivos: ArchivoGrabacion[] }

/** Preferencia de vistas: la que muestra la pantalla compartida y a Diana a la vez. */
const VISTAS = ['shared_screen_with_speaker_view', 'shared_screen_with_speaker_view(CC)', 'shared_screen_with_gallery_view', 'speaker_view', 'active_speaker', 'gallery_view', 'shared_screen'];
const NOMBRE_VISTA: Record<string, string> = {
  shared_screen_with_speaker_view: 'Pantalla compartida + Diana', 'shared_screen_with_speaker_view(CC)': 'Pantalla compartida + Diana (subtítulos)',
  shared_screen_with_gallery_view: 'Pantalla compartida + galería', speaker_view: 'Diana en pantalla completa', active_speaker: 'Quien habla',
  gallery_view: 'Galería', shared_screen: 'Solo la pantalla compartida',
};

/** Los UUID que empiezan por «/» o tienen «//» se codifican dos veces (regla de la API de Zoom). */
const codificarUuid = (u: string) => (u.startsWith('/') || u.includes('//') ? encodeURIComponent(encodeURIComponent(u)) : encodeURIComponent(u));

/** De todos los videos de una reunión, uno por cada tramo grabado (si Diana pausó y reanudó, hay varios). */
function mejoresVideos(archivos: ArchivoZoom[] = []): ArchivoGrabacion[] {
  const videos = archivos.filter(a => a.id && (a.file_type === 'MP4' || a.file_extension === 'MP4'));
  const tramos = new Map<string, ArchivoZoom[]>();
  for (const v of videos) {
    const clave = (v.recording_start ?? '').slice(0, 16);
    tramos.set(clave, [...(tramos.get(clave) ?? []), v]);
  }
  const rango = (v: ArchivoZoom) => { const i = VISTAS.indexOf(v.recording_type ?? ''); return i < 0 ? VISTAS.length : i; };
  return [...tramos.values()].map(lista => lista.sort((a, b) => rango(a) - rango(b))[0]).map(v => ({
    id: v.id!, inicio: v.recording_start ?? '', fin: v.recording_end ?? '', tamano: v.file_size ?? 0,
    vista: NOMBRE_VISTA[v.recording_type ?? ''] ?? 'Video', listo: (v.status ?? 'completed') === 'completed',
  })).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

const aGrabada = (m: ReunionZoom): ReunionGrabada => ({
  uuid: m.uuid, inicio: m.start_time ?? '', duracion: m.duration ?? 0, tema: m.topic ?? '',
  enlace: m.share_url ? `${m.share_url}${m.recording_play_passcode ? `${m.share_url.includes('?') ? '&' : '?'}pwd=${m.recording_play_passcode}` : ''}` : '',
  archivos: mejoresVideos(m.recording_files),
});

const dia = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * Grabaciones de una reunión (todas sus sesiones: una clase de varios días tiene una por día).
 * Busca en la cuenta de la anfitriona desde «desde» hasta hoy (Zoom responde de a un mes) y,
 * si la reunión es de otra cuenta, pregunta directamente por la reunión.
 */
export async function grabacionesDeReunion(reunion: string, desde?: string | null): Promise<ReunionGrabada[]> {
  const encontradas = new Map<string, ReunionGrabada>();
  const hoy = Date.now();
  const inicio = Math.max(desde ? Date.parse(desde) - 2 * 86400000 : hoy - 60 * 86400000, hoy - 180 * 86400000);
  let errorLista: unknown = null;
  for (let fin = hoy + 86400000; fin > inicio; fin -= 30 * 86400000) {
    const de = Math.max(inicio, fin - 30 * 86400000);
    let siguiente = '';
    try {
      for (let paginas = 0; paginas < 5; paginas++) {
        const d = await api<{ meetings?: ReunionZoom[]; next_page_token?: string }>(
          `/users/${encodeURIComponent(ANFITRIONA)}/recordings?from=${dia(de)}&to=${dia(fin)}&page_size=300${siguiente ? `&next_page_token=${encodeURIComponent(siguiente)}` : ''}`);
        for (const m of d.meetings ?? []) if (String(m.id) === reunion) encontradas.set(m.uuid, aGrabada(m));
        siguiente = d.next_page_token ?? '';
        if (!siguiente) break;
      }
    } catch (e) {
      // Un permiso que falta se informa tal cual; otros errores (por ejemplo, la reunión es de otra cuenta) se intentan abajo.
      if (e instanceof ErrorZoom && /permiso/.test(e.message)) throw e;
      errorLista = e;
      break;
    }
  }
  if (!encontradas.size) {
    try {
      const m = await api<ReunionZoom>(`/meetings/${encodeURIComponent(reunion)}/recordings`);
      if (m?.uuid) encontradas.set(m.uuid, aGrabada(m));
    } catch (e) {
      if (e instanceof ErrorZoom && (e.codigo === 3301 || e.estado === 404)) return [];
      throw errorLista ?? e;
    }
  }
  return [...encontradas.values()].filter(r => r.archivos.length).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

const enlacesFirmados = new Map<string, { url: string; vence: number }>();

/**
 * Dirección temporal para reproducir un video grabado (la de Zoom, ya firmada).
 * Se guarda unos minutos para no consultar a Zoom en cada salto del video.
 */
export async function urlReproduccion(uuid: string, archivoId: string) {
  const clave = `${uuid}|${archivoId}`;
  const guardado = enlacesFirmados.get(clave);
  if (guardado && guardado.vence > Date.now()) return guardado.url;

  const m = await api<ReunionZoom>(`/meetings/${codificarUuid(uuid)}/recordings?include_fields=download_access_token&ttl=10800`);
  const archivo = m.recording_files?.find(a => a.id === archivoId);
  if (!archivo?.download_url) throw new ErrorZoom('Zoom ya no tiene este video (puede que se haya borrado de la nube).', 404, 3301);

  // Se sigue la redirección de Zoom en el servidor (con el token, solo dentro de la misma dirección de Zoom)
  // hasta la dirección firmada del archivo, que es la que recibe el navegador.
  const token = await tokenApi();
  const origen = new URL(archivo.download_url).hostname;
  let url = archivo.download_url;
  let final = '';
  for (let saltos = 0; saltos < 4; saltos++) {
    const control = new AbortController();
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, redirect: 'manual', cache: 'no-store', signal: control.signal }).catch(() => null);
    const destino = r?.headers.get('location');
    control.abort(); // El video nunca se descarga en el servidor.
    if (!r || r.status < 300 || r.status > 399 || !destino) break;
    url = new URL(destino, url).toString();
    if (new URL(url).hostname !== origen || /[?&](Signature|Policy|Expires|X-Amz-Signature)=/i.test(url)) { final = url; break; }
  }
  // Si Zoom no redirigió, se usa el permiso temporal de descarga de esta reunión (solo sirve para sus grabaciones).
  if (!final) {
    if (!m.download_access_token) throw new ErrorZoom('Zoom no entregó el video. Inténtalo de nuevo en unos minutos.', 502, 0);
    final = `${archivo.download_url}${archivo.download_url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(m.download_access_token)}`;
  }
  enlacesFirmados.set(clave, { url: final, vence: Date.now() + 15 * 60 * 1000 });
  return final;
}
