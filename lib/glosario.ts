/** Glosario «El idioma del mercado»: términos básicos con definición directa y un ejemplo corto (contenido educativo). */
/** Recorrido del precio en un cuadro de 320 × 130 (y crece hacia abajo): los giros intermedios son los máximos y mínimos que se marcan. */
export type Dibujo = { puntos: [number, number][]; descripcion: string };
/** «claves»: palabras que delatan el término dentro de un texto (si faltan, se usa el id). */
export type Termino = { id: string; termino: string; definicion: string; ejemplo: string; claves?: string[]; dibujo?: Dibujo };
export type GrupoGlosario = { id: string; titulo: string; intro: string; terminos: Termino[] };

export const GLOSARIO: GrupoGlosario[] = [
  {
    id: 'conceptos-basicos',
    titulo: 'Conceptos básicos del mercado',
    intro: 'Antes de mirar una gráfica conviene tener claras estas palabras: qué se negocia, dónde y con qué enfoque.',
    terminos: [
      { id: 'accion', termino: 'Acción', definicion: 'Una acción es una pequeña parte de la propiedad de una empresa. Quien compra acciones se convierte en socio en proporción a las que tiene, y su valor sube o baja según lo que el mercado esté dispuesto a pagar por ellas.', ejemplo: 'Si una empresa tiene un millón de acciones y compras mil, eres dueño del 0,1 % de esa empresa.' },
      { id: 'bolsa-de-valores', termino: 'Bolsa de valores', definicion: 'La bolsa de valores es el mercado organizado donde se compran y venden acciones y otros activos financieros bajo reglas comunes. Allí se encuentran compradores y vendedores, y de ese encuentro sale el precio.', ejemplo: 'La Bolsa de Nueva York (NYSE) y el Nasdaq son dos de las bolsas más conocidas de Estados Unidos.' },
      { id: 'trading', termino: 'Trading', definicion: 'El trading es la actividad de comprar y vender activos financieros, como acciones u opciones, buscando aprovechar los cambios de su precio. Implica riesgo de pérdida y exige saber leer el mercado antes de operar.', ejemplo: 'Comprar una acción por la mañana y venderla días después porque el precio llegó a una resistencia es una operación de trading.' },
      { id: 'analisis-tecnico', termino: 'Análisis técnico', definicion: 'El análisis técnico es el estudio del comportamiento del precio y del volumen en la gráfica para entender qué está pasando en el mercado. Usa herramientas como velas, tendencias, soportes, resistencias y medias móviles.', ejemplo: 'Ver que el precio rebota por tercera vez en la misma zona y marcarla como soporte es un ejercicio de análisis técnico.' },
      { id: 'temporalidad', termino: 'Temporalidad', definicion: 'La temporalidad es el periodo de tiempo que representa cada vela de la gráfica: un minuto, una hora, un día o una semana, entre otros. La misma acción puede verse distinta según la temporalidad que se mire.', ejemplo: 'En una gráfica diaria cada vela es un día; en una de una hora, ese mismo día se divide en varias velas.' },
    ],
  },
  {
    id: 'grafica-y-precio',
    titulo: 'Términos para leer la gráfica',
    intro: 'Lo primero que se aprende en la academia es a mirar el precio: cómo se dibuja, hacia dónde va y dónde suele detenerse.',
    terminos: [
      { id: 'vela', termino: 'Vela japonesa', definicion: 'Una vela es la forma de dibujar en la gráfica lo que hizo el precio en un periodo de tiempo: dónde abrió, dónde cerró y cuál fue su punto más alto y más bajo. El cuerpo muestra la apertura y el cierre, y las mechas, los extremos.', ejemplo: 'En una gráfica diaria, cada vela es un día. Si el precio cerró por encima de donde abrió, la vela suele verse verde (alcista); si cerró por debajo, roja (bajista).' },
      { id: 'mecha', termino: 'Mecha', definicion: 'La mecha es la línea delgada que sale por encima o por debajo del cuerpo de una vela. Indica hasta dónde llegó el precio durante ese periodo antes de regresar.', ejemplo: 'Una mecha larga hacia abajo muestra que el precio bajó mucho durante el día, pero los compradores lo devolvieron hacia arriba antes del cierre.' },
      { id: 'tendencia', termino: 'Tendencia', definicion: 'La tendencia es la dirección general en la que se mueve el precio durante un tiempo. Puede ser alcista (máximos y mínimos cada vez más altos), bajista (cada vez más bajos) o lateral (sin dirección clara).', ejemplo: 'Si durante varios meses cada subida supera a la anterior y cada caída se detiene más arriba que la anterior, la gráfica está en tendencia alcista.' },
      { id: 'soporte', termino: 'Soporte', definicion: 'Un soporte es una zona de precio donde, en el pasado, las caídas se han detenido porque aparecieron compradores. Funciona como un «piso» que el mercado tiende a respetar, aunque puede romperse.', ejemplo: 'Si una acción rebotó tres veces cerca de los 50 dólares, esa zona es un soporte que vale la pena vigilar.' },
      { id: 'resistencia', termino: 'Resistencia', definicion: 'Una resistencia es una zona de precio donde, en el pasado, las subidas se han frenado porque aparecieron vendedores. Funciona como un «techo»; cuando el precio la supera con fuerza, a veces se convierte en soporte.', ejemplo: 'Si el precio no ha logrado pasar de los 80 dólares en varios intentos, los 80 dólares son una resistencia.' },
      { id: 'media-movil', termino: 'Media móvil', definicion: 'Una media móvil es una línea que muestra el precio promedio de los últimos periodos (por ejemplo, 20, 50 o 200 velas). Suaviza los movimientos diarios y ayuda a ver la tendencia con más claridad.', ejemplo: 'La media móvil de 200 días promedia los cierres de los últimos 200 días; si el precio está por encima de ella, muchos lo leen como señal de fortaleza de largo plazo.' },
      { id: 'volumen', termino: 'Volumen', definicion: 'El volumen es la cantidad de acciones o contratos que se negociaron en un periodo. Indica cuánta participación hubo detrás de un movimiento del precio.', ejemplo: 'Una subida que rompe una resistencia con volumen muy superior al habitual suele considerarse más sólida que una que ocurre con poco volumen.' },
    ],
  },
  {
    id: 'partes-de-una-vela',
    titulo: '¿Qué partes tiene una vela japonesa?',
    intro: 'Una vela japonesa tiene dos partes: el cuerpo, que va del precio de apertura al de cierre, y las mechas, que llegan hasta el precio más alto y el más bajo del periodo. Con esos cuatro precios (apertura, cierre, máximo y mínimo) se dibuja cada vela, y el color indica si el precio terminó subiendo o bajando.',
    terminos: [
      { id: 'cuerpo-de-la-vela', termino: 'Cuerpo de la vela', definicion: 'El cuerpo es la parte ancha de la vela y mide la distancia entre el precio de apertura y el de cierre. Un cuerpo largo indica que el precio avanzó mucho entre esos dos momentos; uno corto, que terminó cerca de donde empezó.', ejemplo: 'Si una acción abre en 50 dólares y cierra en 54, el cuerpo de su vela diaria va de 50 a 54, aunque durante el día haya tocado precios más altos o más bajos.' },
      { id: 'vela-alcista', termino: 'Vela alcista (verde)', definicion: 'Una vela alcista es la que cierra por encima de su precio de apertura, y suele dibujarse en verde. Muestra que el precio subió en ese periodo; no asegura que la siguiente vela también suba.', ejemplo: 'Una acción abre en 50 dólares, baja hasta 48, sube hasta 56 y cierra en 54: la vela es alcista porque 54 es mayor que 50.' },
      { id: 'vela-bajista', termino: 'Vela bajista (roja)', definicion: 'Una vela bajista es la que cierra por debajo de su precio de apertura, y suele dibujarse en rojo. Muestra que el precio bajó en ese periodo; por sí sola no indica que haya cambiado la tendencia.', ejemplo: 'Una acción abre en 54 dólares, sube hasta 56, baja hasta 48 y cierra en 50: la vela es bajista porque 50 es menor que 54.' },
      { id: 'doji', termino: 'Doji', definicion: 'Un doji es una vela cuyo precio de apertura y de cierre son iguales o casi iguales, por lo que su cuerpo se ve como una línea. Suele leerse como un momento de equilibrio o de duda entre compradores y vendedores.', ejemplo: 'Una acción abre en 50 dólares, se mueve entre 47 y 53 durante el día y cierra otra vez en 50: el cuerpo casi desaparece y quedan las mechas.' },
    ],
  },
  {
    id: 'tipos-de-tendencia',
    titulo: '¿Qué es una tendencia alcista, bajista o lateral?',
    intro: 'Una tendencia alcista es un movimiento en el que el precio sube dejando máximos y mínimos cada vez más altos. En una tendencia bajista ocurre lo contrario: máximos y mínimos cada vez más bajos. Si el precio va y viene entre dos zonas parecidas, sin avanzar con claridad, la tendencia es lateral.',
    terminos: [
      { id: 'tendencia-alcista', termino: 'Tendencia alcista', definicion: 'Una tendencia alcista es la dirección de un precio que sube por tramos: cada máximo supera al anterior y cada retroceso se detiene más arriba que el previo. No sube en línea recta; las pausas y las caídas cortas también forman parte de ella.', ejemplo: 'Una acción sube de 40 a 50 dólares, retrocede a 45, sube a 56 y retrocede a 51. Los máximos (50 y 56) y los mínimos (45 y 51) son cada vez más altos.', dibujo: { puntos: [[14, 116], [70, 66], [108, 90], [172, 40], [212, 64], [306, 14]], descripcion: 'Línea de precio que sube por tramos, con máximos y mínimos cada vez más altos.' } },
      { id: 'tendencia-bajista', termino: 'Tendencia bajista', definicion: 'Una tendencia bajista es la dirección de un precio que cae por tramos: cada mínimo queda por debajo del anterior y cada rebote se frena más abajo que el previo. Un rebote aislado no significa que la caída haya terminado.', ejemplo: 'Una acción cae de 80 a 70 dólares, rebota a 75, cae a 64 y rebota a 69. Los mínimos (70 y 64) y los máximos (75 y 69) son cada vez más bajos.', dibujo: { puntos: [[14, 14], [70, 64], [108, 40], [172, 90], [212, 66], [306, 116]], descripcion: 'Línea de precio que cae por tramos, con máximos y mínimos cada vez más bajos.' } },
      { id: 'tendencia-lateral', termino: 'Tendencia lateral (rango)', definicion: 'Una tendencia lateral, o rango, es un periodo en el que el precio se mueve entre un soporte y una resistencia sin avanzar con claridad hacia arriba ni hacia abajo. Los máximos y los mínimos quedan en zonas parecidas.', ejemplo: 'Una acción pasa varias semanas entre 30 y 34 dólares: rebota cerca de 30 y se frena cerca de 34 una y otra vez.', claves: ['tendencia lateral', 'rango lateral'], dibujo: { puntos: [[14, 66], [58, 32], [110, 98], [162, 32], [214, 98], [264, 32], [306, 66]], descripcion: 'Línea de precio que sube y baja entre dos zonas parecidas, sin dirección clara.' } },
    ],
  },
  {
    id: 'opciones',
    titulo: 'Términos de opciones',
    intro: 'Las opciones son contratos con reglas propias. Antes de usarlas conviene entender estas palabras.',
    terminos: [
      { id: 'opcion', termino: 'Opción', definicion: 'Una opción es un contrato que da el derecho, pero no la obligación, de comprar o vender un activo (por ejemplo, 100 acciones) a un precio fijado y antes de una fecha determinada. Por ese derecho se paga una prima.', ejemplo: 'Un contrato de opción sobre una acción estadounidense normalmente representa 100 acciones de esa empresa.' },
      { id: 'call', termino: 'Call', definicion: 'Un call es una opción de compra: da el derecho a comprar el activo al precio de ejercicio (strike) hasta el vencimiento. Quien compra un call gana valor, en general, cuando el precio del activo sube.', ejemplo: 'Un call con strike de 100 dólares da derecho a comprar la acción a 100 dólares, aunque en el mercado esté a 110.' },
      { id: 'put', termino: 'Put', definicion: 'Un put es una opción de venta: da el derecho a vender el activo al precio de ejercicio (strike) hasta el vencimiento. Quien compra un put gana valor, en general, cuando el precio del activo baja.', ejemplo: 'Un put con strike de 100 dólares da derecho a vender la acción a 100 dólares, aunque en el mercado haya caído a 90.' },
      { id: 'strike', termino: 'Strike (precio de ejercicio)', definicion: 'El strike es el precio fijo al que la opción permite comprar (call) o vender (put) el activo. Se elige al abrir el contrato y no cambia hasta el vencimiento.', ejemplo: 'Si la acción está a 50 dólares, se pueden encontrar opciones con strikes de 45, 50 o 55 dólares, cada una con una prima distinta.' },
      { id: 'vencimiento', termino: 'Vencimiento', definicion: 'El vencimiento es la fecha en que termina el contrato de opción. Después de esa fecha el derecho deja de existir: la opción se ejerce, se liquida o vence sin valor.', ejemplo: 'Una opción con vencimiento el tercer viernes del mes deja de negociarse ese día.' },
      { id: 'prima', termino: 'Prima', definicion: 'La prima es el precio que se paga por comprar una opción. Para quien compra la opción, es la pérdida máxima posible; para quien la vende, es lo que recibe a cambio de asumir la obligación.', ejemplo: 'Si un call cotiza a 2 dólares y el contrato representa 100 acciones, la prima total es de 200 dólares.' },
    ],
  },
  {
    id: 'comparar-contratos',
    titulo: 'Términos para comparar contratos de opciones',
    intro: 'Dos contratos sobre la misma acción pueden comportarse de forma muy distinta. Estas palabras explican por qué.',
    terminos: [
      { id: 'dinero', termino: 'Dentro, en o fuera del dinero (ITM, ATM, OTM)', definicion: 'Dentro, en o fuera del dinero indica dónde está el strike de una opción frente al precio actual del activo. Dentro (ITM), ejercerla ya tendría valor; en el dinero (ATM), el strike está muy cerca del precio; fuera (OTM), ejercerla todavía no tendría valor.', ejemplo: 'Con la acción a 100 dólares, un call con strike de 90 está dentro del dinero, uno de 100 está en el dinero y uno de 110 está fuera del dinero. En un put es al revés.', claves: ['dentro del dinero', 'en el dinero', 'fuera del dinero', 'ITM', 'ATM', 'OTM'] },
      { id: 'spread', termino: 'Spread (bid y ask)', definicion: 'El spread es la diferencia entre el bid, el precio más alto que alguien ofrece por comprar, y el ask, el precio más bajo al que alguien acepta vender. Cuanto más amplio es, más cuesta entrar y salir de un contrato.', ejemplo: 'Si una opción tiene bid de 1,90 y ask de 2,10 dólares, el spread es de 0,20 dólares: unos 20 dólares por un contrato de 100 acciones.', claves: ['spread', 'bid'] },
      { id: 'open-interest', termino: 'Open interest (interés abierto)', definicion: 'El open interest es la cantidad de contratos de una opción que siguen abiertos, es decir, que no se han cerrado, ejercido ni vencido. Junto con el volumen, ayuda a saber si un contrato tiene liquidez.', ejemplo: 'El volumen cuenta los contratos negociados hoy; el open interest, los que siguen abiertos. Un contrato con muy poco de ambos puede ser difícil de vender a un precio razonable.', claves: ['open interest', 'interés abierto'] },
      { id: 'griegas', termino: 'Griegas', definicion: 'Las griegas son medidas que estiman cuánto puede cambiar el precio de una opción cuando cambia uno de los factores que la afectan. Las más usadas son delta (precio del activo), gamma (cambio del delta), theta (tiempo) y vega (volatilidad).', ejemplo: 'Dos calls sobre la misma acción pueden tener griegas muy distintas: uno reacciona más al movimiento y otro pierde valor más rápido con el tiempo.', claves: ['griegas', 'delta', 'theta'] },
      { id: 'delta', termino: 'Delta', definicion: 'El delta estima cuánto podría cambiar el precio de una opción cuando el activo se mueve un dólar, si lo demás sigue igual. En un call va de 0 a 1 y en un put, de 0 a -1.', ejemplo: 'Si un call tiene delta de 0,50 y la acción sube un dólar, su precio podría subir unos 0,50 dólares por acción: cerca de 50 dólares por contrato.' },
      { id: 'theta', termino: 'Theta', definicion: 'El theta estima cuánto valor podría perder una opción con cada día que pasa, si lo demás sigue igual. Suele acelerarse al acercarse el vencimiento, sobre todo en opciones en el dinero.', ejemplo: 'Un theta de -0,05 indica que la opción podría perder unos 0,05 dólares por acción al día: cerca de 5 dólares por contrato.' },
      { id: 'volatilidad-implicita', termino: 'Volatilidad implícita', definicion: 'La volatilidad implícita es el tamaño del movimiento que el mercado espera del activo, deducido del precio de sus opciones. No dice hacia dónde irá el precio; cuando sube, las opciones suelen encarecerse, y cuando baja, abaratarse.', ejemplo: 'Antes de que una empresa publique resultados, la volatilidad implícita suele subir; después del anuncio suele caer, y la opción puede perder valor aunque la acción se mueva poco.', claves: ['volatilidad'] },
    ],
  },
];

