import { bodiesAt, magnitudeLimit, type SkyBodies } from '../astro/bodies';
import { gazeAt, gazeToQuat, lookOf, project, quatToGaze, turnLook, unproject, wrap360, ZENITH, type Look, type Projection } from '../astro/project';
import {
  altitude, apply, applyT, azimuth, clamp, dragTime, horizonMatrix, matFromQuat, mix, mul, poleOf, quatFromMat, slerp, smooth, transpose, wrap180,
  HOUR, SIDEREAL, type Mat3, type Quat, type Vec3,
} from '../astro/sky';
import { mixLab, skyLab, type RGB } from '../astro/skyColor';
import { SEED_STARS } from '../content/starSeeds';
import type { Frame, Renderer } from './frame';
import { newYear, snowCover } from '../astro/winter';
import { groundHeight } from './ground';
import { GLRenderer } from './renderer';

export type ViewName = 'north' | 'south' | 'zenith';
export interface Framing {
  q: Quat; S: number; cx: number; cy: number;
  /** Кадр уже рассчитан на поднятый горизонт. */
  low?: boolean;
}

/** Без прикосновения небо идёт в 60 раз быстрее настоящего. */
const IDLE = (SIDEREAL / 3600) * 60; // градусов в секунду
const LIVE = SIDEREAL / 3600;
/** Сколько ждать после точной остановки, прежде чем небо снова пойдёт само. */
const HOLD = 3500;
/** Высота взгляда стоя, градусы. */
const STAND = 36;
/** Место под линией земли на телефоне: там стоят слова сторон света, а под ними форма. */
const WORDS = 40;
/** Ветер: на сколько клеток узора облака уплывают за час неба. */
const WIND = 1.2;
/** И ещё чуть-чуть сами, клеток в секунду: рядом с настоящими часами они иначе стояли бы. */
const BREEZE = 0.006;
/** Облако на рассвете и днём. */
const DAWN: RGB = [1, 0.88, 0.79], NOON: RGB = [0.98, 0.985, 1];
/** Выбег поворота: за столько секунд скорость падает в e раз. */
const COAST = 0.28;

const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Тяжёлый разгон и долгий выбег: так крутится что-то большое. */
const heavy = (t: number) => { const u = 1 - (1 - t) ** 3.2; return mix(inOut(t), u, 0.45); };

interface Tween { t: number; dur: number; step: (t: number) => void; done?: () => void }

/** Время, взгляд и рука. Про React не знает: сообщает о каждом кадре подписчикам. */
export class SkyEngine {
  utc = Date.now();
  lat = 47.783;
  lon = 67.767;
  view: ViewName = 'north';
  /** Куда человек повернулся сам. null: обычный взгляд, на полюс. */
  look: Look | null = null;
  /** Рука тянет степь: поворачиваемся, время стоит. */
  turning = false;
  frame!: Frame;
  renderer: Renderer | null = null;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  dragging = false;
  /** Градусов неба в секунду: рука, выбег и самостоятельный ход. */
  omega = 0;
  /** Кто-то занят делом: небо само не идёт. */
  paused = new Set<string>();
  trail = 0;
  cover = 0;
  /** 0..1: темнота принудительно, для погони в белую ночь. */
  dark = 0;
  zoom = 1;
  /** Сдвиг взгляда вверх при прокрутке к фактам, 0..1. */
  lift = 0;
  ready = false;

  private cur: Framing = { q: [0, 0, 0, 1], S: 500, cx: 0, cy: 0 };
  private custom: ((w: number, h: number) => Framing) | null = null;
  private pan = { x: 0, y: 0 };
  private low = 0;
  private zoomTo = 1;
  private zoomAt = { x: 0, y: 0 };
  private w = 0; private h = 0; private dpr = 1;
  private quality = 1;
  private weak = false;
  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  private dirty = true;
  private tweens = new Map<string, Tween>();
  private residual: Quat | null = null;
  private bodyAlpha = 1;
  private arrival = 1; // наступление темноты при загрузке
  private colorShift: { from: number; t: number } | null = null;
  private holdUntil = 0;
  private listeners = new Set<(f: Frame) => void>();
  private settled = new Set<() => void>();
  private wasMoving = false;
  private bodies: SkyBodies | null = null;
  private bodyKey = '';
  /** Шапка и форма: четыре числа на каждую. Облака за ними темнее, как в тени. */
  private quiet = [-9999, -9999, -9999, -9999, -9999, -9999, -9999, -9999];
  private quietTo = [...this.quiet];
  private pointer: { x: number; y: number } | null = null;
  private samples: { t: number; deg: number }[] = [];
  /** Градусов азимута в секунду после того, как рука отпустила степь. */
  private spin = 0;
  private anchor = { x: 0, y: 0, az: 0, live: false };
  private turned = new Set<(done: boolean) => void>();
  private slow = 0;
  private canvas!: HTMLCanvasElement;
  /** Полный список звёзд для подсказок и плаката. */
  stars: Float32Array = new Float32Array(SEED_STARS);
  hips: Uint32Array | null = null;

