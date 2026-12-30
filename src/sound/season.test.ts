import { describe, expect, it } from 'vitest';
import { bodyVec } from '../astro/bodies';
import { altitude, apply, horizonMatrix } from '../astro/sky';
import { localToUtc, parseIso } from '../astro/time';
import { snowCover } from '../astro/winter';
import { birds, blend, dayShare } from './season';

const heard = (iso: string, lat: number, lon: number, tz: string) => {
  const { utc } = localToUtc(parseIso(iso)!, tz);
  return { day: dayShare(altitude(apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon)))), birds: birds(snowCover(utc, lat)) };
};
const zhezkazgan = (iso: string) => heard(iso, 47.783, 67.767, 'Asia/Qyzylorda');
const sydney = (iso: string) => heard(iso, -33.868, 151.209, 'Australia/Sydney');

describe('ночь и день на слух', () => {
  it('Жезказган: ночью космос, днём степь, птицы летом, а под снегом только ветер', () => {
    expect(zhezkazgan('2026-07-15T01:00').day).toBe(0);
    expect(zhezkazgan('2026-07-15T14:00')).toEqual({ day: 1, birds: 1 });
    expect(zhezkazgan('2026-01-15T01:00').day).toBe(0);
    expect(zhezkazgan('2026-01-15T14:00')).toEqual({ day: 1, birds: 0 });
  });
  it('Сидней: снега нет, птицы весь год', () => {
    expect(sydney('2026-01-15T14:00')).toEqual({ day: 1, birds: 1 });
    expect(sydney('2026-07-15T14:00')).toEqual({ day: 1, birds: 1 });
    expect(sydney('2026-07-15T01:00').day).toBe(0);
  });
  it('в сумерках слышно оба', () => {
    expect(dayShare(-4)).toBeGreaterThan(0.2);
    expect(dayShare(-4)).toBeLessThan(0.8);
  });
  it('громкость на переходе не проваливается', () => {
    for (let k = 0; k <= 1; k += 0.05) { const b = blend(k); expect(b.day ** 2 + b.night ** 2).toBeCloseTo(1, 9); }
    expect(blend(0)).toEqual({ day: 0, night: 1 });
  });
});