export const TERMINOS = GLOSARIO.flatMap(g => g.terminos);

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Términos del glosario que aparecen en un texto (por ejemplo, el de un taller), para enlazarlos desde esa página. */
export function terminosEnTexto(texto: string): Termino[] {
  const t = sinTildes(texto);
  return TERMINOS.filter(x => (x.claves ?? [x.id.replace(/-/g, ' ')]).some(c => new RegExp(`\\b${sinTildes(c)}(s|es)?\\b`).test(t)));
}

/** Preguntas frecuentes de /glosario (AEO), también en llms.txt: respuesta directa que se entiende sola, coherente con las definiciones de arriba. */
export const PREGUNTAS_GLOSARIO = [
  { pregunta: '¿Cuál es la diferencia entre un call y un put?', respuesta: 'Un call da el derecho a comprar un activo a un precio fijo y un put da el derecho a venderlo, en ambos casos hasta el vencimiento. En general, quien compra un call busca que el precio suba y quien compra un put, que baje. Ambos pueden vencer sin valor, y entonces se pierde toda la prima pagada.' },
  { pregunta: '¿Cuál es la diferencia entre soporte y resistencia?', respuesta: 'Un soporte es una zona donde las caídas del precio se han detenido antes, como un piso; una resistencia es una zona donde las subidas se han frenado, como un techo. Ninguna es una garantía: ambas pueden romperse, y una resistencia superada con fuerza a veces pasa a funcionar como soporte.' },
  { pregunta: '¿Cómo se identifica una tendencia alcista en una gráfica?', respuesta: 'Una tendencia alcista se identifica comparando los giros del precio: cada máximo debe superar al anterior y cada mínimo debe quedar más arriba que el previo. También ayuda ver el precio por encima de una media móvil que sube. Conviene mirar la temporalidad, porque una misma acción puede ser alcista en semanas y bajista en horas.' },
  { pregunta: '¿Cómo saber si una tendencia alcista está perdiendo fuerza?', respuesta: 'Una tendencia alcista muestra debilidad cuando el precio deja de superar su máximo anterior o cae por debajo de su último mínimo importante. Una sola vela roja no basta: los retrocesos son normales. Ninguna de estas señales asegura un cambio de dirección; solo indican que conviene volver a leer la gráfica con calma.' },
  { pregunta: '¿Cómo se lee una vela japonesa?', respuesta: 'Una vela japonesa se lee mirando su cuerpo, su color y sus mechas. El cuerpo va del precio de apertura al de cierre; el color suele ser verde si cerró más arriba de donde abrió y rojo si cerró más abajo; las mechas marcan el precio más alto y el más bajo de ese periodo.' },
  { pregunta: '¿Qué significa una vela verde y una vela roja?', respuesta: 'Una vela verde significa que el precio cerró más arriba de donde abrió en ese periodo; una vela roja, que cerró más abajo. Los colores pueden cambiar según la plataforma, así que conviene revisarlos antes. Una sola vela no anuncia lo que viene: se lee junto con la tendencia, los niveles y el volumen.' },
  { pregunta: '¿Cuál es la diferencia entre una acción y una opción?', respuesta: 'Una acción es una parte de la propiedad de una empresa y no tiene fecha de vencimiento. Una opción es un contrato sobre un activo, como esas acciones: da el derecho a comprarlo o venderlo a un precio fijo hasta una fecha. Quien compra una opción no es socio de la empresa y puede perder toda la prima.' },
  { pregunta: '¿Cuál es la diferencia entre el strike y la prima de una opción?', respuesta: 'El strike es el precio fijo al que la opción permite comprar o vender el activo; la prima es lo que se paga por tener ese derecho. El strike no cambia hasta el vencimiento, mientras que la prima se mueve con el mercado: depende, entre otras cosas, del precio del activo y del tiempo que queda.' },
  { pregunta: '¿Qué son las griegas de las opciones?', respuesta: 'Las griegas son medidas que estiman cómo puede cambiar el precio de una opción. Delta mide el efecto del movimiento del activo; gamma, cuánto cambia el delta; theta, el paso del tiempo; y vega, la volatilidad implícita. Son estimaciones que cambian con el mercado, no garantías: sirven para comparar contratos antes de escoger uno.' },
  { pregunta: '¿Qué significan ITM, ATM y OTM en opciones?', respuesta: 'ITM, ATM y OTM indican dónde está el strike frente al precio del activo. ITM (dentro del dinero) significa que ejercer la opción ya tendría valor; ATM (en el dinero), que el strike está muy cerca del precio; y OTM (fuera del dinero), que ejercerla aún no tendría valor. Una opción OTM vence sin valor si no cambia esa situación.' },
  { pregunta: '¿Por qué un call puede perder valor aunque la acción suba?', respuesta: 'Un call puede perder valor aunque la acción suba porque su precio también depende del tiempo y de la volatilidad implícita. Si la subida es pequeña o lenta, el paso de los días (theta) puede restar más de lo que suma el movimiento (delta). También puede ocurrir si la volatilidad implícita cae de golpe.' },
  { pregunta: '¿Qué términos de trading conviene aprender primero?', respuesta: 'Conviene empezar por los términos que explican la gráfica: vela, temporalidad, tendencia, soporte, resistencia, media móvil y volumen. Con esa base se entiende qué está haciendo el precio. Después vienen las palabras de opciones, como call, put, strike, vencimiento y prima, que son contratos con reglas propias y con riesgo de pérdida.' },
];

