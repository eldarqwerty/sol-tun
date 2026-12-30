import { GROUND_GLSL } from '../ground';
import { CLOUDS } from './clouds.glsl';
import { HEAD, OKLAB, PROJECT } from './common.glsl';

/** Небо, Млечный Путь и свет Солнца и Луны. */
export const SKY_FS = `${HEAD}${PROJECT}${OKLAB}${CLOUDS}
uniform mat3 uToJ2000;
uniform vec3 uZenith, uHorizon;
uniform vec3 uSun, uMoon;
uniform float uSunAlt, uAround, uSunGlow, uMoonGlow, uMilky;
uniform sampler2D uTex;
out vec4 o;
const float DEG = 57.29577951;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 h = toSky(p);
  float alt = asin(clamp(h.z, -1.0, 1.0)) * DEG;
  if (alt < -4.0) { o = vec4(0.0235, 0.0392, 0.1098, 1.0); return; }

  // Заря стоит над Солнцем, а не вокруг всего горизонта. Когда Солнце «убрали», она кольцом, как в полное затмение.
  vec2 sd = normalize(uSun.xy + 1e-5), hd = normalize(h.xy + 1e-5);
  float toward = pow(0.5 + 0.5 * dot(sd, hd), 1.6);
  float tw = smoothstep(-18.0, -9.0, uSunAlt) * (1.0 - smoothstep(2.0, 9.0, uSunAlt)) * (1.0 - uAround);
  vec3 away = mix(uZenith, uHorizon, 0.42);
  away.x += 0.02;
  vec3 hor = mix(uHorizon, mix(away, uHorizon, toward), tw);
  float share = 1.0 - exp(-max(alt, 0.0) / 12.5);
  vec3 col = fromLab(mix(hor, uZenith, share));

  float s = max(dot(h, uSun), 0.0);
  col += uSunGlow * (vec3(1.0, 0.93, 0.78) * (0.32 * pow(s, 90.0) + 0.10 * pow(s, 9.0)));
  // Под текстом небо глубже: у формы мешала светлая полоса горизонта, у шапки сияние Солнца.
  float day = smoothstep(-7.0, 2.0, uSunAlt);
  if (day > 0.0) {
    float under = 0.8 * quiet(p, uQuiet[0]);
    if (uRes.x > uRes.y * 0.85) under = max(under, 0.4 * quiet(p, uQuiet[1]));
    col = mix(col, fromLab(uZenith), under * day);
  }
  if (uCloud > 0.002) col = clouds(col, h, alt, p, uSun, fromLab(hor));
  float m = max(dot(h, uMoon), 0.0);
  col += uMoonGlow * vec3(0.72, 0.80, 1.0) * (0.10 * pow(m, 160.0) + 0.055 * pow(m, 12.0));

  if (uMilky > 0.002) {
    vec3 e = uToJ2000 * h;
    vec2 uv = vec2(atan(e.y, e.x) / 6.28318531 + 0.5, 0.5 - asin(clamp(e.z, -1.0, 1.0)) / 3.14159265);
    float w = textureLod(uTex, uv, 0.0).r;
    if (w > 0.03) {
    // Мелкая рябь: слабые звёзды, которые глаз не разделяет.
    float n = 0.55 * noise(e * 11.0) + 0.3 * noise(e * 27.0) + 0.15 * noise(e * 90.0);
    w = max(0.0, w * (0.55 + 0.9 * n) - 0.035);
    float air = smoothstep(0.0, 22.0, alt);
    col += uMilky * air * mix(vec3(0.27, 0.32, 0.47), vec3(0.50, 0.46, 0.44), smoothstep(0.2, 0.75, w)) * w;
    }
  }
  col += (hash(p) - 0.5) / 160.0;
  o = vec4(col, 1.0);
}`;

/** Степь рисуется последней и закрывает всё, что ниже горизонта. */
export const GROUND_FS = `${HEAD}${PROJECT}${OKLAB}${GROUND_GLSL}
uniform vec3 uZenith, uHorizon;
uniform float uDay;
out vec4 o;
const float DEG = 57.29577951;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec3 h = toSky(p);
  float alt = asin(clamp(h.z, -1.0, 1.0)) * DEG;
  if (alt > 12.0) discard;
  float az = mod(atan(-h.y, h.x) * DEG + 360.0, 360.0);
  float px = max(0.004, (1.0 + dot(h, uF)) * 0.5 / uCam.x * DEG); // градусов в пикселе
  vec3 steppe = vec3(0.0235, 0.0392, 0.1098);
  vec3 air = fromLab(mix(uHorizon, uZenith, 0.35));

  float hill = mix(1.0, 0.3, smoothstep(0.75, 1.0, uF.z)); // лёжа горизонт почти ровный круг
  float d = groundHeight(az) * hill - alt;
  float df = farHeight(az) * hill - alt;
  float far = smoothstep(-px, px, df);
  float base = smoothstep(-px, px, d);

  // Юрта
  float y0 = groundHeight(YURT_AZ) * hill;
  vec2 u = vec2(near180(az, YURT_AZ) * cos(alt / DEG), alt - y0) / YURT_SIZE;
  float e = px / YURT_SIZE;
  float wall = (1.0 - smoothstep(1.0 - e, 1.0 + e, abs(u.x))) * smoothstep(-0.7, -0.6, u.y) * (1.0 - smoothstep(0.7 - e, 0.7 + e, u.y));
  float dome = 1.0 - smoothstep(1.0 - e, 1.0 + e, length(vec2(u.x / 1.04, (u.y - 0.68) / 0.62)));
  dome *= step(0.6, u.y);
  float crown = (1.0 - smoothstep(0.17 - e, 0.17 + e, abs(u.x))) * step(1.0, u.y) * (1.0 - smoothstep(1.42 - e, 1.42 + e, u.y));
  float yurt = max(wall, max(dome, crown));

  vec3 nearCol = mix(steppe, air, 0.16 * exp(-max(d, 0.0) / 1.6));
  vec3 farCol = mix(steppe, air, 0.42);
  vec3 col = mix(farCol, nearCol, base);
  float a = max(far, base);
  vec3 yc = mix(steppe, air, 0.05);
  col = mix(col, yc, yurt);
  a = max(a, yurt);

  float door = (1.0 - smoothstep(0.13, 0.13 + e, abs(u.x))) * smoothstep(-0.02, e, u.y) * (1.0 - smoothstep(0.44, 0.44 + e, u.y));
  float lamp = 1.0 - 0.75 * uDay;
  col = mix(col, vec3(1.0, 0.80, 0.50), door * lamp);
  vec2 g = u - vec2(0.0, 0.15);
  float spill = exp(-dot(g * vec2(0.9, 1.5), g * vec2(0.9, 1.5)) * 0.9) * (1.0 - door);
  col += vec3(0.95, 0.62, 0.30) * spill * 0.16 * lamp * a;
  o = vec4(col * a, a);
}`;
