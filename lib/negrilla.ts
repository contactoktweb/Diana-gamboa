/**
 * Las palabras resaltadas se muestran en negrilla, no entre comillas angulares.
 * «Eventos» → <strong>Eventos</strong>. Sirve para los textos fijos, los mensajes de
 * soporte y los correos. Lo que hay dentro de las comillas debe tener alguna letra
 * o número (así «-» o «# » se quedan como están).
 */
export const RESALTADO = /«([^«»\n]*[A-Za-z0-9\u00C0-\u024F][^«»\n]*)»/g;

/** Para HTML ya escapado (correos): cambia «texto» por <strong>texto</strong>. */
export const negrillaHtml = (html: string) => html.replace(RESALTADO, '<strong>$1</strong>');
