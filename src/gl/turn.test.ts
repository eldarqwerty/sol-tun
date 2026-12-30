import { beforeAll, describe, expect, it, vi } from 'vitest';
import { gazeAt, gazeToQuat, lookOf, quatToGaze, turnLook, wrap360, ZENITH } from '../astro/project';
import { slerp, wrap180 } from '../astro/sky';
import { spread } from '../ui/sideLayout';
import type { SkyEngine as Engine } from './engine';

describe('азимут', () => {
  it('идёт по кругу без упора', () => {
    expect(wrap360(360)).toBe(0);
    expect(wrap360(-15)).toBe(345);
    expect(wrap360(725)).toBe(5);
  });
  it('поворот выбирает короткую дугу', () => {
    const way = (a: number, b: number) => [0, 0.25, 0.5, 0.75, 1].map((t) => turnLook({ az: a, alt: 36 }, { az: b, alt: 36 }, t).az);
    expect(way(350, 10)).toEqual([350, 355, 0, 5, 10]);
    expect(way(10, 350)).toEqual([10, 5, 0, 355, 350]);
    expect(way(90, 180)).toEqual([90, 112.5, 135, 157.5, 180]);
    for (let a = 0; a < 360; a += 7) for (let b = 0; b < 360; b += 11) {
      const mid = turnLook({ az: a, alt: 36 }, { az: b, alt: 36 }, 0.5).az;
      expect(Math.abs(wrap180(mid - a))).toBeLessThanOrEqual(90 + 1e-9);
    }
  });
  it('взгляд восстанавливается из кватерниона', () => {
    for (let az = 0; az < 360; az += 13) for (const alt of [5, 36, 60]) {
      const l = lookOf(gazeToQuat(gazeAt(az, alt)))!;
      expect(l.alt).toBeCloseTo(alt, 6);
      expect(Math.abs(wrap180(l.az - az))).toBeLessThan(1e-6);
    }
    expect(lookOf(gazeToQuat(ZENITH))!.alt).toBeCloseTo(90, 4);
    // На полпути между «стою» и «лежу» горизонт наклонён, это не взгляд стоя.
    expect(lookOf(slerp(gazeToQuat(gazeAt(60, 36)), gazeToQuat(ZENITH), 0.5))).toBeNull();
  });
});

describe('движок поворачивается', () => {
  let engine: Engine;
  beforeAll(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('document', { hidden: true });
    ({ engine } = await import('./engine'));
    Object.assign(engine, { w: 1280, h: 800 });
    engine.setView('north', true);
  });
  /** Проиграть поворот кадр за кадром и записать крен и азимут. */
  const play = (e: Engine) => {
    const tw = (e as unknown as { tweens: Map<string, { step: (t: number) => void; done?: () => void }> }).tweens, v = tw.get('view')!;
    const seen = Array.from({ length: 41 }, (_, i) => { v.step(i / 40); const { R, F } = quatToGaze((e as unknown as { cur: { q: [number, number, number, number] } }).cur.q); return { roll: Math.abs(Math.asin(R[2])) * 57.3, az: e.heading, alt: Math.asin(F[2]) * 57.3 }; });
    tw.delete('view'); v.done?.();
    return seen;
  };
  it('север → юг: крена нет, высота взгляда не меняется', () => {
    engine.face(180, 1200);
    const seen = play(engine);
    for (const s of seen) { expect(s.roll).toBeLessThan(1e-6); expect(s.alt).toBeCloseTo(36, 1); }
    expect(seen[20].az % 180).toBeCloseTo(90, 6);
    expect(engine.heading).toBeCloseTo(180, 6);
  });
  it('с юга к фактам и обратно: горизонт тоже ровный', () => {
    engine.lookAt(engine.focus(95, 26), 1000);
    for (const s of play(engine)) expect(s.roll).toBeLessThan(1e-6);
    engine.setView('north');
    for (const s of play(engine)) expect(s.roll).toBeLessThan(1e-6);
    expect(engine.heading).toBeCloseTo(180, 6);
  });
  it('масштаб для фактов не зависит от поворота', () => {
    const S = [null, 90, 180, 271].map((az) => { engine.look = az === null ? null : { az, alt: 48 }; return engine.focus(120, 20)(1280, 800).S; });
    expect(new Set(S).size).toBe(1);
  });
  it('рука держит точку степи и не трогает время', () => {
    engine.look = null; engine.setView('north', true);
    const utc = engine.utc;
    expect(engine.grabGround(640, 300)).toBe(false);
    expect(engine.grabGround(640, 740)).toBe(true);
    engine.dragGround(700, 748);
    engine.dragGround(1000, 744);
    engine.releaseGround(false);
    expect(engine.utc).toBe(utc);
    // Тянем степь вправо: смотрим левее, то есть западнее.
    expect(wrap180(engine.heading)).toBeLessThan(-25);
    expect(quatToGaze((engine as unknown as { cur: { q: [number, number, number, number] } }).cur.q).R[2]).toBeCloseTo(0, 9);
  });
});

describe('слова на горизонте', () => {
  it('не накладываются и держатся в краях', () => {
    for (let az = 0; az < 360; az += 3) {
      const items = [70, 66, 84, 60].map((w, i) => { const rel = wrap180(i * 90 - az); return { rel, w, x: 180 + rel * 4 }; });
      const at = spread(items, 12, 348), row = items.map((s, i) => [at[i] - s.w / 2, at[i] + s.w / 2]).sort((a, b) => a[0] - b[0]);
      expect(row[0][0]).toBeGreaterThanOrEqual(12 - 1e-9);
      expect(row[3][1]).toBeLessThanOrEqual(348 + 1e-9);
      for (let k = 1; k < 4; k++) expect(row[k][0]).toBeGreaterThanOrEqual(row[k - 1][1] - 1e-9);
    }
  });
});
