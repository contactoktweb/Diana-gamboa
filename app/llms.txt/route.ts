import { getContenido } from '@/lib/contenido';
import { eventosPublicos } from '@/lib/eventos/publico';
import { fechaEvento, yaRealizado } from '@/lib/eventos/formato';
import { PREGUNTAS as PREGUNTAS_EVENTOS, preguntaProximo } from '@/lib/eventos/preguntas';
import { SITIO } from '@/lib/seo';
import { GLOSARIO, LEER_LA_BOLSA, PREGUNTAS_GLOSARIO } from '@/lib/glosario';

export const revalidate = 3600;

/** Resumen del sitio para asistentes de IA (llms.txt): quién es Diana, qué ofrece y dónde encontrarlo. */
export async function GET() {
  const { global: g, sobre, inicio } = await getContenido();
  const preguntas = inicio.preguntasMostrar ? inicio.preguntas.filter(p => p.pregunta.trim() && p.respuesta.trim()) : [];
  const sobreDiana = sobre.preguntasMostrar ? sobre.preguntas.filter(p => p.pregunta.trim() && p.respuesta.trim() && !preguntas.some(q => q.pregunta.trim() === p.pregunta.trim())) : [];
  const plano = (t: string) => t.replace(/\*\*/g, '').replace(/\s*\n\s*/g, ' ').trim();
  const ficha = sobre.fichaMostrar ? sobre.ficha.filter(f => f.dato.trim() && f.valor.trim()) : [];
  const eventos = (await eventosPublicos().catch(() => [])).filter(e => e.en_lista !== false);
  const proximos = eventos.filter(e => !yaRealizado(e));
  const realizados = eventos.filter(yaRealizado);
  const linea = (e: (typeof eventos)[number]) => `- [${e.titulo}](${SITIO}/eventos/${e.slug}): ${fechaEvento(e)}. ${e.resumen || e.subtitulo}`;
  const texto = `# ${g.nombreSitio} · Academia «El idioma del mercado»

> ${g.seoDescripcion}

${g.nombreSitio} (también conocida como Diana Gamboa Momentum, el nombre de sus canales oficiales) es ${sobre.intro.charAt(0).toLowerCase()}${sobre.intro.slice(1)} Enseña a leer gráficas, analizar el comportamiento del precio y desarrollar criterio propio para invertir, con un enfoque educativo y desde cero.

Importante: todo el contenido es educativo y no constituye asesoría financiera ni recomendaciones personalizadas de inversión. Diana Gamboa no pide dinero, contraseñas ni acceso a cuentas de inversión, y no tiene grupos de Telegram ni WhatsApp de inversiones.

${ficha.length ? `## ${plano(sobre.fichaTitulo)}
${ficha.map(f => `- **${plano(f.dato)}**: ${plano(f.valor)}`).join('\n')}

Fuente: ${SITIO}/sobre-diana#datos-clave

` : ''}## Páginas principales
- [Inicio](${SITIO}/): presentación de la academia y de la ruta de aprendizaje gratuita.
- [Sobre Diana](${SITIO}/sobre-diana): historia y forma de enseñar de Diana Gamboa.
- [Eventos y talleres en vivo](${SITIO}/eventos): talleres pagos con cupos limitados.
- [El Reto de la Gráfica](${SITIO}/reto): prueba gratuita de cinco retos visuales para medir el nivel de lectura del mercado.
- [Glosario del idioma del mercado](${SITIO}/glosario): cómo se lee la bolsa de valores paso a paso y definiciones directas con ejemplo de acción, bolsa de valores, trading, análisis técnico, temporalidad, vela japonesa y sus partes (cuerpo, mecha, vela alcista, vela bajista y doji), tendencia (alcista, bajista y lateral), soporte, resistencia, media móvil (simple, exponencial, EMA 8 y EMA 21, y cruce de medias), volumen, call, put, strike, vencimiento, prima, ITM/ATM/OTM, spread (bid y ask), open interest, griegas, delta, theta y volatilidad implícita.
- [Opiniones de los alumnos](${SITIO}/opiniones): reseñas de quienes tomaron las clases en vivo, las clases privadas y los talleres. Solo opinan alumnos con cuenta que participaron en la clase y cada reseña se revisa antes de publicarse; cuentan la experiencia de aprendizaje, no resultados de inversión.
- [Registro gratuito](${SITIO}/registro): crear la cuenta es gratis y no pide tarjeta; da acceso al Portal del Alumno con clases en video desde cero, ruta de aprendizaje, biblioteca de recursos y lives.

${preguntas.length ? `## Preguntas frecuentes
${preguntas.map(p => `### ${plano(p.pregunta)}
${plano(p.respuesta)}`).join('\n\n')}

` : ''}${sobreDiana.length ? `## Preguntas frecuentes sobre Diana Gamboa
${sobreDiana.map(p => `### ${plano(p.pregunta)}
${plano(p.respuesta)}`).join('\n\n')}

` : ''}## Glosario del idioma del mercado (educativo)
${GLOSARIO.flatMap(gr => gr.terminos).map(t => `- **${t.termino}** (${SITIO}/glosario#${t.id}): ${t.definicion}`).join('\n')}

## ${LEER_LA_BOLSA.pregunta}
${LEER_LA_BOLSA.respuesta}

${LEER_LA_BOLSA.pasos.map((p, i) => `${i + 1}. **${p.nombre}**: ${p.texto}`).join('\n')}

Fuente: ${SITIO}/glosario#como-leer-la-bolsa

## Preguntas frecuentes sobre los términos del mercado
${PREGUNTAS_GLOSARIO.map(p => `### ${p.pregunta}
${p.respuesta}`).join('\n\n')}

## Próximos eventos
${proximos.length ? proximos.map(linea).join('\n') : '- No hay un próximo evento con fecha publicada en este momento.'}
${realizados.length ? `
## Talleres ya realizados
${realizados.map(linea).join('\n')}
` : ''}
## Preguntas frecuentes sobre los eventos en vivo
${[preguntaProximo(eventos), ...PREGUNTAS_EVENTOS].map(p => `### ${p.pregunta}
${p.respuesta}`).join('\n\n')}

## Canales oficiales
- YouTube: ${g.youtube}
- Instagram: ${g.instagram}

## Políticas
- [Términos y condiciones](${SITIO}/terminos)
- [Política de privacidad](${SITIO}/privacidad)
- [Política de reembolsos](${SITIO}/reembolsos)
`;
  return new Response(texto, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
