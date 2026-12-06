// LA IMAGEN PARA COMPARTIR «MI AÑO» (5/12): la lámina de cierre como PNG de 1080 × 1920, con las medallas
// prendidas en las esquinas de abajo. La app la baja y la comparte; los textos vienen armados de la app (`nucleo/imagenDelAnio.ts`).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { BRILLO_DE_MEDALLA, cintaDeMedalla, leerImagenDelAnio, PRENDIDA, PRENDIDAS } from '@nucleo/imagenDelAnio';
import { DEL_ANIO, DE_VIDA, type Logro } from '@nucleo/logros';
import { paletaDe } from '@nucleo/paletas';
import { arcoDelLogo, puntoDelLogo, LOGO } from '@nucleo/logo';
// La web no compila `movil/`, pero estos dos son datos sueltos, sin React Native.
import { DIBUJOS } from '../../../../movil/src/logros/dibujos';
import { DEL_ANIO as K, MATERIAL } from '../../../../movil/src/coloresFijos';

export const runtime = 'nodejs';

const W = 1080;
const H = 1920;
// Se diseña en los puntos del teléfono de la lámina (390 de ancho) y se agranda.
const S = W / 390;
const u = (n: number) => Math.round(n * S * 10) / 10;

const FUENTES = join(process.cwd(), 'movil', 'assets', 'fuentes');
// Los de `movil/assets/cuerpos` pasados a PNG: el que dibuja la imagen no lee WebP. Si cambia un cuerpo, se vuelven a pasar.
const CARPETA_CUERPOS = join(process.cwd(), 'src', 'app', 'compartir', 'anio', 'cuerpos');
const CUERPOS: Record<string, string> = { 1: 'cuerpo-1', 2: 'cuerpo-2', 3: 'cuerpo-3-brillo', 5: 'cuerpo-5', 6: 'cuerpo-6', 7: 'cuerpo-7' };

