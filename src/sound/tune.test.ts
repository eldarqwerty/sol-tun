import { describe, expect, it } from 'vitest';
import { BEATS, PHRASES, SCALE, VERSES } from './tune';

describe('наигрыш', () => {
  it('каждая фраза длится ровно восемь долей и кончается опорным звуком', () => {
    for (const [name, p] of Object.entries(PHRASES)) {
      expect(p.reduce((s, [b]) => s + b, 0), name).toBe(BEATS);
      expect([0, -2], name).toContain(p[p.length - 1][1]);
    }
  });
  it('все ноты из лада', () => {
    for (const p of Object.values(PHRASES)) for (const [, s] of p) expect(SCALE).toContain(((s % 12) + 12) % 12);
  });
  it('куплеты собраны из фраз и приходят домой', () => {
    for (const v of VERSES) { v.forEach((n) => expect(PHRASES[n]).toBeDefined()); expect(v[v.length - 1]).toBe('home'); }
  });
});
