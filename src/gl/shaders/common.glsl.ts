export const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
/** Проекция в пикселях холста. */
export const PROJECT = `
uniform vec2 uRes;
uniform vec3 uCam; // S, cx, cy
uniform vec3 uF, uR, uU;
vec3 toScreen(vec3 h) {
  float c = dot(h, uF);
  float k = 2.0 / max(0.02, 1.0 + c);
  return vec3(uCam.y + uCam.x * k * dot(h, uR), uCam.z - uCam.x * k * dot(h, uU), c);
}
vec3 toSky(vec2 p) {
  vec2 q = vec2(p.x - uCam.y, uCam.z - p.y) / uCam.x;
  float d = dot(q, q);
  return ((4.0 - d) * uF + 4.0 * q.x * uR + 4.0 * q.y * uU) / (4.0 + d);
}
vec4 clip(vec2 p) { return vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0); }
`;
export const OKLAB = `
vec3 fromLab(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  vec3 v = vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
  v = max(v, 0.0);
  return mix(v * 12.92, 1.055 * pow(v, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v));
}
`;
export const FULLSCREEN_VS = `${HEAD}
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
