import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { eventosPublicos } from '@/lib/eventos/publico';
import { fechaEvento } from '@/lib/eventos/formato';

/** Imagen para redes (Open Graph) de cada evento: título, fecha y marca, generada al vuelo con next/og. */
export const alt = 'Taller en vivo con Diana Gamboa';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const VERDE = '#0F4131';
const VERDE_OSCURO = '#0A2F23';
const DORADO = '#CBA52F';
const DORADO_CLARO = '#DDBE5C';

/** Velas decorativas (alto del cuerpo, alcista o bajista) para el borde derecho. */
const VELAS = [[90, 1], [130, 1], [70, 0], [160, 1], [110, 0], [200, 1], [150, 1], [240, 1]] as const;

const leer = (archivo: string) => readFile(join(process.cwd(), archivo));

export default async function Imagen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [e] = await eventosPublicos(slug);
  const [regular, negrita, logo] = await Promise.all([
    leer('app/fonts/og/CenturyGothic-Regular.ttf'),
    leer('app/fonts/og/CenturyGothic-Bold.ttf'),
    leer('public/brand/logo-dg-light.png'),
  ]);
  const titulo = e?.titulo ?? 'Talleres en vivo';
  const fecha = e ? fechaEvento(e) : 'Academia Diana Gamboa';
  const etiqueta = (e?.etiqueta || 'Taller en vivo').toUpperCase();
  const tamTitulo = titulo.length > 60 ? 54 : titulo.length > 34 ? 66 : 80;

  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: `linear-gradient(135deg, ${VERDE} 0%, ${VERDE_OSCURO} 100%)`, fontFamily: 'Century Gothic', color: '#FFFFFF', position: 'relative' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, background: DORADO, display: 'flex' }} />
      <div style={{ position: 'absolute', right: 56, bottom: 0, display: 'flex', alignItems: 'flex-end', gap: 18, opacity: 0.22 }}>
        {VELAS.map(([alto, sube], i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ width: 3, height: 34, background: sube ? DORADO_CLARO : '#FFFFFF' }} />
            <div style={{ width: 22, height: alto, background: sube ? DORADO_CLARO : '#FFFFFF', borderRadius: 3 }} />
            <div style={{ width: 3, height: 30 + i * 6, background: sube ? DORADO_CLARO : '#FFFFFF' }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '56px 72px 56px 86px', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <img src={`data:image/png;base64,${logo.toString('base64')}`} width={174} height={100} alt="" />
          <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, letterSpacing: 4, color: VERDE, background: DORADO, padding: '10px 22px', borderRadius: 999 }}>{etiqueta}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', maxWidth: 780, fontSize: tamTitulo, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1 }}>{titulo}</div>
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 30, fontSize: 34, color: DORADO_CLARO }}>
            <div style={{ width: 44, height: 4, background: DORADO, marginRight: 18, display: 'flex' }} />
            {fecha}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: 'rgba(255,255,255,.82)' }}>
          <div style={{ display: 'flex' }}>En vivo con Diana Gamboa · Academia Diana Gamboa</div>
          <div style={{ display: 'flex', fontWeight: 700, color: '#FFFFFF' }}>dianagamboa.com</div>
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: 'Century Gothic', data: regular, weight: 400, style: 'normal' },
        { name: 'Century Gothic', data: negrita, weight: 700, style: 'normal' },
      ],
    },
  );
}
