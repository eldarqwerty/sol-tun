import type { Vec3 } from '../astro/sky';
import type { Scene } from './scene';

export const FAMILY = `'Ysabeau Office', 'Segoe UI', system-ui, sans-serif`;
const font = (size: number, wt: number) => `${wt} ${size}px ${FAMILY}`;

let ruler: CanvasRenderingContext2D | null = null;
export function measure(s: string, size: number, wt: number) {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  // Меряем крупно: у мелкого кегля браузер округляет.
  ruler.font = font(100, wt);
  return (ruler.measureText(s).width * size) / 100;
}

/** Плакат на Canvas 2D: предпросмотр и PNG. */
export function drawScene(canvas: HTMLCanvasElement, sc: Scene, width: number) {
  const k = width / sc.w;
  canvas.width = Math.round(width);
  canvas.height = Math.round(sc.h * k);
  const g = canvas.getContext('2d')!;
  const base = () => g.setTransform(k, 0, 0, k, 0, 0);
  base();
  g.fillStyle = sc.sheet;
  g.fillRect(0, 0, sc.w, sc.h + 1);
  g.lineCap = g.lineJoin = 'round';
  for (const p of sc.prims) {
    g.globalAlpha = p.a ?? 1;
    if (p.k === 'path') {
      base();
      if (p.m) apply(g, p.m);
      const d = new Path2D(p.d);
      if (p.fill) { g.fillStyle = p.fill; g.fill(d); }
      if (p.stroke) { g.strokeStyle = p.stroke; g.lineWidth = p.w ?? 1; g.stroke(d); }
    } else if (p.k === 'dots') {
      base();
      g.fillStyle = p.fill;
      g.beginPath();
      for (let i = 0; i < p.p.length; i += 3) { g.moveTo(p.p[i] + p.p[i + 2], p.p[i + 1]); g.arc(p.p[i], p.p[i + 1], p.p[i + 2], 0, 7); }
      g.fill();
    } else {
      base();
      g.font = font(p.size, p.wt);
      g.textAlign = p.align ?? 'left';
      if (p.halo) { g.strokeStyle = p.halo; g.lineWidth = 5; g.strokeText(p.s, p.x, p.y); }
      g.fillStyle = p.fill;
      g.fillText(p.s, p.x, p.y);
    }
  }
  g.globalAlpha = 1;
}
function apply(g: CanvasRenderingContext2D, m: string) {
  for (const [, op, args] of m.matchAll(/(\w+)\(([^)]+)\)/g)) {
    const v = args.split(',').map(Number);
    if (op === 'matrix') g.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    else if (op === 'translate') g.translate(v[0], v[1]);
    else if (op === 'rotate') g.rotate((v[0] * Math.PI) / 180);
  }
}

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('пустой файл'))), 'image/png'));

/** Нужные буквы шрифта должны загрузиться раньше, чем рисуем и меряем. */
export async function fontsFor(text: string) {
  await Promise.all([300, 500].map((w) => document.fonts.load(font(40, w), text))).catch(() => {});
  await document.fonts.ready;
}

/** Карта яркости Млечного Пути из той же картинки, что и на экране. */
export async function milkyMap(): Promise<((v: Vec3) => number) | null> {
  try {
    const img = new Image();
    img.src = import.meta.env.BASE_URL + 'data/milkyway.webp';
    await img.decode();
    const c = document.createElement('canvas'), w = (c.width = 1024), h = (c.height = 512), g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    return ([x, y, z]) => {
      const u = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * w) % w, t = Math.min(h - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, z))) / Math.PI) * h));
      return d[(t * w + u) * 4] / 255;
    };
  } catch { return null; }
}
