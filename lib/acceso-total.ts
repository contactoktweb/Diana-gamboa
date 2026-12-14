/**
 * Correos con acceso total y permanente a todas las clases (eventos) y talleres grabados,
 * actuales y futuros, sin comprar y sin vencimiento. No da acceso a la administración ni a
 * las clases privadas 1 a 1 de otros alumnos.
 * Se pueden sumar más correos sin tocar el código con la variable ACCESO_TOTAL_CORREOS
 * (separados por comas). Las mayúsculas no importan.
 */
const FIJOS = ['youchillwecleanmg@gmail.com', 'ktrillos2@gmail.com'];

export const CORREOS_ACCESO_TOTAL = new Set(
  [...FIJOS, ...(process.env.ACCESO_TOTAL_CORREOS ?? '').split(',')].map(c => c.trim().toLowerCase()).filter(Boolean),
);

/** ¿Este correo tiene acceso total a las clases y los talleres? */
export const tieneAccesoTotal = (correo?: string | null) => Boolean(correo && CORREOS_ACCESO_TOTAL.has(correo.trim().toLowerCase()));
