/** Степные облака. Узор считает формула, настоящей погоды сайт не знает. Живут в кадре горизонта и плывут вместе со временем. */
export const CLOUDS = `
uniform float uCloud;   // 0 ночь и ясно, 1 день
uniform vec2 uWind;     // сколько облака уже проплыли
uniform vec3 uWarm;     // цвет освещённой стороны
uniform vec4 uQuiet[2]; // прямоугольники с текстом: здесь облака в тени
uniform float uSoft;    // на каком расстоянии от текста они снова светлые, пиксели

// Решётка повторяется через 256 клеток: у ветра нет ни шва, ни потери точности.
float cell(vec2 i) { i = mod(i, 256.0); vec3 q = fract(vec3(i.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float flat2(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y);
}
float puff(vec2 q) {
  return 0.50 * flat2(q) + 0.26 * flat2(q * 2.0 + 17.3) + 0.14 * flat2(q * 4.0 + 41.7) + 0.07 * flat2(q * 8.0 + 9.1) + 0.03 * flat2(q * 16.0 + 77.7);
}
float quiet(vec2 p, vec4 b) {
  vec2 d = max(max(b.xy - p, p - b.zw), 0.0);
  return 1.0 - smoothstep(0.0, uSoft, length(d));
}
/** Кладём облака на небо цвета col. */
vec3 clouds(vec3 col, vec3 h, float alt, vec2 p, vec3 sun, vec3 low) {
  vec2 q = h.xy / (max(h.z, 0.0) + 0.16) * 1.15 + uWind;
  float gap = max(quiet(p, uQuiet[0]), quiet(p, uQuiet[1]));
  float d = puff(q);
  float a = smoothstep(0.50, 0.67, d);
  if (a < 0.002) return col;
  // Сторона к Солнцу светлая, низ и дальний край в тени.
  float toSun = puff(q + normalize(sun.xy + 1e-4) * 0.22);
  float lit = clamp(0.62 + (d - toSun) * 2.6, 0.0, 1.0);
  vec3 shade = mix(col, uWarm, 0.42) * 0.93;
  vec3 c = mix(shade, uWarm, lit);
  // За текстом облако уходит в тень, но форму не теряет.
  c = mix(c, mix(col, uWarm, 0.16), 0.88 * gap);
  // Вдали облака тонут в дымке горизонта.
  float haze = 1.0 - smoothstep(1.0, 15.0, alt);
  c = mix(c, low, haze * 0.55);
  return mix(col, c, a * uCloud * (0.92 - 0.35 * haze) * smoothstep(0.0, 4.0, alt) * mix(1.0, smoothstep(9.0, 26.0, alt), smoothstep(0.75, 1.0, uF.z))); // лёжа у края стоят слова сторон света
}
`;
