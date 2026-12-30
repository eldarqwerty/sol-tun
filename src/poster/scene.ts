import { POLE, TRAIL, TRAIL_W } from '../lib/mark';
import { bodiesAt } from '../astro/bodies';
import { project, ZENITH, type Projection } from '../astro/project';
import { altitude, apply, applyT, fromAltAz, horizonMatrix, poleOf, type Vec3 } from '../astro/sky';
import { figVec, HORSE_BOWL, ROBBERS_LINE, ROPE, SKY_NAMES, type SkyName } from '../content/kazakhNames';
import { HORSE, RIDER } from '../content/drawings';
import { groundHeight, YURT, yurtOutline } from '../gl/ground';
import { moonAngle } from '../gl/renderer';
import { layout, matrix, type Placed } from '../ui/chaseFigures';
import type { Edition } from './editions';

/** Из этого состоит плакат. Один список рисуют и Canvas 2D, и SVG. */
export type Prim =
  | { k: 'path'; d: string; fill?: string; stroke?: string; w?: number; a?: number; m?: string }
  | { k: 'dots'; p: number[]; fill: string; a: number }
  | { k: 'text'; x: number; y: number; size: number; wt: 300 | 500; s: string; fill: string; align?: 'left' | 'right'; halo?: string; a?: number };
export interface Scene { w: number; h: number; sheet: string; prims: Prim[]; disc: { x: number; y: number; r: number } }

export interface PosterInput {
  utc: number; lat: number; lon: number;
  stars: Float32Array;
  /** Яркость Млечного Пути по прямому восхождению и склонению, 0..1. */
  milky: ((v: Vec3) => number) | null;
  edition: Edition;
  figures: boolean; sign: boolean;
  line: string;
  date: string; place: string; time: string; coords: string; site: string;
  /** Высота листа при ширине 1000. */
  height: number;
  measure: (s: string, size: number, wt: number) => number;
}

const n1 = (v: number) => v.toFixed(1);

