import { clamp, DEG, dot, fromAltAz, matFromQuat, mix, quatFromMat, wrap180, type Mat3, type Quat, type Vec3 } from './sky';

/** Взгляд: вперёд, вправо, вверх. Все векторы в осях горизонта. */
export interface Gaze { F: Vec3; R: Vec3; U: Vec3 }

export interface Projection extends Gaze { S: number; cx: number; cy: number }

export interface Point { x: number; y: number; k: number; visible: boolean }

/** За этой границей (косинус угла от взгляда) точки не рисуем. */
export const BACK = -0.3;

export function gazeAt(az: number, alt: number): Gaze {
  const a = az * DEG, h = alt * DEG;
  return {
    F: fromAltAz(alt, az),
    R: [-Math.sin(a), -Math.cos(a), 0],
    U: [-Math.cos(a) * Math.sin(h), Math.sin(a) * Math.sin(h), Math.cos(h)],
  };
}

/** Лёжа: зенит в центре, север вверху. Поэтому восток слева, а запад справа. */
export const ZENITH: Gaze = { F: [0, 0, 1], R: [0, 1, 0], U: [1, 0, 0] };

export const gazeToQuat = (g: Gaze): Quat => {
  const m: Mat3 = [...g.R, ...g.U, g.F[0], g.F[1], g.F[2]].map((v) => v) as Mat3;
  // Тройка R, U, F левая: разворачиваем F, чтобы это был поворот.
  m[6] = -m[6]; m[7] = -m[7]; m[8] = -m[8];
  return quatFromMat(m);
};
export const quatToGaze = (q: Quat): Gaze => {
  const m = matFromQuat(q);
  return { R: [m[0], m[1], m[2]], U: [m[3], m[4], m[5]], F: [-m[6], -m[7], -m[8]] };
};

/** Взгляд стоя: азимут и высота середины кадра. Горизонт при этом всегда ровный. */
export interface Look { az: number; alt: number }

/** Какой это взгляд стоя. null, если горизонт сейчас наклонён: так бывает, пока ложишься или встаёшь. */
export function lookOf(q: Quat): Look | null {
  const { F, R, U } = quatToGaze(q);
  if (Math.abs(R[2]) > 1e-3 || U[2] < 0) return null;
  return { az: wrap360(Math.atan2(-R[0], -R[1]) / DEG), alt: Math.asin(clamp(F[2], -1, 1)) / DEG };
}
export const wrap360 = (d: number) => ((d % 360) + 360) % 360;

/** Поворот на месте: меняется сам азимут, по короткой дуге, поэтому горизонт не кренится. */
export const turnLook = (a: Look, b: Look, t: number): Look => ({ az: wrap360(a.az + wrap180(b.az - a.az) * t), alt: mix(a.alt, b.alt, t) });

export function project(p: Projection, h: Vec3): Point {
  const c = dot(h, p.F);
  const k = 2 / Math.max(1e-6, 1 + c);
  return { x: p.cx + p.S * k * dot(h, p.R), y: p.cy - p.S * k * dot(h, p.U), k, visible: c >= BACK };
}

export function unproject(p: Projection, x: number, y: number): Vec3 {
  const a = (x - p.cx) / p.S, b = (p.cy - y) / p.S, q = a * a + b * b, n = 1 / (4 + q);
  const f = (4 - q) * n, r = 4 * a * n, u = 4 * b * n;
  return [
    f * p.F[0] + r * p.R[0] + u * p.U[0],
    f * p.F[1] + r * p.R[1] + u * p.U[1],
    f * p.F[2] + r * p.R[2] + u * p.U[2],
  ];
}
