import Link from 'next/link';
import { Download } from 'lucide-react';
import { NIVELES } from '@/data/reto';
import { negrilla } from '@/lib/contenido/texto';

const INDICE = [
  ['entrar', 'Entrar a la administración'],
  ['resumen', 'El resumen de la academia'],
  ['editar', 'Cómo editar el contenido'],
  ['recetas', 'Tareas frecuentes, paso a paso'],
  ['alumnos', 'Alumnos y descargas'],
  ['correos', 'Correos'],
  ['reto', 'El Reto de la Gráfica'],
  ['academia', 'Clases 1 a 1, talleres, membresía y soporte'],
  ['privacidad', 'Privacidad y buenas prácticas'],
  ['problemas', 'Si algo no funciona'],
] as const;

export default function ManualPage() {
  return <article className="manual">
    <header className="admin-cabecera">
      <h1>Manual de uso</h1>
      <p>Todo lo que necesitas para administrar la academia sin conocimientos técnicos.</p>
      <p><a className="btn btn-green btn-sm" href="/manual-administracion.pdf" download="Manual de administración - Diana Gamboa.pdf"><Download size={16} aria-hidden="true" /> Descargar el manual en PDF</a></p>
    </header>

    <nav className="manual-indice" aria-label="Índice del manual">
      <ol>{INDICE.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ol>
    </nav>

    <section id="entrar">
      <h2>1. Entrar a la administración</h2>
      <ol>
        <li>Ve a la web y pulsa <strong>Iniciar sesión</strong>.</li>
        <li>Escribe el correo y la contraseña de tu cuenta de administración.</li>
        <li>Entrarás directamente a esta zona. También puedes escribir la dirección <code>/admin</code> después del dominio de la web.</li>
      </ol>
      <p>Desde el Portal del Alumno verás además el botón <strong>Administración</strong>. Solo la cuenta de Diana tiene acceso a esta zona.</p>
      <p className="manual-nota">La primera vez, Diana recibe un correo <strong>Crea tu contraseña de administración</strong>. Al pulsar el botón crea su contraseña y entra directamente aquí.</p>
      <p className="manual-nota">¿Olvidaste tu contraseña? Pulsa <strong>¿Olvidaste tu contraseña?</strong> en la pantalla de inicio de sesión y sigue el enlace que llega a tu correo.</p>
    </section>

    <section id="resumen">
      <h2>2. El resumen de la academia</h2>
      <p>Es la primera pantalla. Muestra:</p>
      <ul>
        <li><strong>Alumnos registrados</strong> y cuántos se sumaron en los últimos 7 y 30 días.</li>
        <li><strong>Aceptan novedades:</strong> cuántos autorizaron recibir correos de la academia.</li>
        <li><strong>Retos completados y abandonados</strong> (empezados y no terminados).</li>
        <li><strong>Nivel con el que llegan:</strong> el resultado del primer Reto de cada persona.</li>
        <li><strong>Aciertos por tema</strong> y <strong>preguntas en las que más se equivocan</strong>: te ayudan a decidir qué clases o materiales preparar.</li>
        <li><strong>Secciones más visitadas</strong> del portal y <strong>recursos más descargados</strong>.</li>
      </ul>
      <p className="manual-nota">Pasa el cursor (o el dedo) sobre una barra para ver el detalle.</p>
    </section>

    <section id="editar">
      <h2>3. Cómo editar el contenido</h2>
      <ol>
        <li>En el menú, entra a <strong>Contenido de la web</strong>.</li>
        <li>Elige la parte que quieres cambiar (por ejemplo, <strong>Página principal</strong>).</li>
        <li>Cambia los textos, imágenes o enlaces que necesites.</li>
        <li>Pulsa <strong>Guardar y publicar</strong> (abajo). Los cambios aparecen en la web <strong>al instante</strong>.</li>
        <li>Pulsa <strong>Ver en la web</strong> para comprobar cómo quedó.</li>
      </ol>
      <p>Si intentas salir con cambios sin guardar, el navegador te avisará.</p>

      <h3>Formato de los textos</h3>
      <ul>
        <li><strong>Párrafos:</strong> deja una línea en blanco entre un párrafo y otro.</li>
        <li><strong>Negrita:</strong> escribe dos asteriscos antes y después: <code>**leer el mercado**</code> se ve como <strong>leer el mercado</strong>.</li>
        <li><strong>Subtítulos</strong> (solo en términos y privacidad): empieza la línea con <code># </code>.</li>
      </ul>

      <h3>Listas (videos, recursos, espacios, bloques de la historia…)</h3>
      <ul>
        <li>Pulsa el nombre de un elemento para abrirlo y editarlo.</li>
        <li>Con las flechas <strong>↑ ↓</strong> cambias su orden; con el botón de copiar lo <strong>duplicas</strong>; con la papelera lo <strong>quitas</strong>.</li>
        <li>Con <strong>Añadir…</strong> creas uno nuevo al final.</li>
      </ul>

      <h3>Imágenes y archivos</h3>
      <ul>
        <li>Pulsa <strong>Subir imagen</strong> o <strong>Cambiar</strong> y elige el archivo de tu computador. Verás una vista previa.</li>
        <li><strong>Logos:</strong> PNG o SVG con fondo transparente.</li>
        <li><strong>Fotos de Diana:</strong> JPG o WebP de al menos 1200 px de ancho. Para la foto principal de la portada, lo ideal es un recorte sin fondo (PNG o WebP transparente).</li>
        <li><strong>PDF y otros archivos:</strong> hasta 20 MB.</li>
      </ul>
      <p className="manual-nota">Recuerda pulsar <strong>Guardar y publicar</strong> después de subir una imagen: subirla no la publica por sí sola.</p>

      <h3>Deshacer un cambio</h3>
      <ul>
        <li>Abre <strong>Historial y versiones anteriores</strong> al final de la sección y pulsa <strong>Restaurar</strong> en la versión que quieras.</li>
        <li><strong>Volver al contenido original</strong> recupera los textos con los que se entregó la web. Lo que tenías queda guardado en el historial.</li>
      </ul>
    </section>

    <section id="recetas">
      <h2>4. Tareas frecuentes, paso a paso</h2>
      <dl className="manual-recetas">
        <dt>Cambiar el logo</dt>
        <dd>Contenido de la web › <strong>Información general</strong> › <strong>Logo</strong> (encabezado) y <strong>Logo en negativo</strong> (pie de página verde) › Guardar y publicar.</dd>
        <dt>Cambiar el correo de contacto o las redes sociales</dt>
        <dd>Contenido de la web › <strong>Información general</strong> › <strong>Contacto y redes oficiales</strong>. Los avisos de estafas usan estos mismos datos.</dd>
        <dt>Cambiar el texto del botón Quiero aprender con Diana</dt>
        <dd>Información general › <strong>Texto del botón principal de registro</strong>. Cambia en todos los botones de la web a la vez.</dd>
        <dt>Añadir una playlist o un video a una serie</dt>
        <dd>Menú › <strong>Clases y recursos</strong> › pulsa la serie para abrirla › <strong>Añadir video o playlist</strong>: pega el enlace de YouTube, escribe un título y pulsa <strong>Añadir</strong>. Después, <strong>Guardar y publicar</strong>. Si el enlace es de una playlist, los alumnos ven la lista completa.</dd>
        <dt>Cambiar el orden de las series o de los videos</dt>
        <dd>Clases y recursos › usa las flechas ↑ ↓ junto a cada serie o video. Los números de las tarjetas se actualizan solos. Al terminar, <strong>Guardar y publicar</strong>.</dd>
        <dt>Crear una serie nueva</dt>
        <dd>Clases y recursos › <strong>Nueva serie</strong> › escribe el nombre. Aparece abierta para que añadas su resumen y sus playlists.</dd>
        <dt>Ocultar una serie sin borrarla</dt>
        <dd>Clases y recursos › pulsa el ojo junto a la serie. Vuelve a pulsarlo para mostrarla.</dd>
        <dt>Subir un PDF a la Biblioteca</dt>
        <dd>Clases y recursos › <strong>PDF y recursos</strong> › <strong>Subir archivo</strong> en el recurso (o <strong>Nuevo recurso</strong> para uno nuevo) › Guardar y publicar. El botón del portal cambia de <strong>Próximamente</strong> a <strong>Descargar</strong>. <strong>El primer recurso es también el regalo de bienvenida</strong>; usa las flechas para cambiar el orden.</dd>
        <dt>Abrir la membresía del Salón</dt>
        <dd>Contenido de la web › <strong>Salón y Cursos</strong> › <strong>Enlace de la membresía</strong>: pega el enlace oficial (por ejemplo, el de membresías de YouTube). Mientras esté vacío, se muestra <strong>Próximamente</strong>.</dd>
        <dt>Publicar los cursos</dt>
        <dd>Salón y Cursos › <strong>Enlace de los cursos</strong>. Vacío = <strong>Próximamente</strong>.</dd>
        <dt>Mostrar u ocultar el Salón y los Cursos</dt>
        <dd>En la página principal: Página principal › <strong>Mostrar los espacios de pago</strong>. En el portal: Salón y Cursos › <strong>Mostrar esta sección en el Portal</strong>.</dd>
        <dt>Cambiar la historia de Sobre Diana</dt>
        <dd>Contenido de la web › <strong>Página Sobre Diana</strong> › <strong>Historia</strong>. Cada bloque tiene un tipo: párrafo, frase destacada, frase grande, lista, foto, separación entre partes o firma final.</dd>
        <dt>Publicar los términos y la política de privacidad</dt>
        <dd>Contenido de la web › <strong>Términos y privacidad</strong>.</dd>
        <dt>Activar Microsoft Clarity</dt>
        <dd>Crea un proyecto gratis en clarity.microsoft.com, copia su identificador y pégalo en Información general › <strong>Código de Microsoft Clarity</strong>. Menciónalo en la política de privacidad.</dd>
      </dl>
    </section>

    <section id="alumnos">
      <h2>5. Alumnos y descargas</h2>
      <ul>
        <li><strong>Buscar y filtrar:</strong> por nombre o correo, por nivel inicial del Reto y por fecha de registro. Pulsa <strong>Filtrar</strong>.</li>
        <li><strong>Pasar de página:</strong> la lista muestra 50 personas a la vez. Abajo están los números de página y los botones <strong>Anterior</strong> y <strong>Siguiente</strong>. Arriba ves el total de personas.</li>
        <li><strong>Descargar Excel o CSV:</strong> descarga la lista con los filtros que tengas aplicados (una fila por alumno, con su nivel inicial, sus aciertos por tema y su nivel actual).</li>
        <li><strong>Detalle de cada intento del Reto:</strong> una fila por respuesta, para análisis más profundos.</li>
        <li><strong>Crear un alumno:</strong> botón <strong>Crear alumno</strong>. Escribe su nombre y su correo: recibirá un correo con una <strong>contraseña provisional</strong> y, al entrar por primera vez, creará la suya.</li>
        <li><strong>Eliminar una cuenta:</strong> botón <strong>…</strong> › <strong>Eliminar cuenta y datos</strong>. Úsalo cuando un alumno lo pida. No se puede deshacer. Los alumnos también pueden eliminar su cuenta desde <strong>Mi cuenta</strong>.</li>
      </ul>
    </section>

    <section id="correos">
      <h2>6. Correos</h2>
      <ul>
        <li><strong>Lista de novedades:</strong> solo quienes marcaron <strong>Quiero recibir novedades</strong>. Descárgala en Excel o CSV para usarla en Mailchimp, Brevo u otra herramienta, o copia todos los correos de una vez.</li>
        <li><strong>Correos automáticos:</strong> recuperación de contraseña y contraseña provisional (al crear un alumno). Al registrarse no se envía ningún correo: el alumno entra directo a su portal. Los envía la academia con Resend, con el diseño de la web. En <strong>Correos</strong> puedes ver cómo se ve cada uno.</li>
      </ul>
      <p className="manual-nota">Al escribir a varios alumnos desde tu correo, usa siempre <strong>CCO</strong> (copia oculta).</p>
    </section>

    <section id="reto">
      <h2>7. El Reto de la Gráfica</h2>
      <p>Cinco retos con 20 respuestas: velas (8), movimiento del precio (3), líneas de tendencia (2), niveles (2) y medias móviles (5). Solo puntúa el <strong>primer intento</strong> de cada pregunta. Niveles:</p>
      <ul>{NIVELES.map(n => <li key={n.nombre}><strong>{n.nombre}</strong> ({n.min}–{n.max} puntos): {negrilla(n.mensaje)}</li>)}</ul>
      <p>Lo pueden hacer visitantes sin cuenta y alumnos. Si un visitante se registra después desde el mismo dispositivo, su resultado pasa a su cuenta. Se conserva el primer resultado (nivel inicial) y los siguientes muestran su progreso.</p>
      <h3>Ver los resultados</h3>
      <ol>
        <li>Entra a <strong>Resultados del Reto</strong> en el menú. Verás cada partida: fecha, persona (o <strong>Visitante sin cuenta</strong>), puntaje sobre 20, nivel, aciertos por tema y cuánto tardó.</li>
        <li>Filtra por nombre o correo, por alumnos o visitantes, por nivel, por fechas o por partidas sin terminar.</li>
        <li>Pulsa <strong>Ver respuestas</strong> para ver la partida pregunta por pregunta (si acertó a la primera y cuántos intentos necesitó) y todas las partidas de esa persona.</li>
        <li>Desde <strong>Alumnos</strong>, el enlace <strong>Ver sus retos</strong> bajo el nivel inicial lleva directo a los retos de ese alumno.</li>
        <li>Para trabajar en Excel, pulsa <strong>Descargar detalle (Excel)</strong>.</li>
      </ol>
      <p>Todo se guarda automáticamente mientras la persona juega: si abandona a la mitad, la partida aparece como <strong>Sin terminar</strong>.</p>
    </section>

    <section id="academia">
      <h2>8. Mentorías 1:1, talleres, membresía y soporte</h2>
      <dl className="manual-recetas">
        <dt>Encender o apagar las mentorías</dt>
        <dd>En <strong>Mentorías 1:1</strong>, arriba, está el interruptor. Apagadas, los alumnos no las ven ni pueden solicitarlas; quien ya tiene una mentoría o una clase conserva su acceso. El cambio se aplica al instante.</dd>
        <dt>Mentorías 1:1: solicitudes</dt>
        <dd>Los alumnos ven tu pantalla de bienvenida y envían el cuestionario en 3 pasos desde su portal. Te llega un correo y la solicitud aparece en <strong>Mentorías 1:1 → Por evaluar</strong>. Pulsa <strong>Gestionar mentoría</strong> para ver todas sus respuestas: al abrirla, el alumno ve <strong>Solicitud en evaluación</strong>. Desde ahí puedes aprobarla, pedir información adicional (el alumno responde desde su portal) o rechazarla.</dd>
        <dt>Sesión inicial de evaluación</dt>
        <dd>Al aprobar eliges fecha, hora, duración y precio (los valores sugeridos se cambian en <strong>Ajustes de las mentorías</strong>). Al alumno le llega la invitación: confirma el horario y paga con tarjeta dentro de la academia; el pago se confirma solo. Si un pago no se registra, pulsa <strong>Confirmar pago</strong>. Con el pago confirmado, le aparece <strong>Unirme a mi sesión por Zoom</strong>. Si necesitas cambiar la fecha, usa <strong>Cambiar fecha u hora</strong>: le llega un correo para confirmar el nuevo horario.</dd>
        <dt>Propuesta y clases</dt>
        <dd>Después de la sesión inicial, en la misma ficha creas la propuesta (programa, objetivo, contenidos, número de clases, duración, precio y PDF). El alumno la acepta y paga con tarjeta dentro de la academia, o elige <strong>No deseo continuar por ahora</strong>. Con el pago, la mentoría queda contratada sola (si no se registra, pulsa <strong>Confirmar pago del programa</strong>). Luego programa las clases numeradas (sin cobro: ya están pagadas). Cada clase tiene su sala de Zoom, recordatorios, material y grabación, que solo ve el alumno cuando tú la publicas. Al terminar, pulsa <strong>Marcar mentoría como finalizada</strong>.</dd>
        <dt>Observaciones privadas</dt>
        <dd>En cada ficha puedes anotar observaciones. Solo las ves tú: el alumno nunca tiene acceso a ellas.</dd>
        <dt>Clases privadas sueltas</dt>
        <dd>Para una clase acordada por otro medio, usa <strong>Programar una clase privada sin solicitud</strong>: eliges fecha, hora, duración y valor, y al alumno le llega un correo para confirmarla y pagarla. Con valor 0 queda confirmada de una vez.</dd>
        <dt>Grabación y PDF de una clase</dt>
        <dd>En la página de cada evento (o en <strong>Zoom, grabación y material</strong> de una clase de mentoría), sección <strong>Grabación y material</strong>: busca la grabación en la nube de Zoom y publícala, y sube el PDF. Solo la ven quienes pagaron.</dd>
        <dt>Reseñas</dt>
        <dd>Después de la clase, los alumnos pueden dejar su opinión (con fotos o PDF). Te llega un correo y queda en <strong>Reseñas</strong> <strong>por revisar</strong>: apruébala para publicarla en la web y en el portal, recházala o elimínala.</dd>
        <dt>Talleres grabados</dt>
        <dd>En <strong>Talleres grabados</strong> crea el taller, sube el video editado (hasta 50 MB; si pesa más, súbelo a YouTube como <strong>oculto</strong> o a Vimeo y pega el enlace) y el PDF. Puede ser de pago único, solo para miembros o gratis.</dd>
        <dt>Membresía</dt>
        <dd>En <strong>Membresía</strong> defines el valor mensual o anual, los beneficios y el % de descuento en clases 1 a 1 y talleres. Se cobra sola cada periodo con Stripe y el alumno la cancela cuando quiera. A los miembros del canal de YouTube actívales la membresía a mano.</dd>
        <dt>Soporte</dt>
        <dd>Los alumnos escriben desde <strong>Soporte</strong> en su portal y te llega un correo. Responde en <strong>Soporte</strong>: al alumno le llega tu respuesta por correo. Al cerrar la consulta, el chat queda solo para leer y el alumno recibe una encuesta corta (cómo estuvo la atención y qué mejorar). Las respuestas están en <strong>Soporte</strong> → <strong>Encuestas</strong>.</dd>
        <dt>Saldo a favor en lugar de devolución</dt>
        <dd>Dentro de cada consulta (o en <strong>Saldo a favor</strong>) puedes darle saldo al alumno: al pagar una clase, un evento o un taller elige si lo usa, y lo ve en <strong>Mi cuenta</strong>. Las devoluciones de dinero se siguen haciendo desde Stripe.</dd>
      </dl>
    </section>

    <section id="privacidad">
      <h2>9. Privacidad y buenas prácticas</h2>
      <ul>
        <li>Cada alumno solo ve sus propios datos. Solo las cuentas administradoras ven los datos de todos.</li>
        <li>No compartas tu contraseña: la cuenta de administración es solo tuya.</li>
        <li>Guarda los archivos descargados (Excel, CSV) en un lugar seguro: contienen datos personales.</li>
        <li>Cierra sesión al usar un computador compartido.</li>
      </ul>
    </section>

    <section id="problemas">
      <h2>10. Si algo no funciona</h2>
      <dl className="manual-recetas">
        <dt>Guardé y no veo el cambio en la web</dt>
        <dd>Recarga la página. En el celular, cierra la pestaña y vuelve a abrirla.</dd>
        <dt>Tu sesión expiró o no tienes permiso</dt>
        <dd>Cierra sesión, vuelve a entrar e intenta de nuevo. Tus cambios no se pierden mientras no cierres la página.</dd>
        <dt>Un alumno no recibe el correo de confirmación</dt>
        <dd>Pídele que revise <strong>spam</strong> o <strong>promociones</strong>. Si sigue sin llegar, puede pedir uno nuevo con <strong>¿Olvidaste tu contraseña?</strong>.</dd>
        <dt>Una imagen no se sube</dt>
        <dd>Revisa que pese menos de 20 MB y que sea JPG, PNG, WebP o SVG.</dd>
      </dl>
      <p>Para la configuración técnica (claves, dominio, Resend) consulta el documento <strong>Puesta en marcha</strong> que entregó el desarrollador (archivo <code>docs/PUESTA-EN-MARCHA.md</code> del proyecto) o escribe a K&amp;T.</p>
      <p><Link href="/admin" className="btn btn-outline btn-sm">Volver al resumen</Link></p>
    </section>
  </article>;
}
