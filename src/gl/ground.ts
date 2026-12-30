/** Степь: высота края земли по азимуту. Одна формула для шейдера, запасного рендера и плаката. */
const rad = Math.PI / 180;

/** Сопки: азимут, полуширина, высота в градусах. */
export const HILLS: [number, number, number][] = [[318, 13, 4.2], [338, 8, 1.7], [42, 17, 3.1], [118, 20, 2.6], [196, 15, 3.8], [250, 22, 2.2]];
/** Юрта: азимут и половина ширины в градусах. */
export const YURT = { az: 347.5, size: 1.15 };

/** Ёлка под Новый год: азимут, высота в тех же долях, что у юрты. */
export const TREE = { az: 351.2, tall: 2.9 };

const near = (a: number, b: number) => ((a - b + 540) % 360) - 180;

export function groundHeight(az: number): number {
  let h = 0.55 + 0.22 * Math.sin(az * 3 * rad + 1) + 0.12 * Math.sin(az * 7 * rad + 2.3) + 0.05 * Math.sin(az * 19 * rad);
  for (const [a, w, t] of HILLS) h += t * Math.exp(-((near(az, a) / w) ** 2));
  return h;
}

const f = (n: number) => n.toFixed(4);
export const GROUND_GLSL = `
float near180(float a, float b) { return mod(a - b + 540.0, 360.0) - 180.0; }
float bump(float az, float a, float w, float t) { float d = near180(az, a) / w; return t * exp(-d * d); }
float groundHeight(float az) {
  float h = 0.55 + 0.22 * sin(az * ${f(3 * rad)} + 1.0) + 0.12 * sin(az * ${f(7 * rad)} + 2.3) + 0.05 * sin(az * ${f(19 * rad)});
  ${HILLS.map(([a, w, t]) => `h += bump(az, ${f(a)}, ${f(w)}, ${f(t)});`).join('\n  ')}
  return h;
}
float farHeight(float az) {
  return 1.5 + 0.9 * sin(az * ${f(2 * rad)} + 0.6) + 0.35 * sin(az * ${f(5 * rad)} + 4.0) + 0.12 * sin(az * ${f(13 * rad)} + 1.0)
    + bump(az, 8.0, 16.0, 1.6) + bump(az, 300.0, 24.0, 2.4) + bump(az, 160.0, 24.0, 1.8);
}
const float YURT_AZ = ${f(YURT.az)};
const float YURT_SIZE = ${f(YURT.size)};
const float TREE_AZ = ${f(TREE.az)};
const float TREE_TALL = ${f(TREE.tall)};
`;

/** Контур юрты в долях половины ширины: x вправо, y вверх. */
export function yurtOutline(): [number, number][] {
  const p: [number, number][] = [[-1, -0.6], [-1, 0.68]];
  for (let i = 0; i <= 12; i++) {
    const t = Math.PI - (i / 12) * Math.PI, x = 1.04 * Math.cos(t), y = 0.68 + 0.62 * Math.sin(t);
    if (i === 6) p.push([-0.17, 1.28], [-0.17, 1.42], [0.17, 1.42], [0.17, 1.28]);
    else p.push([x, y]);
  }
  p.push([1, 0.68], [1, -0.6]);
  return p;
}
