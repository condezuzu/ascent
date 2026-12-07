// LA IMAGEN PARA COMPARTIR «MI AÑO» (5/12): la lámina de cierre como PNG de 1080 × 1920, con las medallas
// prendidas en las esquinas de abajo. La app la baja y la comparte; los textos vienen armados de la app (`nucleo/imagenDelAnio.ts`).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { BRILLO_DE_MEDALLA, cintaDeMedalla, leerImagenDelAnio, PRENDIDA, PRENDIDAS } from '@nucleo/imagenDelAnio';
import { claveDeDibujo, DEL_ANIO, DE_VIDA, type Logro } from '@nucleo/logros';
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

/** La luz y las estrellas, detrás del cuerpo; y el oscurecido de abajo, delante (solo su franja: cuesta lo que mide). */
function fondo(pal: ReturnType<typeof paletaDe>): [string, string] {
  // El degradado llega a 0 en la esquina del cuadrado (`circle` de CSS es hasta la esquina más lejana) y se recorta en
  // el círculo: por eso el radio del degradado es 364 · √2 y no 364.
  const caja = `0 0 390 ${H / S}`;
  return [
    svg(caja, [
      `<defs><radialGradient id="luz" gradientUnits="userSpaceOnUse" cx="275" cy="222" r="${364 * Math.SQRT2}"><stop offset="0" stop-color="${pal.principal}" stop-opacity="0.42"/><stop offset="0.55" stop-color="${pal.apagado}" stop-opacity="0.14"/><stop offset="1" stop-color="${pal.apagado}" stop-opacity="0"/></radialGradient></defs>`,
      `<circle cx="275" cy="222" r="364" fill="url(#luz)"/>`,
      ...ESTRELLAS.map((e) => `<circle cx="${e.x + e.r}" cy="${e.y + e.r}" r="${e.r}" fill="${K.blanco}" fill-opacity="${e.o}"/>`),
    ].join('')),
    svg('0 0 390 393', [
      `<defs><linearGradient id="oscuro" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${K.cielo}" stop-opacity="0"/><stop offset="0.45" stop-color="${K.cielo}" stop-opacity="0.75"/><stop offset="1" stop-color="${K.cielo}" stop-opacity="0.92"/></linearGradient></defs>`,
      `<rect x="0" y="0" width="390" height="393" fill="url(#oscuro)"/>`,
    ].join('')),
  ];
}

/**
 * El marco octogonal: cuatro rayas y cuatro esquinas chicas. Dibujado entero del tamaño de la imagen costaba 0,6 s
 * (lo que cuesta es el área, no el trazo).
 */
function marco(color: string, bajoMarco: number) {
  const [a, b, x0, x1, y0, y1, c, g] = [14, 390 - 14, 40, 350, 40, bajoMarco + 2 - 40, 26, 1.2];
  const raya = (left: number, top: number, width: number, height: number) => (
    <div key={`${left}-${top}`} style={{ position: 'absolute', left: u(left), top: u(top), width: u(width), height: u(height), backgroundColor: color }} />
  );
  // Cada esquina: la diagonal en su cuadrado de 26 (`sube`: de abajo a la izquierda a arriba a la derecha).
  const esquina = (left: number, top: number, sube: boolean) => (
    <img
      key={`e${left}-${top}`}
      src={svg(`-1 -1 ${c + 2} ${c + 2}`, `<line x1="0" y1="${sube ? c : 0}" x2="${c}" y2="${sube ? 0 : c}" stroke="${color}" stroke-width="${g}"/>`)}
      width={u(c + 2)}
      height={u(c + 2)}
      style={{ position: 'absolute', left: u(left - 1), top: u(top - 1) }}
    />
  );
  return [
    raya(x0, a - g / 2, x1 - x0, g),
    raya(x0, y1 + c - g / 2, x1 - x0, g),
    raya(a - g / 2, y0, g, y1 - y0),
    raya(b - g / 2, y0, g, y1 - y0),
    esquina(a, a, true),
    esquina(x1, a, false),
    esquina(x1, y1, true),
    esquina(a, y1, false),
  ];
}

