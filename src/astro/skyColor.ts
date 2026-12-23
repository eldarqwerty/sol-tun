/** Цвет неба по высоте Солнца. Смешиваем в OKLab: переход от синего к оранжевому не проваливается в серое. */
export type RGB = [number, number, number];

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055);

export const hexToRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
export const rgbToHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');

export function toOklab([r, g, b]: RGB): RGB {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
export function fromOklab([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}
export const mixLab = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

const STOPS: [number, RGB, RGB][] = ([
  [-18, '#0A1030', '#2B3A70'],
  [-12, '#101B46', '#3E4E8C'],
  [-6, '#1C3268', '#C77B6A'],
  [0, '#3C5C9A', '#F2A36B'],
  [10, '#19529C', '#A9CFEA'],
] as [number, string, string][]).map(([a, z, h]) => [a, toOklab(hexToRgb(z)), toOklab(hexToRgb(h))]);

/** Зенит и горизонт в OKLab. */
export function skyLab(sunAlt: number): { zenith: RGB; horizon: RGB } {
  if (sunAlt <= STOPS[0][0]) return { zenith: STOPS[0][1], horizon: STOPS[0][2] };
  for (let i = 0; i + 1 < STOPS.length; i++) {
    const [a, z0, h0] = STOPS[i], [b, z1, h1] = STOPS[i + 1];
    if (sunAlt <= b) {
      const t = (sunAlt - a) / (b - a);
      return { zenith: mixLab(z0, z1, t), horizon: mixLab(h0, h1, t) };
    }
  }
  const last = STOPS[STOPS.length - 1];
  return { zenith: last[1], horizon: last[2] };
}

/** Доля цвета зенита на высоте alt: у горизонта небо светлеет быстро, выше почти ровное. */
export const zenithShare = (alt: number) => 1 - Math.exp(-Math.max(0, alt) / 12.5);

/** Цвет звезды по показателю B−V. */
const COOL = hexToRgb('#CFDCFF'), WHITE = hexToRgb('#FBF6EC'), WARM = hexToRgb('#FFC08A');
export function starColor(bv: number): RGB {
  const t = bv < 0.5 ? Math.max(0, (bv + 0.2) / 0.7) : Math.min(1, (bv - 0.5) / 1.1);
  return bv < 0.5 ? mixLab(COOL, WHITE, t) : mixLab(WHITE, WARM, t);
}

export const contrast = (a: RGB, b: RGB) => {
  const l = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const [x, y] = [l(a), l(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
