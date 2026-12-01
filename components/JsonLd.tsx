/** Datos estructurados (schema.org) para buscadores y asistentes de IA. */
export default function JsonLd({ datos }: { datos: object | object[] }) {
  const json = JSON.stringify(datos).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
