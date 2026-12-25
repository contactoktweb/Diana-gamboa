import { fechaEvento, yaRealizado } from './formato';
import type { EventoPublico } from './publico';

// Preguntas frecuentes de /eventos (AEO), también en llms.txt: cada respuesta empieza con la frase directa y solo usa datos que ya están en la web
// (clase dentro del portal, horario local, política de reembolsos, grabaciones en el portal, aviso de cupos).
export const PREGUNTAS = [
  { pregunta: '¿Necesito instalar Zoom u otro programa para entrar a la clase?', respuesta: 'No. La clase en vivo se abre dentro de la web de la academia, desde tu Portal del Alumno, sin instalar nada. Puedes entrar desde el computador o desde el celular con tu navegador; solo necesitas una cuenta gratuita, tu cupo pagado y una conexión a internet estable.' },
  { pregunta: '¿A qué hora son los eventos en vivo?', respuesta: 'Cada evento muestra su fecha y su horario convertido a tu hora local, así que no tienes que calcular la diferencia entre países. Lo ves en la tarjeta del evento en esta página y, cuando reservas tu cupo, también en tu Portal del Alumno junto al botón para entrar a la clase.' },
  { pregunta: '¿Puedo pedir un reembolso si no puedo asistir?', respuesta: 'Sí, si lo pides hasta 48 horas antes del inicio de la primera clase recibes el reembolso total. Con menos de 48 horas o después de empezar no hay reembolso. Si la academia cambia la fecha o cancela el evento, te devolvemos el valor completo. El detalle está en la política de reembolsos.' },
  { pregunta: '¿Las clases en vivo quedan grabadas?', respuesta: 'Cuando la clase tiene grabación, aparece en tu Portal del Alumno, en la página del evento, dentro de «Grabaciones y material de la clase». Solo la ven quienes pagaron su cupo, y el acceso dura el tiempo indicado para cada evento, como explica la política de reembolsos.' },
  { pregunta: '¿Qué pasa si los cupos del evento están agotados?', respuesta: 'Si los cupos se agotan, el evento muestra «Cupos agotados» y puedes pedir que te avisemos cuando se libere un cupo o se abra un nuevo grupo. Mientras tanto, puedes crear tu cuenta gratuita para ver las clases desde cero y resolver El Reto de la Gráfica.' },
  { pregunta: '¿Los talleres de Diana Gamboa dan señales o asesoría financiera?', respuesta: 'No. Los eventos y talleres de Diana Gamboa son educativos: enseñan a leer gráficas y a desarrollar tu propio criterio para analizar el mercado. No son asesoría financiera, no dan señales de compra o venta ni prometen ganancias; cada persona decide y asume sus propias operaciones.' },
];

/** «¿Cuándo es el próximo…?» (AEO): la respuesta sale de los eventos publicados, así nunca anuncia uno que ya se dio. */
export function preguntaProximo(eventos: EventoPublico[]) {
  const pregunta = '¿Cuándo es el próximo taller en vivo de Diana Gamboa?';
  // Primero los de fecha exacta, del más cercano al más lejano.
  const [e] = eventos.filter(x => !yaRealizado(x)).sort((a, b) => fechaOrden(a).localeCompare(fechaOrden(b)));
  if (e) return { pregunta, respuesta: `El próximo evento en vivo de Diana Gamboa es «${e.titulo}». Fecha: ${minuscula(fechaEvento(e))}. En la página del evento ves de qué trata, el horario y si quedan cupos. Para reservar necesitas una cuenta gratuita en la academia.` };
  return { pregunta, respuesta: 'Por ahora no hay un próximo taller con fecha publicada. Cuando se abra uno nuevo, aparecerá en la página de eventos con su fecha, su horario y sus cupos. Mientras tanto, puedes crear tu cuenta gratuita, ver las clases en video desde cero y medir lo que sabes con El Reto de la Gráfica.' };
}

const fechaOrden = (e: EventoPublico) => (e.fecha_tipo === 'exacta' && e.fecha) || '9999';
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Página de un taller que ya se dio: qué puede hacer quien llega tarde. */
export function preguntaRealizado(e: EventoPublico) {
  return {
    pregunta: '¿Todavía puedo tomar este taller?',
    respuesta: `No en vivo: este taller ya se realizó (${minuscula(fechaEvento(e))}). Los nuevos grupos y talleres se publican, con su fecha y sus cupos, en la página de eventos. Mientras tanto, puedes crear tu cuenta gratuita y ver las clases desde cero. Si participaste, el resumen de la clase aparece en tu Portal del Alumno.`,
  };
}