  /* ——— запуск ——— */

  async attach(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    try {
      if (new URLSearchParams(location.search).has('canvas2d')) throw new Error('проверка запасного рендера');
      this.renderer = new GLRenderer(canvas);
    } catch {
      const { Canvas2DRenderer } = await import('./fallback2d');
      // После неудачной попытки WebGL2 холст уже занят: ставим на его место чистый.
      const fresh = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      this.canvas = fresh;
      this.renderer = new Canvas2DRenderer(fresh);
    }
    this.renderer.setStars(this.stars);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(this.raf); this.raf = 0; });
    canvas.addEventListener('webglcontextrestored', () => { (this.renderer as GLRenderer).build(); this.wake(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else this.wake(); });
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => { this.reduced = e.matches; this.wake(); });
    this.resize();
    this.holdUntil = performance.now() + HOLD;
    this.arrival = 0;
    this.wake();
    this.loadStars();
  }

  private async loadStars() {
    const base = import.meta.env.BASE_URL + 'data/';
    const night = () => {
      this.ready = true;
      this.tween('arrival', this.reduced ? 300 : 1700, (t) => { this.arrival = t; });
    };
    try {
      const buf = await (await fetch(base + 'stars.bin')).arrayBuffer();
      this.stars = new Float32Array(buf);
      this.renderer?.setStars(this.stars);
    } catch { /* останутся вшитые звёзды */ }
    night();
    if (!this.renderer?.full) return;
    const img = new Image();
    img.src = base + 'milkyway.webp';
    img.decode().then(() => { this.renderer?.setMilky(img); this.invalidate(); }).catch(() => {});
  }

  async loadHips() {
    if (this.hips) return this.hips;
    const buf = await (await fetch(import.meta.env.BASE_URL + 'data/hip.bin')).arrayBuffer();
    return (this.hips = new Uint32Array(buf));
  }

  onFrame(fn: (f: Frame) => void) {
    this.listeners.add(fn);
    if (this.frame) fn(this.frame);
    return () => { this.listeners.delete(fn); };
  }
  /** Небо остановилось: пора обновить текст для диктора. */
  onSettle(fn: () => void) { this.settled.add(fn); return () => { this.settled.delete(fn); }; }

  /** Человек поворачивается: false в начале жеста, true, когда остановился. */
  onTurn(fn: (done: boolean) => void) { this.turned.add(fn); return () => { this.turned.delete(fn); }; }
  private tell(done: boolean) { this.turned.forEach((f) => f(done)); }

  /** Где лежит текст. Тень ложится плавно, а не прыжком. */
  setQuiet(...boxes: (number[] | null)[]) {
    boxes.forEach((b, i) => { if (b) b.forEach((v, k) => { this.quietTo[i * 4 + k] = v; }); });
    if (this.frame?.cloud && this.quietTo.some((v, i) => Math.abs(v - this.quiet[i]) > 1)) this.invalidate();
  }
  private easeQuiet() {
    let far = false;
    this.quiet = this.quiet.map((v, i) => { const to = this.quietTo[i], d = to - v; if (v < -9000 || this.reduced || Math.abs(d) < 1) return to; far = true; return v + d * 0.12; });
    return far;
  }

  /* ——— размеры и взгляд ——— */

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const first = !this.w;
    this.w = w; this.h = h;
    this.dpr = Math.min(2, devicePixelRatio || 1) * this.quality;
    this.renderer?.resize(Math.round(w * this.dpr), Math.round(h * this.dpr));
    if (first || !this.tweens.has('view')) { this.cur = this.target(); this.low = this.cur.low ? 1 : 0; }
    this.paint();
  }

  get portrait() { return this.w < this.h * 0.85; }
  get size() { return { w: this.w, h: this.h }; }

  private target(): Framing {
    if (this.custom) return this.custom(this.w, this.h);
    return this.framing(this.view, this.w, this.h);
  }

  /** На телефоне: где начинается текст. Горизонт встаёт чуть выше него. */
  private floor = 0;
  setFloor(y: number) {
    if (Math.abs(y - this.floor) < 6) return;
    const first = !this.floor || !this.w;
    this.floor = y;
    if (!this.portrait && !first) return;
    if (first) this.resize(); else if (!this.tweens.has('view')) this.glide(500);
  }

  framing(view: ViewName, w: number, h: number): Framing {
    const tall = w < h * 0.85;
    if (view === 'zenith') {
      if (tall) {
        const line = this.line(h) + WORDS - 14, box = Math.min(w * 1.02, line - 62);
        return { q: gazeToQuat(ZENITH), S: box / 4.12, cx: w / 2, cy: 60 + (line - 60) / 2 };
      }
      // Почти квадратное окно: круг меньше и в правом нижнем углу, слева сверху лежит текст.
      if (w <= 1000 && h > w * 0.7) { const box = Math.min(w * 0.68, h * 0.68); return { q: gazeToQuat(ZENITH), S: box / 4.12, cx: w - box / 2 - 16, cy: h * 0.56 }; }
      return { q: gazeToQuat(ZENITH), S: Math.min(w * 0.9, h * 0.93) / 4.12, cx: w > 1000 ? w * 0.64 : w / 2, cy: h * 0.5 };
    }
    return this.look ? this.gaze(this.look.az, this.look.alt, w, h) : this.gaze(view === 'south' ? 180 : tall ? 6 : 0, STAND, w, h);
  }
  /** Обычный азимут этого места: на телефоне чуть правее севера, чтобы поместились сопки. */
  usualAz(lat: number) { return lat < 0 ? 180 : this.portrait ? 6 : 0; }
  get homeAz() { return this.usualAz(this.lat); }
  /** Азимут, который сейчас на экране. */
  get heading() { const { F } = quatToGaze(this.cur.q); return azimuth(F); }
  /** Стоим и смотрим на полюс, как в начале. */
  get atHome() { return this.view !== 'zenith' && !this.look && !this.custom; }
  private line(h: number) { return clamp(this.floor ? this.floor - WORDS : h * 0.52, h * 0.27, h * 0.68); }

  /** Взгляд на азимут и высоту так, чтобы горизонт остался на своём месте, а под ним степь. */
  gaze(az: number, alt: number, w: number, h: number): Framing {
    const tall = w < h * 0.85, drop = 2 * Math.tan((alt * Math.PI) / 360), base = 2 * Math.tan((STAND * Math.PI) / 360);
    const S0 = tall ? Math.min(w * 0.6, (this.line(h) - 64) / 1.12) : Math.min(w * 0.36, h * 0.62);
    // Телефон боком: небо крупнее и чуть правее, слева лежит текст.
    const flat = h < 520 && !tall, k = flat ? 1.3 : 1;
    // На низком экране под горизонтом должны поместиться стороны света и строка действий.
    const ground = tall ? this.line(h) : Math.min(h * 0.867, h - (flat ? 88 : 106));
    return { q: gazeToQuat(gazeAt(az, alt)), S: (k * S0 * base) / drop, cx: w * (flat ? 0.58 : 0.5), cy: ground - k * base * S0 };
  }

  setView(view: ViewName, instant = false) {
    this.view = view;
    this.custom = null;
    this.glide(instant ? 0 : 1800);
  }
  /** Свой кадр: взгляд на Луну, на звезду, на планету. */
  lookAt(make: ((w: number, h: number) => Framing) | null, ms = 1800) {
    if (!make && !this.custom) return;
    this.custom = make;
    this.glide(ms);
  }

  /** Повернуться лицом к азимуту. null: обычный взгляд. */
  face(az: number | null, ms: number) {
    this.stopSpin();
    this.look = az === null ? null : { az: wrap360(az), alt: STAND };
    if (this.view === 'zenith') { this.tell(true); return; }
    this.custom = null;
    this.rest();
    this.glide(ms, () => this.tell(true));
  }
  /** Поворот с клавиатуры: сразу, без анимации. */
  turnBy(deg: number) {
    if (!this.take()) return;
    this.look!.az = wrap360(this.look!.az + deg);
    this.cur = this.target();
    this.rest();
    this.invalidate();
    this.tell(true);
  }
  /** Пока человек поворачивается, небо само не идёт. */
  private rest() {
    this.holdUntil = performance.now() + HOLD;
    if (Math.abs(this.omega) <= IDLE) this.omega = 0;
  }

  private glide(ms: number, done?: () => void) {
    this.stopSpin();
    this.zoomTo = 1;
    if (!ms || this.reduced || !this.w) {
      this.tweens.delete('view');
      this.cur = this.target(); this.low = this.cur.low ? 1 : 0; this.zoom = 1; this.pan = { x: 0, y: 0 };
      this.invalidate();
      done?.();
      return;
    }
    const a = this.cur, z = this.zoom, pan = { ...this.pan }, low = this.low, from = lookOf(a.q);
    this.tween('view', ms, (t) => {
      const e = inOut(t), b = this.target(), to = lookOf(b.q);
      if (from && to && from.alt < 80 && to.alt < 80) {
        // Стоя поворачиваем сам азимут: кратчайший поворот кадра завалил бы горизонт.
        const l = turnLook(from, to, e), g = this.gaze(l.az, l.alt, this.w, this.h);
        const p = this.gaze(from.az, from.alt, this.w, this.h), r = this.gaze(to.az, to.alt, this.w, this.h);
        this.cur = {
          q: g.q, S: g.S * (a.S / p.S) ** (1 - e) * (b.S / r.S) ** e,
          cx: g.cx + mix(a.cx - p.cx, b.cx - r.cx, e), cy: g.cy + mix(a.cy - p.cy, b.cy - r.cy, e),
        };
      } else this.cur = { q: slerp(a.q, b.q, e), S: a.S * (b.S / a.S) ** e, cx: mix(a.cx, b.cx, e), cy: mix(a.cy, b.cy, e) };
      this.low = mix(low, b.low ? 1 : 0, e);
      this.zoom = z ** (1 - e);
      this.pan = { x: pan.x * (1 - e), y: pan.y * (1 - e) };
    }, done);
  }

  projection(): Projection {
    const { q, S, cx, cy } = this.cur, z = this.zoom;
    // При прокрутке к фактам горизонт поднимается: небо остаётся сверху, степь занимает низ.
    const up = this.lift * (1 - this.low);
    const s = S * z * mix(1, this.portrait ? 0.82 : 0.6, up);
    return { ...quatToGaze(q), S: s, cx: cx + this.pan.x, cy: mix(cy + this.pan.y, this.h * (this.portrait ? 0.24 : 0.2), up) };
  }

  /* ——— приближение ——— */

  /** Небо поднимается, когда человек листает вниз к фактам. */
  setLift(v: number) { if (v !== this.lift) { this.lift = v; this.invalidate(); } }

  /** Кадр для фактов: светило и горизонт под ним помещаются в верхней части экрана. */
  focus(az: number, alt: number): (w: number, h: number) => Framing {
    return (w, h) => {
      const line = h * (this.portrait ? 0.4 : 0.42), a = Math.max(4, alt), c = Math.max(a * 0.5, 9), t = (d: number) => 2 * Math.tan((d * Math.PI) / 360);
      const S = Math.min(this.gaze(0, STAND, w, h).S, (h * 0.25) / Math.max(0.05, t(c) + t(a - c)));
      return { q: gazeToQuat(gazeAt(az, c)), S, cx: w * (w > 900 ? 0.6 : 0.5), cy: line - t(c) * S, low: true };
    };
  }

  zoomBy(factor: number, x: number, y: number, now = false) {
    if (this.tweens.has('view')) return;
    this.zoomTo = clamp(this.zoomTo * factor, 0.6, 4);
    this.zoomAt = { x, y };
    if (now || this.reduced) this.applyZoom(this.zoomTo);
    this.wake();
  }
  private applyZoom(z: number) {
    const k = z / this.zoom, { cx, cy } = this.cur, { x, y } = this.zoomAt;
    this.pan.x = x + (cx + this.pan.x - x) * k - cx;
    this.pan.y = y + (cy + this.pan.y - y) * k - cy;
    // Возвращаемся к целому кадру без сдвига.
    if (z < 1.6 && k < 1) { const f = smooth(1, 1.6, z); this.pan.x *= f; this.pan.y *= f; }
    if (z <= 1) this.pan = { x: 0, y: 0 };
    this.zoom = z;
  }

  /* ——— рука ——— */

  grab(x: number, y: number) {
    this.stopTime();
    this.stopSpin();
    this.dragging = true;
    this.omega = 0;
    this.pointer = { x, y };
    this.samples = [{ t: performance.now(), deg: 0 }];
    this.wake();
  }
  drag(x: number, y: number) {
    if (!this.dragging || !this.pointer) return;
    const p = this.projection();
    const from = unproject(p, this.pointer.x, this.pointer.y), to = unproject(p, x, y);
    const dt = dragTime(from, to, this.lat);
    this.utc += dt;
    this.pointer = { x, y };
    const now = performance.now(), deg = (dt / HOUR) * SIDEREAL;
    this.samples.push({ t: now, deg });
    while (this.samples.length > 2 && now - this.samples[0].t > 110) this.samples.shift();
    this.wake();
  }
  release() {
    if (!this.dragging) return;
    this.dragging = false;
    this.pointer = null;
    const now = performance.now(), s = this.samples;
    const span = Math.max(16, now - s[0].t);
    const sum = s.slice(1).reduce((a, b) => a + b.deg, 0);
    // Рука остановилась перед тем, как отпустить: выбега нет.
    this.omega = this.reduced || now - s[s.length - 1].t > 70 ? 0 : clamp((sum / span) * 1000, -260, 260);
    this.holdUntil = Math.abs(this.omega) > 2 ? 0 : now + HOLD;
    this.wake();
  }

  /* ——— рука на степи ——— */

  /** Можно ли сейчас повернуться: стоим, не читаем факты, и взгляд не летит откуда-то ещё. */
  private get steady(): Look | null {
    if (this.view === 'zenith' || !this.w || this.lift > 0.05) return null;
    const l = lookOf(this.cur.q);
    if (!l || l.alt > 80) return null;
    const g = this.gaze(l.az, l.alt, this.w, this.h);
    return Math.abs(this.cur.S / g.S - 1) < 0.02 && Math.abs(this.cur.cy - g.cy) < 3 ? l : null;
  }
  /** Взгляд, который сейчас на экране, становится выбранным. */
  private take() {
    const l = this.steady;
    if (!l) return false;
    this.tweens.delete('view');
    this.spin = 0;
    this.look = l;
    this.custom = null;
    this.cur = this.target();
    return true;
  }
  private stopSpin() { if (this.spin) { this.spin = 0; this.tell(true); } }

  /** Точка ниже края земли, и за неё можно взяться. */
  onGround(x: number, y: number) {
    if (!this.steady) return false;
    const h = unproject(this.projection(), x, y);
    return altitude(h) < groundHeight(azimuth(h));
  }
  grabGround(x: number, y: number) {
    if (!this.onGround(x, y)) return false;
    this.stopSpin();
    this.turning = true;
    this.omega = 0;
    this.anchor = { x, y, az: 0, live: false };
    this.samples = [{ t: performance.now(), deg: 0 }];
    this.wake();
    return true;
  }
  dragGround(x: number, y: number) {
    if (!this.turning) return;
    const a = this.anchor, under = (px: number, py: number) => azimuth(unproject(this.projection(), px, py));
    if (!a.live) {
      // Касание без движения ничего не поворачивает.
      if (Math.abs(x - a.x) < 3 || !this.take()) return;
      a.live = true;
      a.az = under(a.x, a.y);
      this.tell(false);
    }
    const deg = wrap180(a.az - under(x, y)), now = performance.now();
    this.look!.az = wrap360(this.look!.az + deg);
    this.cur = this.target();
    this.samples.push({ t: now, deg });
    while (this.samples.length > 2 && now - this.samples[0].t > 110) this.samples.shift();
    this.invalidate();
  }
  releaseGround(coast = true) {
    if (!this.turning) return;
    this.turning = false;
    const now = performance.now(), s = this.samples;
    this.holdUntil = now + HOLD;
    this.wake();
    if (!this.anchor.live) return;
    const sum = s.slice(1).reduce((a, b) => a + b.deg, 0), v = clamp((sum / Math.max(16, now - s[0].t)) * 1000, -180, 180);
    if (!coast || this.reduced || now - s[s.length - 1].t > 70 || Math.abs(v) < 6) this.tell(true); else this.spin = v;
  }

  /* ——— время ——— */

  /** Небо стоит на настоящей минуте и идёт вместе с часами. */
  live = false;
  goLive() { this.setTime(Date.now()); this.holdUntil = 0; this.live = true; this.wake(); }

  private stopTime() { this.live = false; this.tweens.delete('time'); this.residual = null; this.bodyAlpha = 1; this.colorShift = null; }

  /** Сдвиг с клавиатуры: сразу, без анимации. */
  nudge(minutes: number) {
    this.stopTime();
    this.omega = 0;
    this.utc += minutes * 60000;
    this.holdUntil = performance.now() + HOLD * 2;
    this.wake();
  }

  setTime(utc: number) { this.stopTime(); this.omega = 0; this.utc = utc; this.holdUntil = performance.now() + HOLD; this.invalidate(); }

  /** Плавно к моменту в пределах суток. */
  turnTo(utc: number, ms = 1100, done?: () => void) {
    if (Math.abs(utc - this.utc) > 26 * HOUR) { this.spinTo(utc, this.lat, this.lon, done); return; }
    this.stopTime();
    this.omega = 0;
    const from = this.utc;
    this.tween('time', this.reduced ? 0 : ms, (t) => { this.utc = mix(from, utc, inOut(t)); this.holdUntil = performance.now() + HOLD; }, done);
  }

  /** Ровный ход: погоня. */
  run(to: number, ms: number, done?: () => void) {
    this.stopTime();
    this.omega = 0;
    const from = this.utc;
    this.tween('time', ms, (t) => { this.utc = mix(from, to, t); }, done);
  }

  /**
   * К другой ночи и, возможно, в другое место. Годы не проматываем: крутим небо 1–2 оборота
   * уже в новой ночи, а разницу между старым и новым небом плавно снимаем поворотом.
   */
  spinTo(utc: number, lat: number, lon: number, done?: () => void) {
    this.stopTime();
    this.omega = 0;
    const M0 = this.frame ? this.frame.M : horizonMatrix(this.utc, this.lat, this.lon);
    const fromAlt = this.frame?.sunAlt ?? -30;
    this.lat = lat; this.lon = lon;
    if (this.reduced) { this.utc = utc; this.holdUntil = performance.now() + HOLD; this.invalidate(); done?.(); return; }
    // Угол, на который небо должно довернуться, чтобы совпасть со старым.
    const M1 = horizonMatrix(utc, lat, lon);
    const p = poleOf(lat), v0 = apply(M0, [1, 0, 0]), v1 = apply(M1, [1, 0, 0]);
    const ha = (v: Vec3) => Math.atan2(v[1], -p[2] * v[0] + p[0] * v[2]) * 180 / Math.PI;
    let turn = (((ha(v1) - ha(v0)) % 360) + 360) % 360;
    turn += 360; // от одного до двух оборотов
    const start = utc - (turn / SIDEREAL) * HOUR;
    const rest = quatFromMat(mul(M0, transpose(horizonMatrix(start, lat, lon))));
    this.utc = start;
    this.residual = rest;
    this.colorShift = { from: fromAlt, t: 0 };
    this.wasWinter = { snow: this.frame?.snow ?? 0, tree: this.frame?.tree ?? 0 };
    this.tween('time', 2500, (t) => {
      this.utc = mix(start, utc, heavy(t));
      this.residual = t < 1 ? slerp(rest, [0, 0, 0, 1], smooth(0, 0.7, t)) : null;
      this.bodyAlpha = Math.max(1 - smooth(0, 0.08, t), smooth(0.86, 1, t));
      this.colorShift = t < 1 ? { from: fromAlt, t: smooth(0.1, 0.9, t) } : null;
      if (t >= 1) { this.utc = utc; this.holdUntil = performance.now() + HOLD; }
    }, done);
  }

  /** Каким был снег до перехода: новый проступает вместе с новым небом. */
  private wasWinter = { snow: 0, tree: 0 };

  get spinning() { return this.residual !== null; }
  get running() { return this.tweens.has('time'); }

  /** «Убрать Солнце» и вернуть его. */
  setCover(on: boolean) {
    const from = this.cover, to = on ? 1 : 0;
    if (from === to) return;
    this.tween('cover', this.reduced ? 400 : on ? 2000 : 1300, (t) => { this.cover = mix(from, to, this.reduced ? t : mix(t, inOut(t), 0.4)); });
  }
  setDark(on: boolean) {
    const from = this.dark, to = on ? 1 : 0;
    if (from !== to) this.tween('dark', 1200, (t) => { this.dark = mix(from, to, inOut(t)); });
  }

  /* ——— кадр ——— */

  tween(name: string, dur: number, step: (t: number) => void, done?: () => void) {
    if (dur <= 0) { this.tweens.delete(name); step(1); this.invalidate(); done?.(); return; }
    this.tweens.set(name, { t: 0, dur, step, done });
    this.wake();
  }
  stop(name: string) { this.tweens.delete(name); }

  invalidate() { this.dirty = true; this.wake(); }
  wake() {
    if (this.raf || this.ticking || document.hidden || !this.renderer) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Пока идёт кадр, новый не заказываем: иначе цепочки кадров множатся. */
  private ticking = false;
  private tick = (now: number) => {
    this.raf = 0;
    this.ticking = true;
    try { this.frameStep(now); } finally { this.ticking = false; }
  };
  private frameStep(now: number) {
    const raw = now - this.last, dt = clamp(raw, 0, 120) / 1000;
    this.last = now;
    let busy = false;

    for (const [name, tw] of [...this.tweens]) {
      tw.t = Math.min(1, tw.t + (dt * 1000) / tw.dur);
      tw.step(tw.t);
      if (tw.t >= 1) { if (this.tweens.get(name) === tw) this.tweens.delete(name); tw.done?.(); }
      busy = true;
    }
    if (Math.abs(this.zoomTo - this.zoom) > 0.002 && !this.tweens.has('view')) {
      this.applyZoom(this.zoom + (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 14)));
      busy = true;
    }

    if (this.spin && this.look) {
      this.look.az = wrap360(this.look.az + this.spin * dt);
      this.cur = this.target();
      this.spin *= Math.exp(-dt / COAST);
      this.holdUntil = now + HOLD;
      if (Math.abs(this.spin) < 2) this.stopSpin();
      busy = true;
    }

    let idle = false;
    if (!this.dragging && !this.turning && !this.tweens.has('time')) {
      const drift = this.reduced || this.paused.size || now < this.holdUntil ? 0 : this.live ? LIVE : IDLE;
      // Масса и трение: скорость тает сама, а у самой остановки её добирает постоянное трение.
      this.omega = drift + (this.omega - drift) * Math.exp(-dt / 1.05);
      const rest = this.omega - drift, stop = 0.9 * dt;
      this.omega = Math.abs(rest) <= stop ? drift : this.omega - Math.sign(rest) * stop;
      if (this.live && this.omega === drift) { if (drift) { this.utc = Date.now(); idle = true; } }
      else if (this.omega) { this.utc += (this.omega * dt / SIDEREAL) * HOUR; idle = this.omega === drift; busy ||= !idle; }
    }
    const hand = this.dragging || this.turning;
    const waiting = !this.reduced && !this.paused.size && !hand && now < this.holdUntil;

    // Самостоятельный ход виден и при 30 кадрах: батарея целее.
    if (busy || hand || this.dirty || (idle && now - this.lastDraw > 30)) {
      this.watch(raw, busy || hand);
      this.paint();
      this.lastDraw = now;
    }
    const moving = busy || hand;
    if (this.wasMoving && !moving) this.settled.forEach((f) => f());
    this.wasMoving = moving;
    if (moving || idle || this.dirty) this.raf = requestAnimationFrame(this.tick);
    else if (waiting) { clearTimeout(this.waiter); this.waiter = window.setTimeout(() => this.wake(), Math.max(20, this.holdUntil - now)); }
  }
  private waiter = 0;

  /** Слабое устройство: сначала снижаем плотность точек, потом число звёзд. */
  private watch(ms: number, moving: boolean) {
    if (!moving || ms > 200) return;
    this.slow = clamp(this.slow + (ms > 24 ? 1 : -0.5), 0, 60);
    if (this.slow >= 40) {
      this.slow = 0;
      if (this.quality > 0.65) { this.quality *= 0.8; this.resize(); } else this.weak = true;
    }
  }

  /** Направление на небе J2000 под точкой экрана. */
  under(x: number, y: number): Vec3 { return applyT(this.frame.M, unproject(this.frame.proj, x, y)); }
  where(v: Vec3) { const h = apply(this.frame.M, v); return { ...project(this.frame.proj, h), alt: altitude(h) }; }

  private matrix(): Mat3 {
    const m = horizonMatrix(this.utc, this.lat, this.lon);
    return this.residual ? mul(matFromQuat(this.residual), m) : m;
  }

  private paint() {
    if (!this.w || !this.renderer) return;
    this.dirty = false;
    const key = `${Math.round(this.utc / 60000)}|${this.lat}|${this.lon}`;
    if (!this.bodies || key !== this.bodyKey) { this.bodies = bodiesAt(this.utc, this.lat, this.lon); this.bodyKey = key; }
    const M = this.matrix(), b = this.bodies;
    const sunAlt = altitude(apply(M, b.sun)), moonAlt = altitude(apply(M, b.moon));
    let color = sunAlt;
    if (this.colorShift) color = mix(clamp(this.colorShift.from, -20, 12), clamp(sunAlt, -20, 12), this.colorShift.t);
    const gone = Math.max(this.dark, this.cover);
    // Убирая Солнце, проходим через все сумерки, как в полное затмение.
    color = mix(clamp(color, -20, 12), Math.min(color, -18.5), gone);
    color = mix(Math.max(color, -4.5), color, smooth(0, 1, this.arrival));
    const lab = skyLab(color);
    let limit = magnitudeLimit(color, moonAlt, b.moonLit * (1 - gone * smooth(-6, 0, sunAlt)));
    if (!this.ready) limit = 3; else if (this.arrival < 1) limit = Math.max(limit, Math.min(3, magnitudeLimit(sunAlt, moonAlt, b.moonLit)));
    if (this.weak) limit = Math.min(limit, 5);
    const prev = this.frame, now = performance.now();
    const step = prev ? now - this.lastDraw : 0;
    const rate = prev && step > 0 && step < 100 ? ((this.utc - prev.utc) / HOUR) * SIDEREAL / (step / 1000) : 0;
    // Смаз как у открытого затвора: чем быстрее крутится небо, тем длиннее дуги.
    const wantBlur = clamp(rate * 0.13, -62, 62), was = prev?.blur ?? 0;
    const blur = this.reduced ? 0 : Math.abs(rate) < 1.5 && !this.dragging ? was * 0.7 : mix(was, wantBlur, 0.45);
    // При быстром вращении облака тают: иначе они мелькали бы.
    const cloud = smooth(-7, 2, color) * (1 - smooth(6, 22, Math.abs(blur))) * (this.residual ? smooth(0.86, 1, this.bodyAlpha) : 1) * smooth(0, 1, this.arrival);
    const hours = this.utc / HOUR, breeze = this.reduced ? 0 : (now / 1000) * BREEZE;
    const blown = (k: number) => (((hours * WIND + breeze) * k) % 256 + 256) % 256;
    const moving = this.easeQuiet() && cloud > 0;
    const turned = this.colorShift?.t ?? 1;
    const f: Frame = {
      width: this.w, height: this.h, dpr: this.dpr,
      proj: this.projection(), zoom: this.zoom,
      utc: this.utc, lat: this.lat, lon: this.lon,
      M, pole: poleOf(this.lat), bodies: b,
      sunAlt, colorAlt: color, cover: this.cover, moonAlt,
      zenith: lab.zenith, horizon: lab.horizon,
      limit,
      trail: this.trail * SIDEREAL, trailAlpha: 0.62,
      blur: Math.abs(blur) < 0.2 ? 0 : blur,
      bodyAlpha: this.bodyAlpha,
      cloud, wind: [blown(1), blown(0.35)], quiet: this.quiet, warm: mixLab(DAWN, NOON, smooth(-1, 7, color)),
      milky: smooth(4.3, 5.9, limit) * 1.05,
      snow: mix(this.wasWinter.snow, snowCover(this.utc, this.lat), turned), tree: mix(this.wasWinter.tree, newYear(this.utc), turned),
      seconds: this.reduced ? 0 : now / 1000,
    };
    this.frame = f;
    this.renderer.draw(f);
    this.listeners.forEach((fn) => fn(f));
    if (moving) this.dirty = true;
    if (f.blur && !this.running && !this.dragging && Math.abs(this.omega) < 1) this.dirty = true;
  }
}

export const engine = new SkyEngine();
if (typeof window !== 'undefined') (window as unknown as { __sky: SkyEngine }).__sky = engine;
