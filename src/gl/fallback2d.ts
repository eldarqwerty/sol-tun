import { altitude, apply, clamp, fromAltAz, smooth, type Vec3 } from '../astro/sky';
import { project, unproject } from '../astro/project';
import { fromOklab, hexToRgb, mixLab, rgbToHex, starColor, zenithShare } from '../astro/skyColor';
import { discRadius, PLANET_LOOK, planetSize, type Frame, type Renderer } from './frame';
import { groundHeight, TREE, YURT, yurtOutline } from './ground';
import { moonAngle } from './renderer';

/** Тот же вид без WebGL2: небо, звёзды, Луна, Солнце, степь. Без следов и Млечного Пути. */
export class Canvas2DRenderer implements Renderer {
  readonly full = false;
  private ctx: CanvasRenderingContext2D;
  private stars: Float32Array = new Float32Array(0);
  private colors: string[] = [];
  constructor(private canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }
  setStars(d: Float32Array) {
    this.stars = d;
    this.colors = Array.from({ length: d.length / 5 }, (_, i) => rgbToHex(starColor(d[i * 5 + 4])));
  }
  setMilky() {}
  resize(w: number, h: number) { this.canvas.width = w; this.canvas.height = h; }
  dispose() {}

  draw(f: Frame) {
    const g = this.ctx, { proj } = f;
    g.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
    g.globalAlpha = 1;
    // Цвет зависит от высоты: берём столбик точек от зенита до горизонта.
    const wide = proj.F[2] > 0.9;
    const grad = wide
      ? g.createRadialGradient(proj.cx, proj.cy, 0, proj.cx, proj.cy, proj.S * 2)
      : g.createLinearGradient(0, 0, 0, f.height);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const h = wide ? unproject(proj, proj.cx + proj.S * 2 * t, proj.cy) : unproject(proj, proj.cx, f.height * t);
      grad.addColorStop(t, rgbToHex(fromOklab(mixLab(f.horizon, f.zenith, zenithShare(altitude(h))))));
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, f.width, f.height);

    // Облака попроще: пухлые гряды над горизонтом. За текстом они бледнее.
    if (f.cloud > 0.02) {
      const c = f.warm.map((v) => Math.round(v * 255)).join(' ');
      for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) {
        const p = project(proj, fromAltAz(7 + ((i * 37) % 11) + Math.sin((j / 6) * Math.PI) * (1.2 + ((i * j * 7) % 5) * 0.35), i * 40 + ((i * 53) % 19) + f.wind[0] * 9 + (j - 3) * (1.7 + (i % 3) * 0.5)));
        if (!p.visible) continue;
        const r = proj.S * p.k * (0.03 + 0.035 * Math.sin((j / 6) * Math.PI) + ((i * j * 5) % 4) * 0.006);
        if (p.x < -r || p.x > f.width + r) continue;
        const text = [0, 4].some((k) => p.x > f.quiet[k] - r && p.x < f.quiet[k + 2] + r && p.y > f.quiet[k + 1] - r && p.y < f.quiet[k + 3] + r);
        const a = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        a.addColorStop(0, `rgb(${c} / ${(text ? 0.1 : 0.5) * f.cloud})`); a.addColorStop(1, `rgb(${c} / 0)`);
        g.fillStyle = a;
        g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
    }

    for (let i = 0; i < this.stars.length; i += 5) {
      const mag = this.stars[i + 3];
      if (mag > f.limit + 0.25) break;
      const h = apply(f.M, [this.stars[i], this.stars[i + 1], this.stars[i + 2]]);
      if (h[2] < -0.03) continue;
      const p = project(proj, h);
      if (!p.visible || p.x < -5 || p.y < -5 || p.x > f.width + 5 || p.y > f.height + 5) continue;
      g.globalAlpha = clamp(0.3 + 0.155 * (6.2 - mag), 0.22, 1) * (1 - smooth(f.limit - 0.5, f.limit + 0.25, mag)) * (0.3 + 0.7 * smooth(0, 0.22, h[2]));
      g.fillStyle = this.colors[i / 5];
      g.beginPath();
      g.arc(p.x, p.y, (1.25 + 0.135 * Math.max(0, 6.5 - mag) ** 1.75) * 0.52, 0, 7);
      g.fill();
    }
    for (const b of f.bodies.planets) {
      const h = apply(f.M, b.v), p = project(proj, h);
      if (!p.visible || b.mag > Math.max(f.limit, f.colorAlt < -3 ? -3 : -9)) continue;
      g.globalAlpha = f.bodyAlpha;
      g.fillStyle = PLANET_LOOK[b.id].color;
      g.beginPath(); g.arc(p.x, p.y, planetSize(b.mag) * 0.6, 0, 7); g.fill();
    }
    const m = project(proj, apply(f.M, f.bodies.moon));
    if (m.visible && f.moonAlt > -3) {
      const r = discRadius(proj.S, m.k);
      g.globalAlpha = f.bodyAlpha;
      g.fillStyle = '#28345c';
      g.beginPath(); g.arc(m.x, m.y, r, 0, 7); g.fill();
      g.fillStyle = '#FBF6E8';
      moonPath(g, m.x, m.y, r, f.bodies.moonLit, moonAngle(f));
      g.fill();
    }
    const s = project(proj, apply(f.M, f.bodies.sun));
    if (s.visible && f.sunAlt > -3 && f.cover < 1) {
      g.globalAlpha = f.bodyAlpha * (1 - f.cover);
      g.fillStyle = '#FFF6DC';
      g.beginPath(); g.arc(s.x, s.y, discRadius(proj.S, s.k, 8), 0, 7); g.fill();
    }