/** Сжать строку до ширины, а если и так не входит, разбить на две. */
export function fit(s: string, size: number, wt: number, width: number, min: number, measure: PosterInput['measure']): { size: number; rows: string[] } {
  const w = measure(s, size, wt);
  if (w <= width) return { size, rows: [s] };
  const one = (size * width) / w;
  if (one >= min) return { size: one, rows: [s] };
  // Делим поровну: по пробелу рядом с серединой, а сплошное слово по букве.
  const cp = [...s], mid = cp.length / 2;
  let cut = -1;
  cp.forEach((c, i) => { if (c === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i; });
  const at = cut > cp.length * 0.2 && cut < cp.length * 0.8 ? cut : Math.ceil(mid);
  const rows = [cp.slice(0, at).join('').trim(), cp.slice(at).join('').trim()];
  const wide = Math.max(...rows.map((r) => measure(r, min, wt)));
  return { size: wide > width ? (min * width) / wide : min, rows };
}

/** Повторяемая случайность: один и тот же плакат всегда одинаковый. */
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

export function buildScene(o: PosterInput): Scene {
  const { edition: e, lat, lon, utc, height: H, measure } = o;
  const W = 1000, side = 84, story = H > 1500;
  const R = story ? 440 : 416, cx = 500, cy = story ? 610 : side + R + 6;
  const M = horizonMatrix(utc, lat, lon), pole = poleOf(lat), bodies = bodiesAt(utc, lat, lon);
  const proj: Projection = { ...ZENITH, S: R / 2, cx, cy };
  const prims: Prim[] = [];
  const at = (v: Vec3) => { const h = apply(M, v); return { ...project(proj, h), alt: altitude(h), z: h[2] }; };

  // Круг: край это степь с сопками, на севере юрта.
  const rim: string[] = [];
  for (let a = 0; a < 360; a += 1) { const p = project(proj, fromAltAz(groundHeight(a) * 0.26, a)); rim.push(`${n1(p.x)},${n1(p.y)}`); }
  const edge = `M${rim.join('L')}Z`;
  prims.push({ k: 'path', d: edge, fill: e.disc });

  // Млечный Путь точками, как в гравюре: их плотность повторяет яркость.
  if (o.milky) {
    const rnd = seeded(7), pts: number[] = [];
    for (let i = 0; i < 60000 && pts.length < 3 * 9000; i++) {
      const r = R * Math.sqrt(rnd()), t = rnd() * Math.PI * 2, x = r * Math.cos(t), y = r * Math.sin(t), keep = rnd(), size = 0.34 + 0.3 * rnd();
      const q = (x * x + y * y) / (4 * proj.S * proj.S), f = (1 - q) / (1 + q), k = (1 + f) / 2 / proj.S;
      const h: Vec3 = [-y * k, x * k, f];
      if (f < 0.05) continue;
      if (keep < o.milky(applyT(M, h)) ** 1.5 * 0.75 * Math.min(1, f * 4)) pts.push(cx + x, cy + y, size);
    }
    prims.push({ k: 'dots', p: pts, fill: e.ink, a: e.milky });
  }

  // Звёзды по величинам: слабые бледнее.
  const layers = [[6, 5, 0.62], [5, 4, 0.8], [4, -9, 1]] as const;
  for (const [hi, lo, a] of layers) {
    const p: number[] = [];
    for (let i = 0; i < o.stars.length; i += 5) {
      const mag = o.stars[i + 3];
      if (mag > hi || mag <= lo) continue;
      const q = at([o.stars[i], o.stars[i + 1], o.stars[i + 2]]);
      if (q.alt < 1.6) continue;
      p.push(q.x, q.y, 0.58 + 0.19 * Math.max(0, 6.4 - mag) ** 1.66);
    }
    prims.push({ k: 'dots', p, fill: e.ink, a });
  }

  // Фигуры: линии или рисунки.
  const north = lat > 0;
  const taken: number[][] = [];
  if (north && o.figures) {
    const L = layout(proj, M, pole, 0.15, 24);
    const put = (list: Placed[], d: string, fill: string) => list.forEach((p) => { if (p.alpha > 0.4) { prims.push({ k: 'path', d, fill, m: matrix(p) }); taken.push([p.x - 16, p.y - 16, p.x + 16, p.y + 16]); } });
    if (L.horses[0].alpha > 0.4) L.ropes.forEach((d) => prims.push({ k: 'path', d, stroke: e.horses, w: 1.1 }));
    put(L.horses, HORSE, e.horses);
    put(L.gang, RIDER, e.accent);
  } else if (north) {
    const line = (hips: number[], stroke: string, w: number) => {
      let d = '';
      for (let i = 0; i + 1 < hips.length; i++) {
        const a = at(figVec(hips[i])), b = at(figVec(hips[i + 1]));
        if (a.alt < 1.6 || b.alt < 1.6) continue;
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, g = Math.min(5.5, l * 0.24) / l;
        const x = (t: number) => a.x + (b.x - a.x) * t, y = (t: number) => a.y + (b.y - a.y) * t;
        d += `M${n1(x(g))},${n1(y(g))}L${n1(x(1 - g))},${n1(y(1 - g))}`;
        for (let t = 0; t <= 1.01; t += 0.25) taken.push([x(t) - 3, y(t) - 3, x(t) + 3, y(t) + 3]);
      }
      if (d) prims.push({ k: 'path', d, stroke, w });
    };
    line(ROPE, e.horses, 1.3); line(HORSE_BOWL, e.horses, 1.3); line(ROBBERS_LINE, e.accent, 1.6);
  }

  // Луна, планеты, Солнце, если оно было над степью.
  const moon = at(bodies.moon);
  if (moon.alt > 1.5) {
    const r = 9, lit = bodies.moonLit, ang = (moonAngle({ M, bodies, proj }) * 180) / Math.PI, k = (1 - 2 * lit) * r;
    const m = `translate(${n1(moon.x)},${n1(moon.y)}) rotate(${n1(ang)})`;
    prims.push({ k: 'path', d: circle(0, 0, r), fill: e.disc, stroke: e.ink, w: 0.9, m });
    if (lit > 0.01) prims.push({ k: 'path', d: `M0,${-r}A${r},${r} 0 0 1 0,${r}A${Math.max(0.01, Math.abs(k)).toFixed(2)},${r} 0 0 ${k > 0 ? 0 : 1} 0,${-r}Z`, fill: e.ink, m });
    taken.push([moon.x - 13, moon.y - 13, moon.x + 13, moon.y + 13]);
  }
  for (const b of bodies.planets) {
    const p = at(b.v);
    if (p.alt < 1.6 || b.mag > 2.5) continue;
    const r = 1.7 + 0.62 * Math.max(0, 2 - b.mag) ** 0.8;
    prims.push({ k: 'path', d: circle(p.x, p.y, r), fill: b.id === 'mars' ? e.accent : e.ink });
    prims.push({ k: 'path', d: circle(p.x, p.y, r + 3), stroke: e.ink, w: 0.7, a: 0.7 });
  }
  const sun = at(bodies.sun);
  if (sun.alt > 0) {
    prims.push({ k: 'path', d: circle(sun.x, sun.y, 11), fill: e.disc, stroke: e.accent, w: 1.6 });
    taken.push([sun.x - 14, sun.y - 14, sun.x + 14, sun.y + 14]);
  }

  // Юрта стоит на краю степи, крышей внутрь круга. На листе она внизу, на юге: иначе висела бы вверх дном.
  const yz = YURT.size * 2.2, az = 188, y0 = groundHeight(az) * 0.26 - 0.2;
  const yurt = yurtOutline().map(([x, y]) => { const p = project(proj, fromAltAz(y0 + y * yz, az + x * yz)); return `${n1(p.x)},${n1(p.y)}`; });
  prims.push({ k: 'path', d: `M${yurt.join('L')}Z`, fill: e.sheet });
  const lamp = project(proj, fromAltAz(y0 + 0.25 * yz, az));
  prims.push({ k: 'path', d: circle(lamp.x, lamp.y, 1.7), fill: e.accent });

  // Имена.
  const inside = (b: number[]) => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => Math.hypot(x - cx, y - cy) < R - 13);
  const hit = (b: number[]) => taken.some((t) => t[0] < b[2] && t[2] > b[0] && t[1] < b[3] && t[3] > b[1]);
  for (const n of SKY_NAMES) {
    if (n.id === 'milky' || (n.big && !north)) continue;
    const p = at(anchor(n, bodies));
    if (p.alt < 4) continue;
    const size = n.big ? 21 : 16.5, w = measure(n.name, size, 500), h = size * 0.95, d = n.big && n.id !== 'pole' ? (n.id === 'robbers' ? 52 : 26) + (o.figures ? 8 : 0) : 11;
    const c = project(proj, pole), l = Math.hypot(p.x - c.x, p.y - c.y) || 1, ux = (p.x - c.x) / l, uy = (p.y - c.y) / l;
    const spots = [[ux * d + (ux > 0 ? 0 : -w), uy * d + (uy > 0 ? 0 : -h)], [d, -h / 2], [-w - d, -h / 2], [-w / 2, d], [-w / 2, -h - d], [d * 0.7, d * 0.7], [-w - d * 0.7, d * 0.7], [d * 0.7, -h - d * 0.7], [-w - d * 0.7, -h - d * 0.7]];
    const b = spots.map(([x, y]) => [p.x + x, p.y + y, p.x + x + w, p.y + y + h]).find((q) => inside(q) && !hit([q[0] - 3, q[1] - 1, q[2] + 3, q[3] + 1]));
    if (!b) continue;
    taken.push([b[0] - 5, b[1] - 3, b[2] + 5, b[3] + 3]);
    prims.push({ k: 'text', x: b[0], y: b[1] + size * 0.74, size, wt: 500, s: n.name, fill: n.id === 'horses' ? e.horses : n.id === 'robbers' ? e.accent : e.ink, halo: e.disc });
  }

  // Подпись под небом: левый край по кругу, строки не вылезают за поля.
  const width = W - 2 * side, L = side;
  let y = cy + R + (story ? 158 : 128);
  const date = fit(o.date, story ? 104 : 94, 300, width, 48, measure);
  for (const r of date.rows) { prims.push({ k: 'text', x: L - date.size * 0.03, y, size: date.size, wt: 300, s: r, fill: e.ink }); y += date.size * 1.05; }
  y += (story ? 52 : 40) - date.size * 0.6;
  const place = fit(`${o.place}, ${o.time}`, 37, 500, width, 25, measure);
  for (const r of place.rows) { prims.push({ k: 'text', x: L, y, size: place.size, wt: 500, s: r, fill: e.ink }); y += place.size * 1.2; }
  prims.push({ k: 'text', x: L, y: y - 1, size: 22, wt: 300, s: o.coords, fill: e.ink });
  const foot = H - (story ? 250 : side - 14);
  if (o.line.trim()) {
    const own = fit(o.line.trim(), 34, 300, width, 25, measure);
    let yy = foot - (o.sign ? 58 : 0) - (own.rows.length - 1) * own.size * 1.2;
    if (yy < y + 46) yy = y + 46;
    for (const r of own.rows) { prims.push({ k: 'text', x: L, y: yy, size: own.size, wt: 300, s: r, fill: e.ink }); yy += own.size * 1.2; }
  }
  if (o.sign) {
    const m = `matrix(0.7,0,0,0.7,${L - 1.8},${foot - 20.6})`;
    prims.push({ k: 'path', d: TRAIL, stroke: e.accent, w: TRAIL_W, m }, { k: 'path', d: POLE, fill: e.ink, m });
    prims.push({ k: 'text', x: L + 32, y: foot, size: 19, wt: 500, s: 'Сол түн', fill: e.ink });
    if (o.site) prims.push({ k: 'text', x: W - side, y: foot, size: 19, wt: 300, s: o.site, fill: e.ink, align: 'right' });
  }
  return { w: W, h: H, sheet: e.sheet, prims, disc: { x: cx, y: cy, r: R } };
}

const anchor = (n: SkyName, b: ReturnType<typeof bodiesAt>): Vec3 => (n.body ? b.planets.find((p) => p.id === n.body)!.v : n.v!);
const circle = (x: number, y: number, r: number) => `M${n1(x - r)},${n1(y)}a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)},0a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)},0Z`;