/** «¿Cómo se lee la bolsa de valores?» (AEO) en /glosario, JSON-LD HowTo y llms.txt. «terminos»: ids del glosario que enlaza cada paso. */
export const LEER_LA_BOLSA = {
  pregunta: '¿Cómo se lee la bolsa de valores?',
  respuesta: 'La bolsa de valores se lee en la gráfica del precio de cada activo: primero eliges la temporalidad, después miras qué cuentan las velas, hacia dónde va la tendencia, en qué zonas se ha detenido el precio y cuánto volumen hubo. Leerla no es adivinar qué pasará, sino entender lo que ya muestra el precio.',
  pasos: [
    { nombre: 'Identifica el activo y la temporalidad', texto: 'Comprueba qué acción o índice estás mirando y cuánto tiempo representa cada vela. Para empezar, una gráfica diaria es más fácil de seguir: cada vela es un día.', terminos: ['accion', 'temporalidad'] },
    { nombre: 'Lee las velas', texto: 'Mira dónde abrió y dónde cerró el precio, y hasta dónde llegó antes de regresar. El cuerpo y las mechas cuentan qué pasó entre compradores y vendedores en ese periodo.', terminos: ['vela', 'mecha', 'cuerpo-de-la-vela', 'vela-alcista', 'vela-bajista'] },
    { nombre: 'Reconoce la tendencia', texto: 'Aléjate de la última vela y observa el conjunto: si los máximos y mínimos son cada vez más altos, la tendencia es alcista; si son cada vez más bajos, es bajista; si no hay dirección clara, es lateral. Una media móvil ayuda a verlo.', terminos: ['tendencia', 'tendencia-alcista', 'tendencia-bajista', 'tendencia-lateral', 'media-movil'] },
    { nombre: 'Marca los niveles importantes', texto: 'Señala las zonas donde el precio ya se detuvo varias veces: abajo, los soportes; arriba, las resistencias. Son zonas de referencia, no garantías, y pueden romperse.', terminos: ['soporte', 'resistencia'] },
    { nombre: 'Revisa el volumen', texto: 'Compara el volumen del movimiento con el habitual. Un movimiento con mucho volumen tuvo más participación detrás que uno con poco.', terminos: ['volumen'] },
    { nombre: 'Junta las piezas antes de sacar conclusiones', texto: 'Resume en una frase lo que ves: la tendencia, el nivel más cercano y lo que hizo el precio al llegar allí. Ningún dato por sí solo basta, y ninguna lectura asegura lo que hará el mercado.', terminos: ['analisis-tecnico'] },
  ],
};
