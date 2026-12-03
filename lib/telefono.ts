/** Teléfono o WhatsApp con el indicativo del país, por ejemplo «+57 300 123 4567». */
export const telefonoValido = (t: string) => /^\+?[\d\s().-]{7,20}$/.test(t.trim()) && t.replace(/\D/g, '').length >= 7;

/** Quita espacios de más y limita el largo. */
export const limpiarTelefono = (t: string) => t.trim().replace(/\s+/g, ' ').slice(0, 30);

/** Enlace para escribirle por WhatsApp. */
export const enlaceWhatsApp = (t: string) => `https://wa.me/${t.replace(/\D/g, '')}`;

export const AVISO_TELEFONO = 'Escribe tu teléfono o WhatsApp con el indicativo del país (por ejemplo, +57 300 123 4567).';
