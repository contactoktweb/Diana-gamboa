/**
 * Moderadores fijos de todas las clases (eventos), actuales y futuras: entran sin pagar,
 * con el botón «Entrar como moderador (Zoom)», sin depender del rol guardado en Supabase.
 * No da acceso a la administración.
 * Se pueden sumar más correos sin tocar el código con la variable MODERADORES_CORREOS
 * (separados por comas). Las mayúsculas no importan.
 */
const FIJOS = [
  'alberto.heredia1302@gmail.com', // Beto
];

export const CORREOS_MODERADORES = new Set(
  [...FIJOS, ...(process.env.MODERADORES_CORREOS ?? '').split(',')].map(c => c.trim().toLowerCase()).filter(Boolean),
);

/** ¿Este correo es moderador fijo de las clases? */
export const esModeradorFijo = (correo?: string | null) => Boolean(correo && CORREOS_MODERADORES.has(correo.trim().toLowerCase()));
