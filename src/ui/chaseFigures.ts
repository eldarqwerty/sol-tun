import { apply, clamp, smooth, type Mat3, type Vec3 } from '../astro/sky';
import { project, type Projection } from '../astro/project';
import { NECK } from '../content/drawings';
import { figVec, HORSES, ROBBERS, ROBBERS_LINE } from '../content/kazakhNames';

/** Положение рисунков: общее для погони на экране и для плаката. */
export interface Placed { x: number; y: number; /** ось x рисунка на экране */ ax: number; ay: number; scale: number; alpha: number }

const HORSE_V = HORSES.map(figVec), GANG_V = ROBBERS.map(figVec);
const POLE_STAR = figVec(11767), ROPE_V = [85822, 82080].map(figVec);

const place = (p: { x: number; y: number }, c: { x: number; y: number }, scale: number, alt: number): Placed => {
  const l = Math.hypot(p.x - c.x, p.y - c.y) || 1;
  // Низ рисунка смотрит от полюса, поэтому «вперёд» всегда по ходу неба. Рисунок поворачивается, но не зеркалится.
  const dx = (p.x - c.x) / l, dy = (p.y - c.y) / l;
  return { x: p.x, y: p.y, ax: dy, ay: -dx, scale, alpha: smooth(0.02, 0.09, alt) };
};

export function layout(proj: Projection, M: Mat3, pole: Vec3, size = 0.092, least = 26) {
  const c = project(proj, pole);
  const at = (v: Vec3) => { const h = apply(M, v); return { ...project(proj, h), alt: h[2] }; };
  const wide = (k: number) => Math.max(least, proj.S * size * clamp(k, 1, 1.35)) / 100;
  const hp = HORSE_V.map(at), mx = (hp[0].x + hp[1].x) / 2, my = (hp[0].y + hp[1].y) / 2;
  const sep = Math.hypot(hp[0].x - hp[1].x, hp[0].y - hp[1].y) || 1;
  // Две звезды стоят тесно: разводим лошадей от середины, чтобы они шли парой, а не кучей.
  const spread = Math.max(1, (wide(hp[0].k) * 100 * 1.25) / sep);
  const horses = hp.map((p) => place({ x: mx + (p.x - mx) * spread, y: my + (p.y - my) * spread }, c, wide(p.k) * 1.15, p.alt));
  const gang = GANG_V.map(at).map((p) => place(p, c, wide(p.k), p.alt));
  const star = at(POLE_STAR), mid = ROPE_V.map(at);
  const ropes = horses.map((h) => {
    const nx = h.x + (h.ax * NECK.x - h.ay * NECK.y) * h.scale, ny = h.y + (h.ay * NECK.x + h.ax * NECK.y) * h.scale;
    // Аркан провисает по звёздам Малой Медведицы.
    return `M${r(star.x)},${r(star.y)}C${r(mid[0].x)},${r(mid[0].y)} ${r(mid[1].x)},${r(mid[1].y)} ${r(nx)},${r(ny)}`;
  });
  return { horses, gang, ropes, star, c };
}
const r = (n: number) => n.toFixed(1);
export const matrix = (p: Placed) => `matrix(${(p.ax * p.scale).toFixed(4)},${(p.ay * p.scale).toFixed(4)},${(-p.ay * p.scale).toFixed(4)},${(p.ax * p.scale).toFixed(4)},${r(p.x)},${r(p.y)})`;

/** Кусок линии созвездия у каждой звезды в осях рисунка: отсюда начинается превращение. */
export function pieces(proj: Projection, M: Mat3, pole: Vec3): { horses: string[]; gang: string[] } {
  const L = layout(proj, M, pole);
  const xy = (hip: number) => project(proj, apply(M, figVec(hip)));
  const local = (p: Placed, q: { x: number; y: number }) => {
    const dx = (q.x - p.x) / p.scale, dy = (q.y - p.y) / p.scale;
    return `${r(dx * p.ax + dy * p.ay)},${r(-dx * p.ay + dy * p.ax)}`;
  };
  const half = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const gang = ROBBERS.map((hip, i) => {
    const j = ROBBERS_LINE.indexOf(hip), s = xy(hip), a = ROBBERS_LINE[j - 1], b = ROBBERS_LINE[j + 1];
    return `M${local(L.gang[i], a ? half(xy(a), s) : s)}L${local(L.gang[i], s)}L${local(L.gang[i], b ? half(s, xy(b)) : s)}`;
  });
  const bowl = [[77055, 72607, 75097], [79822, 75097, 72607]];
  const horses = bowl.map(([a, s, b], i) => `M${local(L.horses[i], xy(a))}L${local(L.horses[i], xy(s))}L${local(L.horses[i], half(xy(s), xy(b)))}`);
  return { horses, gang };
}
