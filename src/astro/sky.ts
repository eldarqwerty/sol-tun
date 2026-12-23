import { MakeTime, Observer, Rotation_EQJ_HOR } from 'astronomy-engine';

export type Vec3 = [number, number, number];
/** Матрица по строкам: h = M · v. Оси горизонта: x север, y запад, z вверх. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
/** Кватернион x, y, z, w. */
export type Quat = [number, number, number, number];

export const DEG = Math.PI / 180;
/** Градусов поворота неба за один час. */
export const SIDEREAL = 15.041;
export const HOUR = 3600000;
/** Высота места в метрах. Влияет только на параллакс Луны, и то на тысячные градуса. */
export const ELEVATION = 350;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const angle = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(a, b), -1, 1)) / DEG;

export const raDecToVec = (ra: number, dec: number): Vec3 => [
  Math.cos(dec * DEG) * Math.cos(ra * DEG),
  Math.cos(dec * DEG) * Math.sin(ra * DEG),
  Math.sin(dec * DEG),
];

export const makeObserver = (lat: number, lon: number) => new Observer(lat, lon, ELEVATION);

/** Поворот J2000 → горизонт места. Одна матрица на всё небо. */
export function horizonMatrix(utc: number, lat: number, lon: number): Mat3 {
  const r = Rotation_EQJ_HOR(MakeTime(new Date(utc)), makeObserver(lat, lon)).rot;
  return [r[0][0], r[1][0], r[2][0], r[0][1], r[1][1], r[2][1], r[0][2], r[1][2], r[2][2]];
}

export const apply = (m: Mat3, v: Vec3): Vec3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
/** Обратный поворот: транспонированная матрица. */
export const applyT = (m: Mat3, v: Vec3): Vec3 => [
  m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
  m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
  m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
];
export const mul = (a: Mat3, b: Mat3): Mat3 => {
  const o = [] as unknown as Mat3;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  }
  return o;
};
export const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

export const altitude = (h: Vec3) => Math.asin(clamp(h[2], -1, 1)) / DEG;
export const azimuth = (h: Vec3) => (Math.atan2(-h[1], h[0]) / DEG + 360) % 360;
export const fromAltAz = (alt: number, az: number): Vec3 => [
  Math.cos(alt * DEG) * Math.cos(az * DEG),
  -Math.cos(alt * DEG) * Math.sin(az * DEG),
  Math.sin(alt * DEG),
];

/** Северный полюс мира в осях горизонта. */
export const poleOf = (lat: number): Vec3 => [Math.cos(lat * DEG), 0, Math.sin(lat * DEG)];

/** Часовой угол направления в градусах: 0 на меридиане, растёт к западу, то есть вместе со временем. */
export function hourAngle(h: Vec3, lat: number): number {
  const s = Math.sin(lat * DEG), c = Math.cos(lat * DEG);
  return Math.atan2(h[1], -s * h[0] + c * h[2]) / DEG;
}

/** Угол до оси мира (до ближайшего из двух полюсов), градусы. */
export const axisDistance = (h: Vec3, lat: number) => {
  const a = angle(h, poleOf(lat));
  return Math.min(a, 180 - a);
};

/** На сколько миллисекунд сдвинуть время, чтобы небо повернулось из одного направления в другое. */
export function dragTime(from: Vec3, to: Vec3, lat: number): number {
  const d = wrap180(hourAngle(to, lat) - hourAngle(from, lat));
  // Ближе 3° к полюсу угол скачет, поэтому там рука держит небо слабее.
  const grip = smooth(0, 3, Math.min(axisDistance(from, lat), axisDistance(to, lat)));
  return (d * grip / SIDEREAL) * HOUR;
}

/** Поворот вокруг единичной оси, градусы, по правилу правой руки. */
export function rotateAbout(v: Vec3, axis: Vec3, deg: number): Vec3 {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), k = dot(v, axis) * (1 - c), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
}

/** Местное звёздное время в градусах, с точностью до поворота за выбранный промежуток. */
export const siderealShift = (fromUtc: number, toUtc: number) => ((toUtc - fromUtc) / HOUR) * SIDEREAL;

/* Кватернионы */
export function quatFromMat(m: Mat3): Quat {
  const t = m[0] + m[4] + m[8];
  let q: Quat;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
    q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
  }
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Quat;
}
export function matFromQuat([x, y, z, w]: Quat): Mat3 {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}
export function slerp(a: Quat, b: Quat, t: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d *= s;
  let p = 1 - t, q = t;
  if (d < 0.9995) {
    const o = Math.acos(d), so = Math.sin(o);
    p = Math.sin((1 - t) * o) / so;
    q = Math.sin(t * o) / so;
  }
  const o = a.map((v, i) => v * p + b[i] * q * s) as Quat;
  const l = Math.hypot(...o);
  return o.map((v) => v / l) as Quat;
}
