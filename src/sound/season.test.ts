import { describe, expect, it } from 'vitest';
import { bodyVec } from '../astro/bodies';
import { altitude, apply, horizonMatrix } from '../astro/sky';
import { localToUtc, parseIso } from '../astro/time';
import { crickets, warmth } from './season';

const heard = (iso: string, lat: number, lon: number, tz: string) => {
  const { utc } = localToUtc(parseIso(iso)!, tz);
  return crickets(utc, lat, altitude(apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon))));
};
const zhezkazgan = (iso: string) => heard(iso, 47.783, 67.767, 'Asia/Qyzylorda');
const sydney = (iso: string) => heard(iso, -33.868, 151.209, 'Australia/Sydney');

describe('сверчки', () => {
  it('Жезказган: июльской ночью поют, в январе молчат', () => {
    expect(zhezkazgan('2026-07-15T01:00')).toBeGreaterThan(0.9);
    expect(zhezkazgan('2026-01-15T01:00')).toBe(0);
  });
  it('Сидней: наоборот', () => {
    expect(sydney('2026-01-15T01:00')).toBeGreaterThan(0.9);
    expect(sydney('2026-07-15T01:00')).toBe(0);
  });
  it('днём молчат и летом, в сумерках начинают', () => {
    expect(zhezkazgan('2026-07-15T14:00')).toBe(0);
    expect(sydney('2026-01-15T14:00')).toBe(0);
    const u = Date.UTC(2026, 6, 15);
    expect(crickets(u, 47.8, -5)).toBeGreaterThan(0.2);
    expect(crickets(u, 47.8, -5)).toBeLessThan(0.8);
  });
  it('на экваторе тепло весь год, за полярным кругом сверчков нет', () => {
    for (let m = 0; m < 12; m++) {
      expect(warmth(Date.UTC(2026, m, 15), 0.3)).toBe(1);
      expect(warmth(Date.UTC(2026, m, 15), 69.65)).toBe(0);
    }
  });
  it('год сменяется без скачка', () => {
    for (const lat of [47.8, -33.9, 30, -20]) expect(Math.abs(warmth(Date.UTC(2026, 11, 31, 23), lat) - warmth(Date.UTC(2027, 0, 1, 1), lat))).toBeLessThan(0.01);
  });
});
