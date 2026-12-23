import { HEAD, PROJECT } from './common.glsl';

const LOOK = `
uniform mat3 uM;
uniform float uLimit, uDpr, uScale;
vec3 tint(float bv) {
  vec3 cool = vec3(0.812, 0.863, 1.0), white = vec3(0.984, 0.965, 0.925), warm = vec3(1.0, 0.753, 0.541);
  return bv < 0.5 ? mix(cool, white, clamp((bv + 0.2) / 0.7, 0.0, 1.0)) : mix(white, warm, clamp((bv - 0.5) / 1.1, 0.0, 1.0));
}
float shine(float mag) { return clamp(0.36 + 0.16 * (6.2 - mag), 0.26, 1.0) * (1.0 - smoothstep(uLimit - 0.5, uLimit + 0.25, mag)); }
float air(float z) { return mix(0.30, 1.0, smoothstep(0.0, 0.22, z)); }
`;

export const STAR_VS = `${HEAD}${PROJECT}${LOOK}
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aMag;
layout(location = 2) in float aBv;
uniform float uTime;
out vec4 vCol;
out float vCore;
void main() {
  vec3 h = uM * aPos;
  vec3 s = toScreen(h);
  float a = shine(aMag) * air(h.z);
  // Мерцает только то, что ниже 15°, и слабо.
  float low = 1.0 - smoothstep(0.06, 0.2588, h.z);
  float ph = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453) * 6.2832;
  a *= 1.0 - 0.30 * low * (0.5 + 0.5 * sin(uTime * 5.3 + ph) * sin(uTime * 3.1 + ph * 2.0));
  if (s.z < -0.3 || h.z < -0.06 || a < 0.004) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; return; }
  float b = max(0.0, 6.5 - aMag);
  float d = (1.45 + 0.165 * pow(b, 1.75)) * uScale * uDpr;
  gl_Position = clip(s.xy);
  gl_PointSize = d * 4.0 + 2.0;
  vCore = d / gl_PointSize;
  vCol = vec4(tint(aBv), a);
}`;
export const STAR_FS = `${HEAD}
in vec4 vCol;
in float vCore;
out vec4 o;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float x = r / vCore;
  float core = 1.0 - smoothstep(0.30, 0.62, x);
  float halo = exp(-x * x * 1.5) * 0.34 * smoothstep(0.5, 0.35, r);
  float a = vCol.a * max(core, halo);
  o = vec4(mix(vCol.rgb, vec3(1.0), core * 0.35) * a, a);
}`;

/** Дуга звезды: поворот вокруг оси мира на угол от 0 до uAngle. Всё считает видеокарта. */
export const TRAIL_VS = `${HEAD}${PROJECT}${LOOK}
layout(location = 0) in vec3 aPos;
layout(location = 1) in float aMag;
layout(location = 2) in float aBv;
layout(location = 3) in vec2 aStep; // доля дуги, сторона
uniform vec3 uPole;
uniform float uAngle, uStep, uAlpha;
out vec4 vCol;
out float vSide;
vec3 turn(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(uPole, v) * s + uPole * dot(uPole, v) * (1.0 - c);
}
void main() {
  vec3 h0 = uM * aPos;
  vec3 h = turn(h0, uAngle * aStep.x);
  vec3 s = toScreen(h);
  vec3 q = toScreen(turn(h0, uAngle * (aStep.x + uStep)));
  float a = shine(aMag) * uAlpha * pow(1.0 - aStep.x, 0.8) * air(h.z);
  // Дугу за спиной не рвём, а гасим: иначе от разрыва тянутся ложные линии.
  if (s.z < -0.3 || q.z < -0.3) a = 0.0;
  vec2 d = q.xy - s.xy;
  vec2 n = normalize(vec2(-d.y, d.x) + 1e-6);
  float w = (0.55 + 0.11 * max(0.0, 6.0 - aMag)) * uDpr * uScale + 0.7;
  gl_Position = clip(s.xy + n * w * aStep.y);
  vCol = vec4(tint(aBv), a);
  vSide = aStep.y * w;
}`;
export const TRAIL_FS = `${HEAD}
in vec4 vCol;
in float vSide;
out vec4 o;
void main() {
  float a = vCol.a * exp(-vSide * vSide * 0.9);
  o = vec4(vCol.rgb * a, a);
}`;

