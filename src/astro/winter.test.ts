import { describe, expect, it } from 'vitest';
import { newYear, snowCover } from './winter';

const at = (m: number, d: number) => Date.UTC(2026, m - 1, d);
describe('снег и ёлка', () => {
  it('Астана и Алматы: зимой белые, летом нет', () => {
    for (const lat of [51.2, 43.3]) {
      for (const [m, d] of [[12, 31], [1, 1], [2, 10]]) expect(snowCover(at(m, d), lat)).toBeGreaterThan(0.95);
      for (const [m, d] of [[5, 1], [7, 15], [10, 1]]) expect(snowCover(at(m, d), lat)).toBe(0);
    }
  });
  it('в Сиднее и на экваторе снега нет, на юге Чили он в июле', () => {
    for (let m = 1; m <= 12; m++) { expect(snowCover(at(m, 15), 0)).toBe(0); expect(snowCover(at(m, 15), -33.87)).toBe(0); }
    expect(snowCover(at(1, 1), -53)).toBe(0);
    expect(snowCover(at(7, 20), -53)).toBeGreaterThan(0.95);
  });
  it('ёлка стоит только около Нового года', () => {
    expect([at(12, 14), at(12, 15), at(12, 31), at(1, 14), at(1, 15), at(7, 1)].map(newYear)).toEqual([0, 1, 1, 1, 0, 0]);
  });
});
