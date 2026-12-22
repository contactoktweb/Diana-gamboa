/** Glosario «El idioma del mercado»: términos básicos con definición directa y un ejemplo corto (contenido educativo). */
export type Termino = { id: string; termino: string; definicion: string; ejemplo: string };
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
];

export const TERMINOS = GLOSARIO.flatMap(g => g.terminos);

/** Preguntas frecuentes de /glosario (AEO), también en llms.txt: respuesta directa que se entiende sola, coherente con las definiciones de arriba. */
export const PREGUNTAS_GLOSARIO = [
  { pregunta: '¿Cuál es la diferencia entre un call y un put?', respuesta: 'Un call da el derecho a comprar un activo a un precio fijo y un put da el derecho a venderlo, en ambos casos hasta el vencimiento. En general, quien compra un call busca que el precio suba y quien compra un put, que baje. Ambos pueden vencer sin valor, y entonces se pierde toda la prima pagada.' },
  { pregunta: '¿Cuál es la diferencia entre soporte y resistencia?', respuesta: 'Un soporte es una zona donde las caídas del precio se han detenido antes, como un piso; una resistencia es una zona donde las subidas se han frenado, como un techo. Ninguna es una garantía: ambas pueden romperse, y una resistencia superada con fuerza a veces pasa a funcionar como soporte.' },
  { pregunta: '¿Cómo se lee una vela japonesa?', respuesta: 'Una vela japonesa se lee mirando su cuerpo, su color y sus mechas. El cuerpo va del precio de apertura al de cierre; el color suele ser verde si cerró más arriba de donde abrió y rojo si cerró más abajo; las mechas marcan el precio más alto y el más bajo de ese periodo.' },
  { pregunta: '¿Cuál es la diferencia entre una acción y una opción?', respuesta: 'Una acción es una parte de la propiedad de una empresa y no tiene fecha de vencimiento. Una opción es un contrato sobre un activo, como esas acciones: da el derecho a comprarlo o venderlo a un precio fijo hasta una fecha. Quien compra una opción no es socio de la empresa y puede perder toda la prima.' },
  { pregunta: '¿Cuál es la diferencia entre el strike y la prima de una opción?', respuesta: 'El strike es el precio fijo al que la opción permite comprar o vender el activo; la prima es lo que se paga por tener ese derecho. El strike no cambia hasta el vencimiento, mientras que la prima se mueve con el mercado: depende, entre otras cosas, del precio del activo y del tiempo que queda.' },
  { pregunta: '¿Qué términos de trading conviene aprender primero?', respuesta: 'Conviene empezar por los términos que explican la gráfica: vela, temporalidad, tendencia, soporte, resistencia, media móvil y volumen. Con esa base se entiende qué está haciendo el precio. Después vienen las palabras de opciones, como call, put, strike, vencimiento y prima, que son contratos con reglas propias y con riesgo de pérdida.' },
];