const alfa = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
const svg = (viewBox: string, cuerpo: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${cuerpo}</svg>`)}`;

function logroDe(idBase: string): Logro | null {
  const delAnio = /^\d{4}-(.+)$/.exec(idBase);
  return (delAnio ? DEL_ANIO.find((l) => l.id === delAnio[1]) : DE_VIDA.find((l) => l.id === idBase)) ?? null;
}
function medalla(l: Logro): string | null {
  const dibujo = DIBUJOS[l.familia === 'delAnio' ? `anio:${l.id}` : l.id];
  return dibujo ? svg('0 0 64 64', dibujo.replaceAll('currentColor', MATERIAL[l.material])) : null;
}

/** Octógono de w × h con las esquinas cortadas en c: el fondo de las celdas y el marco. */
const octogono = (w: number, h: number, c: number, m = 0) =>
  `${c + m},${m} ${w - c - m},${m} ${w - m},${c + m} ${w - m},${h - c - m} ${w - c - m},${h - m} ${c + m},${h - m} ${m},${h - c - m} ${m},${c + m}`;

// Estrellas fijas (siempre las mismas: que dos imágenes del mismo año no difieran en el cielo).
const ESTRELLAS = Array.from({ length: 46 }, (_, i) => {
  const a = (i * 7919 + 13) % 997;
  return { x: (a * 389) % 390, y: (a * 613 + i * 41) % 693, r: 0.6 + ((i * 37) % 10) / 10, o: 0.25 + ((i * 53) % 50) / 100 };
});

// Dónde van las prendidas: el ancho de la lámina, el piso y su tamaño (el tope del cierre en el teléfono).
const CAJA = { izquierda: 34, ancho: 322, piso: 664, escala: 1.2 };

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const d = leerImagenDelAnio(params.get('d'));
  if (!d) return new Response('Faltan los datos', { status: 400 });
  const pal = paletaDe(d.rango, d.planeta);

  const [inter4, inter5, inter6, outfit2, outfit3, mono4] = await Promise.all(
    ['Inter_400Regular', 'Inter_500Medium', 'Inter_600SemiBold', 'Outfit_200ExtraLight', 'Outfit_300Light', 'GeistMono_400Regular'].map((f) => readFile(join(FUENTES, `${f}.ttf`))),
  );
  const archivoCuerpo = d.rango === 4 ? `cuerpo-${(d.planeta ?? 'ceres').toLowerCase()}-brillo` : CUERPOS[d.rango];
  const cuerpo = await readFile(join(CARPETA_CUERPOS, `${archivoCuerpo}.png`))
    .then((b) => `data:image/png;base64,${b.toString('base64')}`)
    .catch(() => null);

  const medallas = d.medallas.map(logroDe).filter((l): l is Logro => !!l);
  const arco = arcoDelLogo();
  const punto = puntoDelLogo();
  const largo = 2 * Math.PI * 40;
  const BAJO_MARCO = 679;

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', position: 'relative', backgroundColor: K.cielo, fontFamily: 'Inter', color: K.tinta, overflow: 'hidden' }}>
        {/* La luz del rango y el cuerpo, donde los pone la lámina de cierre (cuerpo [110, -236, 1.15], luz [80, -200, 1.4]). */}
        <div style={{ position: 'absolute', left: u(275 - 364), top: u(222 - 364), width: u(728), height: u(728), borderRadius: u(364), backgroundImage: `radial-gradient(circle, ${alfa(pal.principal, 0.42)} 0%, ${alfa(pal.apagado, 0.14)} 55%, ${alfa(pal.apagado, 0)} 100%)` }} />
        {ESTRELLAS.map((e, i) => (
          <div key={i} style={{ position: 'absolute', left: u(e.x), top: u(e.y), width: u(e.r * 2), height: u(e.r * 2), borderRadius: u(e.r), backgroundColor: alfa(K.blanco, e.o) }} />
        ))}
        {cuerpo && <img src={cuerpo} width={u(529)} height={u(529)} style={{ position: 'absolute', left: u(305 - 264.5), top: u(186 - 264.5) }} />}
        {/* Abajo el cielo se oscurece, para que se lean las celdas y se vean las medallas. */}
        <div style={{ position: 'absolute', left: 0, top: u(300), width: W, height: u(393), backgroundImage: `linear-gradient(to bottom, ${alfa(K.cielo, 0)} 0%, ${alfa(K.cielo, 0.75)} 45%, ${alfa(K.cielo, 0.92)} 100%)` }} />

        {/* El marco, y las medallas prendidas en sus esquinas de abajo. */}
        <img
          src={svg(`0 0 390 ${BAJO_MARCO + 2}`, `<polygon points="${octogono(390, BAJO_MARCO + 2, 26, 14)}" fill="none" stroke="${alfa(pal.claro, 0.55)}" stroke-width="1.2"/>`)}
          width={W}
          height={u(BAJO_MARCO + 2)}
          style={{ position: 'absolute', left: 0, top: 0 }}
        />

        {/* La lámina de cierre, sin los botones. */}
        <div style={{ position: 'absolute', left: u(34), top: u(64), width: u(322), display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: u(10.5), letterSpacing: u(2.7), color: pal.claro, fontWeight: 500 }}>{d.kicker.toUpperCase()}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: u(8) }}>
              <img
                src={svg('-60 -60 120 120', `<circle r="${LOGO.planeta}" fill="${K.tenue}" fill-opacity="0.35"/><path d="${arco.d}" fill="none" stroke="${K.sub}" stroke-width="${LOGO.trazo}" stroke-linecap="round"/><circle cx="${punto.x}" cy="${punto.y}" r="${LOGO.punto}" fill="${K.blanco}"/>`)}
                width={u(36)}
                height={u(36)}
              />
              <div style={{ fontFamily: 'Outfit', fontWeight: 300, fontSize: u(17) }}>Ascent</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: u(16), marginTop: u(12) }}>
            <div style={{ display: 'flex', position: 'relative', width: u(104), height: u(104), alignItems: 'center', justifyContent: 'center' }}>
              <img
                src={svg('0 0 92 92', `<circle cx="46" cy="46" r="40" fill="${alfa(K.cielo, 0.5)}" stroke="${alfa(K.blanco, 0.2)}" stroke-width="6"/><circle cx="46" cy="46" r="40" fill="none" stroke="${pal.claro}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${largo} ${largo}" stroke-dashoffset="${largo * (1 - d.porciento / 100)}" transform="rotate(-90 46 46)"/>`)}
                width={u(104)}
                height={u(104)}
                style={{ position: 'absolute', left: 0, top: 0 }}
              />
              <div style={{ fontFamily: 'Geist Mono', fontSize: u(19), color: K.tinta }}>{`${Math.round(d.porciento)} %`}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div style={{ fontFamily: 'Outfit', fontWeight: 200, fontSize: u(78), lineHeight: 1, letterSpacing: u(-2.3), textShadow: `0 ${u(1)}px ${u(14)}px ${alfa(K.negro, 0.55)}` }}>{d.dias}</div>
              <div style={{ fontSize: u(13.5), color: K.sub, marginTop: u(5) }}>{d.deLos}</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: u(8), marginTop: u(18) }}>
            {d.celdas.map((c) => (
              <div key={c.titulo} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'relative', width: u(156), height: u(84), padding: `${u(10)}px ${u(12)}px ${u(9)}px` }}>
                <img
                  src={svg('0 0 156 84', `<polygon points="${octogono(156, 84, 9, 0.5)}" fill="${alfa(K.cielo, 0.84)}" stroke="${alfa(K.blanco, 0.22)}" stroke-width="1"/>`)}
                  width={u(156)}
                  height={u(84)}
                  style={{ position: 'absolute', left: 0, top: 0 }}
                />
                <div style={{ fontSize: u(9), letterSpacing: u(1.8), color: K.tenue }}>{c.titulo.toUpperCase()}</div>
                <div style={{ fontFamily: 'Outfit', fontWeight: 300, fontSize: u(c.palabra ? 24 : 30), lineHeight: 1.05 }}>{c.valor}</div>
                <div style={{ fontSize: u(10.5), color: K.tenue }}>{c.pie}</div>
              </div>
            ))}
          </div>
        </div>

        {medallas.map((l, i) => {
          const lugar = PRENDIDAS[i];
          const e = CAJA.escala;
          const ancho = PRENDIDA.ancho * e;
          const metal = MATERIAL[l.material];
          const disco = medalla(l);
          const borde = CAJA.izquierda + lugar.x * e - ancho / 2;
          return (
            <div
              key={l.id}
              style={{
                position: 'absolute',
                left: u(lugar.lado === 'izquierda' ? borde : W / S - borde - ancho),
                top: u(CAJA.piso - lugar.alto * e - (PRENDIDA.cinta + PRENDIDA.disco) * e),
                width: u(ancho),
                display: 'flex',
                flexDirection: 'column',
                transform: `rotate(${lugar.giro}deg)`,
              }}
            >
              <img src={svg('0 0 56 46', cintaDeMedalla({ lazo: K.lazo, raya: K.rayaDelLazo, metal }))} width={u(ancho)} height={u(PRENDIDA.cinta * e)} />
              <div style={{ display: 'flex', position: 'relative', width: u(ancho), height: u(PRENDIDA.disco * e), borderRadius: u(ancho / 2), boxShadow: `0 ${u(5)}px ${u(14)}px ${alfa(K.negro, 0.7)}` }}>
                {disco && <img src={disco} width={u(ancho)} height={u(ancho)} />}
                <img src={svg('0 0 64 64', BRILLO_DE_MEDALLA)} width={u(ancho)} height={u(ancho)} style={{ position: 'absolute', left: 0, top: 0 }} />
              </div>
            </div>
          );
        })}
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: 'Inter', data: inter4, weight: 400 },
        { name: 'Inter', data: inter5, weight: 500 },
        { name: 'Inter', data: inter6, weight: 600 },
        { name: 'Outfit', data: outfit2, weight: 200 },
        { name: 'Outfit', data: outfit3, weight: 300 },
        { name: 'Geist Mono', data: mono4, weight: 400 },
      ],
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    },
  );
}
