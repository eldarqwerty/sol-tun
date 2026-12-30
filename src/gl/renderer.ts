import { raDecToVec, apply, altitude, clamp, smooth } from '../astro/sky';
import { project } from '../astro/project';
import { hexToRgb } from '../astro/skyColor';
import { discRadius, PLANET_LOOK, planetSize, type Frame, type Renderer } from './frame';
import { FULLSCREEN_VS } from './shaders/common.glsl';
import { GROUND_FS, SKY_FS } from './shaders/sky.glsl';
import { BODY_FS, BODY_VS, STAR_FS, STAR_VS, TRAIL_FS, TRAIL_VS } from './shaders/stars.glsl';

const TRAIL_STEPS = 56;

interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

/** Тонкий рендер: пять проходов, ни одного лишнего буфера. */
export class GLRenderer implements Renderer {
  readonly full = true;
  private gl: WebGL2RenderingContext;
  private sky!: Program; private ground!: Program; private star!: Program; private trail!: Program; private body!: Program;
  private starVao!: WebGLVertexArrayObject; private trailVao!: WebGLVertexArrayObject; private emptyVao!: WebGLVertexArrayObject;
  private starBuf!: WebGLBuffer;
  private tex!: WebGLTexture;
  private mags = new Float32Array(0);
  private data: Float32Array | null = null;
  private img: ImageBitmap | HTMLImageElement | null = null;
  private hasMilky = false;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 недоступен');
    this.gl = gl;
    this.build();
  }

  /** Вызывается и при старте, и после потери контекста. */
  build() {
    const gl = this.gl;
    this.sky = this.program(FULLSCREEN_VS, SKY_FS);
    this.ground = this.program(FULLSCREEN_VS, GROUND_FS);
    this.star = this.program(STAR_VS, STAR_FS);
    this.trail = this.program(TRAIL_VS, TRAIL_FS);
    this.body = this.program(BODY_VS, BODY_FS);
    this.emptyVao = gl.createVertexArray()!;
    this.starBuf = gl.createBuffer()!;

    const attribs = (div: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuf);
      ([[0, 3, 0], [1, 1, 12], [2, 1, 16]] as const).forEach(([loc, n, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 20, off);
        gl.vertexAttribDivisor(loc, div);
      });
    };
    this.starVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.starVao);
    attribs(0);
    this.trailVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.trailVao);
    attribs(1);
    const steps = new Float32Array((TRAIL_STEPS + 1) * 4);
    for (let i = 0; i <= TRAIL_STEPS; i++) steps.set([i / TRAIL_STEPS, -1, i / TRAIL_STEPS, 1], i * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, steps, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.data) this.setStars(this.data);
    if (this.img) this.setMilky(this.img);
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    const u: Program['u'] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  setStars(data: Float32Array) {
    this.data = data;
    this.mags = new Float32Array(data.length / 5);
    for (let i = 0; i < this.mags.length; i++) this.mags[i] = data[i * 5 + 3];
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  setMilky(img: ImageBitmap | HTMLImageElement) {
    this.img = img;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.hasMilky = true;
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
  }

  /** Сколько звёзд ярче предела: они отсортированы. */
  private count(limit: number) {
    let a = 0, b = this.mags.length;
    while (a < b) { const m = (a + b) >> 1; if (this.mags[m] <= limit) a = m + 1; else b = m; }
    return a;
  }

  private use(q: Program, f: Frame) {
    const gl = this.gl, { S, cx, cy, F, R, U } = f.proj, d = f.dpr;
    gl.useProgram(q.p);
    gl.uniform2f(q.u.uRes, f.width * d, f.height * d);
    gl.uniform3f(q.u.uCam, S * d, cx * d, cy * d);
    gl.uniform3fv(q.u.uF, F);
    gl.uniform3fv(q.u.uR, R);
    gl.uniform3fv(q.u.uU, U);
  }

  draw(f: Frame) {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    const sun = apply(f.M, f.bodies.sun), moon = apply(f.M, f.bodies.moon);
    const night = 1 - smooth(-12, -3, f.colorAlt);

    let q = this.sky;
    this.use(q, f);
    gl.bindVertexArray(this.emptyVao);
    // M по строкам: без транспонирования GL прочтёт её как M⁻¹, что здесь и нужно.
    gl.uniformMatrix3fv(q.u.uToJ2000, false, f.M);
    gl.uniform3fv(q.u.uZenith, f.zenith);
    gl.uniform3fv(q.u.uHorizon, f.horizon);
    gl.uniform3fv(q.u.uSun, sun);
    gl.uniform3fv(q.u.uMoon, moon);
    gl.uniform1f(q.u.uSunAlt, f.colorAlt);
    gl.uniform1f(q.u.uAround, f.sunAlt > -6 ? smooth(0.02, 0.3, f.cover) : 0);
    gl.uniform1f(q.u.uSunGlow, smooth(-4, 4, f.sunAlt) * (1 - smooth(0, 0.4, f.cover)) * f.bodyAlpha);
    gl.uniform1f(q.u.uMoonGlow, smooth(-2, 6, f.moonAlt) * f.bodies.moonLit * night * f.bodyAlpha);
    gl.uniform1f(q.u.uCloud, f.cloud);
    gl.uniform2fv(q.u.uWind, f.wind);
    gl.uniform3fv(q.u.uWarm, f.warm);
    gl.uniform4fv(q.u['uQuiet[0]'], f.quiet.map((v) => v * f.dpr));
    gl.uniform1f(q.u.uSoft, Math.min(170, f.width * 0.2, f.height * 0.2) * f.dpr);
    gl.uniform1f(q.u.uMilky, this.hasMilky ? f.milky : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const scale = clamp(0.88 + 0.12 * Math.min(f.width, f.height) / 900, 0.9, 1.25) * f.zoom ** 0.35;
    const n = this.count(f.limit + 0.25);
    if (n) {
      const arc = (angle: number, alpha: number, count: number) => {
        q = this.trail;
        this.use(q, f);
        gl.bindVertexArray(this.trailVao);
        gl.uniformMatrix3fv(q.u.uM, true, f.M);
        gl.uniform1f(q.u.uLimit, f.limit);
        gl.uniform1f(q.u.uDpr, f.dpr);
        gl.uniform1f(q.u.uScale, scale);
        gl.uniform3fv(q.u.uPole, f.pole);
        gl.uniform1f(q.u.uAngle, angle * Math.PI / 180);
        gl.uniform1f(q.u.uStep, 1 / TRAIL_STEPS);
        gl.uniform1f(q.u.uAlpha, alpha);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (TRAIL_STEPS + 1) * 2, count);
      };
      if (f.trail > 0.2) arc(f.trail, f.trailAlpha, Math.min(n, this.count(5)));
      if (Math.abs(f.blur) > 0.25) arc(f.blur, 0.75, Math.min(n, this.count(4.6)));
      q = this.star;
      this.use(q, f);
      gl.bindVertexArray(this.starVao);
      gl.uniformMatrix3fv(q.u.uM, true, f.M);
      gl.uniform1f(q.u.uLimit, f.limit);
      gl.uniform1f(q.u.uDpr, f.dpr);
      gl.uniform1f(q.u.uScale, scale);
      gl.uniform1f(q.u.uTime, f.seconds % 1000);
      gl.drawArrays(gl.POINTS, 0, n);
    }

    q = this.body;
    this.use(q, f);
    gl.bindVertexArray(this.emptyVao);
    gl.uniform1f(q.u.uCover, f.cover);
    const put = (kind: number, x: number, y: number, half: number, r: number, tint: number[], lit: number, ang: number, a: number) => {
      gl.uniform1i(q.u.uKind, kind);
      gl.uniform3f(q.u.uAt, x * f.dpr, y * f.dpr, half * f.dpr);
      gl.uniform3f(q.u.uTint, tint[0], tint[1], tint[2]);
      gl.uniform4f(q.u.uP, r / half, lit, ang, a);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    for (const p of f.bodies.planets) {
      const h = apply(f.M, p.v), s = project(f.proj, h);
      const see = clamp((Math.max(f.limit, f.colorAlt < -3 ? -3 : -9) - p.mag) * 0.8 + 0.4, 0, 1) * smooth(-1, 4, altitude(h));
      if (!s.visible || see <= 0) continue;
      const r = planetSize(p.mag) * scale * 0.62;
      put(0, s.x, s.y, r * 4, r, hexToRgb(PLANET_LOOK[p.id].color), 1, 0, see * f.bodyAlpha);
    }
    const ms = project(f.proj, moon);
    if (ms.visible && f.moonAlt > -3) {
      const r = discRadius(f.proj.S, ms.k), day = smooth(-6, 4, f.colorAlt);
      const dark = f.zenith; // неосвещённая часть чуть светлее неба: пепельный свет
      const c = hexToRgb('#28345c').map((v, i) => v * (1 - day) + (0.24 + 0.1 * i + dark[0] * 0.1) * day);
      put(1, ms.x, ms.y, r + 3, r, c, f.bodies.moonLit, moonAngle(f), f.bodyAlpha * (1 - 0.25 * day));
    }
    const ss = project(f.proj, sun);
    if (ss.visible && f.sunAlt > -3 && f.cover < 1) {
      const r = discRadius(f.proj.S, ss.k, 8);
      put(2, ss.x, ss.y, r * 11, r, hexToRgb('#16224F'), 1, 0, f.bodyAlpha);
    }

    q = this.ground;
    this.use(q, f);
    gl.uniform3fv(q.u.uZenith, f.zenith);
    gl.uniform3fv(q.u.uHorizon, f.horizon);
    gl.uniform1f(q.u.uDay, smooth(-8, 3, f.colorAlt));
    gl.uniform1f(q.u.uSnow, f.snow);
    gl.uniform1f(q.u.uTree, f.tree);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

/** Угол на экране от Луны к Солнцу: туда повёрнут освещённый край. Ось y вниз. */
export function moonAngle(f: Pick<Frame, 'M' | 'bodies' | 'proj'>): number {
  const m = apply(f.M, f.bodies.moon), s = apply(f.M, f.bodies.sun);
  const d = m[0] * s[0] + m[1] * s[1] + m[2] * s[2];
  const t = s.map((v, i) => v - d * m[i]), l = Math.hypot(...t) || 1;
  const n = m.map((v, i) => v + (t[i] / l) * 0.01) as [number, number, number], ln = Math.hypot(...n);
  const a = project(f.proj, m), b = project(f.proj, [n[0] / ln, n[1] / ln, n[2] / ln]);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export const figureVec = (rd: [number, number]) => raDecToVec(rd[0], rd[1]);