const AVATARES = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatares/`;
/** Tu foto de perfil, y solo de donde Ascent guarda las fotos: cualquiera puede llamar a esta ruta con lo que quiera. */
async function fotoDe(url: string | null): Promise<string | null> {
  if (!url?.startsWith(AVATARES)) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(4000) }).catch(() => null);
  if (!r?.ok || r.headers.get('content-type') !== 'image/jpeg') return null;
  const b = Buffer.from(await r.arrayBuffer());
  return b.length < 2_000_000 ? `data:image/jpeg;base64,${b.toString('base64')}` : null;
}

// Lo que sobra alrededor de una prendida para que entren el giro y la sombra.
const MARGEN = 22;

/**
 * Una prendida en un solo dibujo, ya torcida (7/12: la cinta, el disco y el brillo sueltos en una caja girada, con la
 * sombra de CSS, llevaban 3,5 de los 6,7 s). La sombra es un degradado: el desenfoque costaba 2 s solo.
 */
function prendida(l: Logro, giro: number): string {
  const e = CAJA.escala;
  const ancho = PRENDIDA.ancho * e;
  const cinta = PRENDIDA.cinta * e;
  const alto = cinta + PRENDIDA.disco * e;
  const dibujo = DIBUJOS[claveDeDibujo(l)];
  const radio = ancho / 2;
  return svg(
    `0 0 ${ancho + 2 * MARGEN} ${alto + 2 * MARGEN}`,
    [
      `<defs><radialGradient id="sombra"><stop offset="0" stop-color="${K.negro}" stop-opacity="0.7"/><stop offset="${(radio - 4) / (radio + 14)}" stop-color="${K.negro}" stop-opacity="0.6"/><stop offset="1" stop-color="${K.negro}" stop-opacity="0"/></radialGradient></defs>`,
      `<g transform="rotate(${giro} ${MARGEN + radio} ${MARGEN + alto / 2})">`,
      `<svg x="${MARGEN}" y="${MARGEN}" width="${ancho}" height="${cinta}" viewBox="0 0 56 46">${cintaDeMedalla({ lazo: K.lazo, raya: K.rayaDelLazo, metal: MATERIAL[l.material] })}</svg>`,
      `<circle cx="${MARGEN + radio}" cy="${MARGEN + cinta + radio + 5}" r="${radio + 14}" fill="url(#sombra)"/>`,
      dibujo ? `<svg x="${MARGEN}" y="${MARGEN + cinta}" width="${ancho}" height="${ancho}" viewBox="0 0 64 64">${dibujo.replaceAll('currentColor', MATERIAL[l.material])}</svg>` : '',
      `<svg x="${MARGEN}" y="${MARGEN + cinta}" width="${ancho}" height="${ancho}" viewBox="0 0 64 64">${BRILLO_DE_MEDALLA}</svg>`,
      '</g>',
    ].join(''),
  );
}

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
  const [detras, oscuro] = fondo(pal);
  const foto = await fotoDe(d.foto);
  // Con tres filas de celdas, tu nombre no entra entre ellas y las cintas: se juntan las filas y las celdas se achican.
  const apretado = !!d.nombre && d.celdas.length > 4;
  const altoCelda = apretado ? 76 : 84;
  // Tu cara: la foto o, sin foto, la inicial, como en la app.
  const cara = (tam: number) =>
    foto ? (
      <img src={foto} width={u(tam)} height={u(tam)} style={{ borderRadius: u(tam / 2), border: `${u(1)}px solid ${alfa(K.blanco, 0.3)}` }} />
    ) : (
      <div style={{ display: 'flex', width: u(tam), height: u(tam), borderRadius: u(tam / 2), border: `${u(1)}px solid ${alfa(K.blanco, 0.3)}`, backgroundColor: alfa(K.blanco, 0.08), alignItems: 'center', justifyContent: 'center', fontSize: u(tam * 0.42), color: K.sub }}>
        {(d.nombre || '?').charAt(0).toUpperCase()}
      </div>
    );

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', position: 'relative', backgroundColor: K.cielo, fontFamily: 'Inter', color: K.tinta, overflow: 'hidden' }}>
        {/* El fondo en pocas capas (7/12: la luz, el oscurecido y el marco eran capas de CSS que llevaban 1,7 de los 6,7 s
            que tardaba la imagen): la luz y el cuerpo donde los pone la lámina de cierre, el cielo que se oscurece abajo
            para que se lean las celdas, y el marco. */}
        <img src={detras} width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }} />
        {cuerpo && <img src={cuerpo} width={u(529)} height={u(529)} style={{ position: 'absolute', left: u(305 - 264.5), top: u(186 - 264.5) }} />}
        <img src={oscuro} width={W} height={u(393)} style={{ position: 'absolute', left: 0, top: u(300) }} />
        {marco(alfa(pal.claro, 0.55), BAJO_MARCO)}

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
          <div style={{ display: 'flex', alignItems: 'center', gap: u(16), marginTop: u(apretado ? 0 : 12) }}>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: u(8), marginTop: u(apretado ? 8 : 18) }}>
            {d.celdas.map((c) => (
              <div key={c.titulo} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'relative', width: u(156), height: u(altoCelda), padding: `${u(apretado ? 7 : 10)}px ${u(12)}px ${u(apretado ? 6 : 9)}px` }}>
                <img
                  src={svg(`0 0 156 ${altoCelda}`, `<polygon points="${octogono(156, altoCelda, 9, 0.5)}" fill="${alfa(K.cielo, 0.84)}" stroke="${alfa(K.blanco, 0.22)}" stroke-width="1"/>`)}
                  width={u(156)}
                  height={u(altoCelda)}
                  style={{ position: 'absolute', left: 0, top: 0 }}
                />
                <div style={{ fontSize: u(9), letterSpacing: u(1.8), color: K.tenue }}>{c.titulo.toUpperCase()}</div>
                <div style={{ fontFamily: 'Outfit', fontWeight: 300, fontSize: u(c.palabra ? 24 : 30), lineHeight: 1.05 }}>{c.valor}</div>
                <div style={{ fontSize: u(10.5), color: K.tenue }}>{c.pie}</div>
              </div>
            ))}
          </div>
          {/* De quién es (7/12, la B de la galería 37): abajo, grande, en el lugar vacío antes de las medallas. */}
          {d.nombre && (
            <div style={{ display: 'flex', alignItems: 'center', gap: u(12), marginTop: u(apretado ? 18 : 26) }}>
              {cara(44)}
              <div style={{ fontFamily: 'Outfit', fontWeight: 300, fontSize: u(22), maxWidth: u(266), overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{d.nombre}</div>
            </div>
          )}
        </div>

        {medallas.map((l, i) => {
          const lugar = PRENDIDAS[i];
          const e = CAJA.escala;
          const ancho = PRENDIDA.ancho * e;
          const alto = (PRENDIDA.cinta + PRENDIDA.disco) * e;
          const borde = CAJA.izquierda + lugar.x * e - ancho / 2;
          return (
            <img
              key={l.id}
              src={prendida(l, lugar.giro)}
              width={u(ancho + 2 * MARGEN)}
              height={u(alto + 2 * MARGEN)}
              style={{
                position: 'absolute',
                left: u((lugar.lado === 'izquierda' ? borde : W / S - borde - ancho) - MARGEN),
                top: u(CAJA.piso - lugar.alto * e - alto - MARGEN),
              }}
            />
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