/** Солнце, Луна, планеты: по одному квадрату на тело. */
export const BODY_VS = `${HEAD}${PROJECT}
uniform vec3 uAt; // x, y, полуразмер
out vec2 vP;
void main() {
  vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  gl_Position = clip(uAt.xy + vP * uAt.z);
}`;
export const BODY_FS = `${HEAD}
in vec2 vP;
uniform int uKind; // 0 планета, 1 Луна, 2 Солнце
uniform vec3 uTint;
uniform vec4 uP; // радиус диска в долях квадрата, освещённость, угол к Солнцу, прозрачность
uniform float uCover;
out vec4 o;
float spot(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r * 0.55, r, length(p - c)); }
void main() {
  float r = length(vP), R = uP.x, e = fwidth(r);
  if (uKind == 0) {
    float x = r / R;
    float core = 1.0 - smoothstep(1.0 - e / R, 1.0 + e / R, x);
    float halo = exp(-x * x * 0.55) * 0.30 * smoothstep(1.0, 0.6, r);
    float a = uP.w * max(core, halo);
    o = vec4(mix(uTint, vec3(1.0), core * 0.25) * a, a);
  } else if (uKind == 1) {
    vec2 q = vP / R;
    float disc = 1.0 - smoothstep(1.0 - e / R, 1.0 + e / R, length(q));
    float c = cos(uP.z), s = sin(uP.z);
    vec2 l = vec2(q.x * c + q.y * s, -q.x * s + q.y * c); // +x к Солнцу
    float edge = (1.0 - 2.0 * uP.y) * sqrt(max(0.0, 1.0 - l.y * l.y));
    float lit = smoothstep(edge - 0.07 - e / R, edge + 0.07 + e / R, l.x);
    float sea = 0.13 * spot(q, vec2(-0.35, -0.30), 0.42) + 0.12 * spot(q, vec2(0.25, -0.38), 0.34)
      + 0.10 * spot(q, vec2(0.45, -0.05), 0.30) + 0.11 * spot(q, vec2(-0.5, 0.15), 0.36) + 0.06 * spot(q, vec2(-0.1, 0.35), 0.3);
    vec3 day = vec3(0.985, 0.965, 0.91) * (1.0 - sea);
    vec3 col = mix(uTint, day, lit);
    float a = disc * uP.w * mix(0.55, 1.0, lit);
    o = vec4(col * a, a);
  } else {
    // «Убрать Солнце»: тёмный диск наезжает, на миг остаётся корона, потом гаснет и она.
    vec2 q = vP / R;
    float d = length(q);
    float disc = 1.0 - smoothstep(1.0 - e / R, 1.0 + e / R, d);
    float slide = 1.0 - smoothstep(0.0, 0.42, uCover);
    float cov = 1.0 - smoothstep(1.03 - e / R, 1.03 + e / R, length(q - vec2(2.2, -1.1) * slide));
    if (uCover <= 0.0) cov = 0.0;
    float bright = disc * (1.0 - cov);
    float glow = (exp(-max(d - 1.0, 0.0) * 1.1) * 0.55 + exp(-max(d - 1.0, 0.0) * 0.28) * 0.22) * (1.0 - smoothstep(0.0, 0.40, uCover));
    float ang = atan(q.y, q.x);
    float rays = 0.75 + 0.25 * sin(ang * 3.0 + 0.7) * sin(ang * 5.0 + 1.9);
    float corona = exp(-max(d - 1.0, 0.0) * 2.1 / rays) * smoothstep(0.96, 1.04, d) * smoothstep(0.30, 0.44, uCover) * (1.0 - smoothstep(0.50, 0.95, uCover));
    float rim = smoothstep(1.0, 0.62, r);
    vec3 col = vec3(1.0, 0.965, 0.86) * bright + vec3(1.0, 0.90, 0.70) * glow * rim * (1.0 - cov) + vec3(0.92, 0.95, 1.0) * corona * rim;
    float a = clamp(max(bright, max(glow * rim * 0.75 * (1.0 - cov), corona * rim)), 0.0, 1.0);
    float dark = cov * disc * (1.0 - smoothstep(0.55, 0.95, uCover));
    o = vec4(col + uTint * dark * (1.0 - a), max(a, dark)) * uP.w;
  }
}`;
