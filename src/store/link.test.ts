import { beforeAll, describe, expect, it, vi } from 'vitest';

let sky: typeof import('./sky');
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', { hidden: true });
  sky = await import('./sky');
});

const OLD = '#d=2026-12-30T23:00&at=47.783,67.767&n=%D0%96%D0%B5%D0%B7%D0%BA%D0%B0%D0%B7%D0%B3%D0%B0%D0%BD&v=north';

describe('азимут в ссылке', () => {
  it('старая ссылка без az читается и пишется как раньше', async () => {
    const l = (await sky.readHash(OLD))!;
    expect(l.az).toBeNull();
    expect(l.view).toBe('north');
    expect(sky.hashOf(sky.resolve(l.moment), l.view)).toBe(OLD);
    expect(sky.hashOf(sky.resolve(l.moment), l.view, null)).toBe(OLD);
  });
  it('запись и чтение', async () => {
    const l = (await sky.readHash(OLD))!, h = sky.hashOf(sky.resolve(l.moment), 'north', 180);
    expect(h).toBe(OLD + '&az=180');
    expect((await sky.readHash(h))!.az).toBe(180);
    expect((await sky.readHash(OLD.replace('north', 'zenith') + '&az=95'))).toMatchObject({ view: 'zenith', az: 95 });
  });
  it('неверное значение как будто не написали', async () => {
    for (const bad of ['', '-5', '360', '999', '12.5', 'юг', '1e2', 'NaN']) {
      const l = await sky.readHash(`${OLD}&az=${encodeURIComponent(bad)}`);
      expect(l, bad).not.toBeNull();
      expect(l!.az, bad).toBeNull();
    }
    for (const good of [0, 7, 359]) expect((await sky.readHash(`${OLD}&az=${good}`))!.az).toBe(good);
  });
  it('обычный взгляд в адрес не попадает', async () => {
    const at = async (h: string) => sky.resolve((await sky.readHash(h))!.moment);
    const night = await at(OLD), day = await at(OLD.replace('T23:00', 'T13:00'));
    const sydney = await at('#d=2026-12-30T23:30&at=-33.87,151.21&n=Sydney&v=south');
    expect(sky.chosen(0.3, night)).toBeNull();
    expect(sky.chosen(359.8, night)).toBeNull();
    expect(sky.chosen(180.4, night)).toBe(180);
    expect(sky.chosen(359, night)).toBe(359);
    expect(sky.chosen(180, sydney)).toBeNull();
    expect(sky.chosen(0, sydney)).toBe(0);
    // Днём обычный взгляд это Солнце, поэтому даже север надо запомнить.
    expect(sky.chosen(0, day)).toBe(0);
  });
});