    g.globalAlpha = 1;
    const dark = hexToRgb('#060A1C'), day = smooth(-8, 3, f.colorAlt), rgb = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
    const crest = rgbToHex(rgb(dark, rgb([0.45, 0.52, 0.72], [0.95, 0.97, 1], day), f.snow)), deep = rgbToHex(rgb(dark, rgb([0.15, 0.18, 0.285], [0.265, 0.365, 0.555], day), f.snow));
    g.fillStyle = deep;
    g.beginPath();
    const az0 = (Math.atan2(-proj.F[1], proj.F[0]) * 180) / Math.PI;
    const span = wide ? 180 : 100;
    const ridge = new Path2D();
    let first = true;
    for (let a = -span; a <= span; a += 1) {
      const h: Vec3 = fromAltAz(groundHeight(az0 + a), az0 + a), p = project(proj, h);
      if (first) { g.moveTo(p.x, p.y); ridge.moveTo(p.x, p.y); } else { g.lineTo(p.x, p.y); ridge.lineTo(p.x, p.y); }
      first = false;
    }
    if (wide) { g.closePath(); g.rect(f.width + 10, -10, -f.width - 20, f.height + 20); g.fill('evenodd'); }
    else { g.lineTo(f.width + 4000, f.height + 4000); g.lineTo(-4000, f.height + 4000); g.closePath(); g.fill(); }
    // Белая кромка снега: от гребня вниз она тает.
    if (f.snow > 0) {
      g.save();
      g.clip(wide ? 'evenodd' : 'nonzero');
      g.strokeStyle = crest;
      g.globalAlpha = 0.16;
      for (const w of [44, 34, 26, 19, 13, 8, 4]) { g.lineWidth = w; g.stroke(ridge); }
      g.restore();
    }
    g.fillStyle = rgbToHex(dark);
    g.beginPath();
    yurtOutline().forEach(([x, y], i) => {
      const p = project(proj, fromAltAz(groundHeight(YURT.az) + y * YURT.size, YURT.az + x * YURT.size));
      if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y);
    });
    g.fill();
    const d = project(proj, fromAltAz(groundHeight(YURT.az) + 0.2 * YURT.size, YURT.az));
    g.fillStyle = '#F2C98A';
    g.fillRect(d.x - 1.5, d.y - 2, 3, 5);
    if (f.tree > 0) {
      const at = (x: number, y: number) => project(proj, fromAltAz(groundHeight(TREE.az) + y * YURT.size, TREE.az + x * YURT.size));
      g.globalAlpha = f.tree;
      g.fillStyle = '#0B2024';
      g.beginPath();
      [[-1, 0], [0, TREE.tall], [1, 0]].forEach(([x, y], i) => { const p = at(x, y); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
      g.fill();
      [[-0.5, 0.5], [0.45, 0.6], [-0.2, 1.2], [0.25, 1.6], [0, TREE.tall]].forEach(([x, y], i) => { const p = at(x, y); g.fillStyle = i % 2 ? '#E9705C' : '#F2C98A'; g.fillRect(p.x - 1, p.y - 1, 2, 2); });
      g.globalAlpha = 1;
    }
  }
}

/** Освещённая часть Луны: полукруг и половина эллипса терминатора. */
export function moonPath(g: { beginPath(): void; arc(x: number, y: number, r: number, a: number, b: number): void; ellipse(x: number, y: number, rx: number, ry: number, rot: number, a: number, b: number, ccw?: boolean): void }, x: number, y: number, r: number, lit: number, ang: number) {
  g.beginPath();
  g.arc(x, y, r, ang - Math.PI / 2, ang + Math.PI / 2);
  const k = 1 - 2 * lit; // положение терминатора на оси к Солнцу
  g.ellipse(x, y, Math.max(0.001, Math.abs(k) * r), r, ang, Math.PI / 2, -Math.PI / 2, k > 0);
}
