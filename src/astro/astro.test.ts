import { contrast, fromOklab, hexToRgb, mixLab, skyLab, zenithShare } from './skyColor';
import { describe, expect, it } from 'vitest';
import { bodiesAt, altAz, bodyVec, magnitudeLimit, sunTimes, starRise } from './bodies';
import { gazeAt, gazeToQuat, project, quatToGaze, unproject, ZENITH, type Projection } from './project';
import {
  altitude, angle, apply, applyT, azimuth, dragTime, fromAltAz, horizonMatrix, hourAngle, poleOf, raDecToVec, rotateAbout, HOUR, SIDEREAL, type Vec3,
} from './sky';
import { localToUtc, offsetAt, parseIso, toIso, utcToLocal } from './time';
import { findYourStar, NEAR_STARS } from './yourStar';

const LAT = 47.783, LON = 67.767, TZ = 'Asia/Qyzylorda';
const near = (got: number, want: number, tol = 0.1) => expect(Math.abs(got - want), `${got} ≈ ${want}`).toBeLessThanOrEqual(tol);
const nearAz = (got: number, want: number) => near(((got - want + 540) % 360) - 180, 0);

describe('часовые пояса', () => {
  const table: [string, number[]][] = [
    ['Asia/Almaty', [7, 6, 6, 5]], ['Asia/Qyzylorda', [6, 6, 5, 5]], ['Asia/Aqtau', [5, 5, 5, 5]],
  ];
  for (const [tz, want] of table) it(tz, () => {
    expect([1995, 2010, 2023, 2026].map((y) => offsetAt(tz, Date.UTC(y, 6, 1)) / 60)).toEqual(want);
  });
  it('местное → UTC', () => {
    expect(localToUtc({ y: 2026, m: 12, d: 23, h: 0, mi: 0 }, TZ).utc).toBe(Date.UTC(2026, 11, 22, 19));
    expect(localToUtc({ y: 2010, m: 6, d: 21, h: 23, mi: 30 }, TZ).utc).toBe(Date.UTC(2010, 5, 21, 17, 30));
  });
  it('часа не было: сдвиг вперёд', () => {
    const r = localToUtc({ y: 2021, m: 3, d: 28, h: 2, mi: 30 }, 'Europe/Berlin');
    expect(r.gap).toBe(true);
    expect(utcToLocal(r.utc, 'Europe/Berlin')).toEqual({ y: 2021, m: 3, d: 28, h: 3, mi: 30 });
    const w = localToUtc({ y: 2021, m: 3, d: 14, h: 2, mi: 30 }, 'America/New_York');
    expect(w.gap).toBe(true);
    expect(utcToLocal(w.utc, 'America/New_York').h).toBe(3);
  });
  it('час был дважды: берём первый', () => {
    const r = localToUtc({ y: 2021, m: 10, d: 31, h: 2, mi: 30 }, 'Europe/Berlin');
    expect(r.gap).toBe(false);
    expect(r.offset).toBe(120);
  });
  it('туда и обратно на краях диапазона', () => {
    for (const s of ['1900-01-01T00:00', '2000-02-29T12:00', '2026-12-31T23:59', '2100-12-31T23:59'])
      for (const tz of [TZ, 'Asia/Almaty', 'Europe/Oslo', 'America/Guayaquil', 'Australia/Sydney', 'America/New_York'])
        expect(toIso(utcToLocal(localToUtc(parseIso(s)!, tz).utc + 1, tz)), `${s} ${tz}`).toBe(s);
  });
  it('каждый час года переживает путь туда и обратно', () => {
    for (let i = 0; i < 8760; i += 1) {
      const utc = Date.UTC(1991, 0, 1) + i * HOUR;
      const l = utcToLocal(utc, TZ), r = localToUtc(l, TZ);
      expect(r.gap).toBe(false);
      expect(utcToLocal(r.utc, TZ)).toEqual(l);
    }
  });
  it('29 февраля', () => {
    expect(parseIso('2000-02-29T00:00')).not.toBeNull();
    expect(parseIso('2001-02-29T00:00')).toBeNull();
    expect(parseIso('1899-12-31T00:00')).toBeNull();
  });
});

describe('контрольные значения', () => {
  const check = (utc: number, rows: [string, Vec3, number, number][]) => {
    const m = horizonMatrix(utc, LAT, LON);
    for (const [name, v, alt, az] of rows) it(name, () => {
      const p = altAz(m, v);
      near(p.alt, alt);
      nearAz(p.az, az);
    });
  };
  describe('23 декабря 2026, 00:00', () => {
    const utc = Date.UTC(2026, 11, 22, 19), b = (id: 'moon' | 'jupiter' | 'mars' | 'saturn') => bodyVec(id, utc, LAT, LON);
    check(utc, [
      ['Полярная', raDecToVec(37.95, 89.264), 48.28, 359.44],
      ['Сириус', raDecToVec(101.287, -16.716), 23.6, 161.71],
      ['Капелла', raDecToVec(79.172, 45.998), 86.5, 241.55],
      ['Дубхе', raDecToVec(165.932, 61.751), 44, 40.93],
      ['Луна', b('moon'), 66.4, 211.53], ['Юпитер', b('jupiter'), 26.42, 99.36],
      ['Марс', b('mars'), 16.95, 91.97], ['Сатурн', b('saturn'), 10.21, 259.94],
    ]);
    it('Луна освещена на 97.4%', () => near(bodiesAt(utc, LAT, LON).moonLit * 100, 97.4));
  });
  describe('21 июня 2010, 23:30', () => {
    const utc = Date.UTC(2010, 5, 21, 17, 30);
    check(utc, [
      ['Вега', raDecToVec(279.235, 38.784), 60.4, 93.01],
      ['Полярная', raDecToVec(37.95, 89.264), 47.13, 0.34],
      ['Луна', bodyVec('moon', utc, LAT, LON), 18.48, 211.51],
      ['Сатурн', bodyVec('saturn', utc, LAT, LON), 21.39, 249.38],
      ['Венера', bodyVec('venus', utc, LAT, LON), 3.03, 296.86],
    ]);
  });
});

describe('проекция', () => {
  const views: Projection[] = [gazeAt(0, 36), gazeAt(180, 36), gazeAt(73, 12), ZENITH].map((g) => ({ ...g, S: 518, cx: 720, cy: 450 }));
  it('туда и обратно', () => {
    for (const p of views) for (let x = 0; x <= 1440; x += 90) for (let y = 0; y <= 900; y += 75) {
      const q = project(p, unproject(p, x, y));
      near(q.x, x, 1e-6);
      near(q.y, y, 1e-6);
    }
  });
  it('взгляд вверх: восток слева, запад справа, север вверху', () => {
    const p = views[3];
    expect(project(p, fromAltAz(20, 90)).x).toBeLessThan(720);
    expect(project(p, fromAltAz(20, 270)).x).toBeGreaterThan(720);
    expect(project(p, fromAltAz(20, 0)).y).toBeLessThan(450);
  });
  it('взгляд на север: восток справа', () => expect(project(views[0], fromAltAz(20, 60)).x).toBeGreaterThan(720));
  it('кватернион сохраняет взгляд', () => {
    for (const g of views) {
      const b = quatToGaze(gazeToQuat(g));
      for (const k of ['F', 'R', 'U'] as const) near(angle(b[k], g[k]), 0, 1e-4);
    }
  });
  it('ковш справа от кола, лошади под колом и правее', () => {
    const m = horizonMatrix(Date.UTC(2026, 11, 22, 19), LAT, LON), p = views[0];
    const at = (ra: number, dec: number) => project(p, apply(m, raDecToVec(ra, dec)));
    const pole = at(37.95, 89.264), dubhe = at(165.93, 61.75), alkaid = at(206.89, 49.31), kochab = at(222.68, 74.16);
    expect(dubhe.x).toBeGreaterThan(pole.x);
    expect(alkaid.y).toBeGreaterThan(dubhe.y);
    expect(kochab.y).toBeGreaterThan(pole.y);
    expect(kochab.x).toBeGreaterThan(pole.x);
  });
});

describe('перетаскивание', () => {
  it('звезда остаётся под пальцем', () => {
    for (const lat of [LAT, 0.01, -33.87, 69.65]) {
      const star = raDecToVec(165.932, 61.751);
      let utc = Date.UTC(2026, 11, 22, 19);
      const pole = poleOf(lat);
      let finger = apply(horizonMatrix(utc, lat, LON), star);
      for (let i = 0; i < 60; i++) {
        const next = rotateAbout(finger, pole, 5 * Math.sin(i));
        utc += dragTime(finger, next, lat);
        finger = next;
      }
      near(angle(apply(horizonMatrix(utc, lat, LON), star), finger), 0, 0.05);
    }
  });
  it('небо за час проходит 15.041°', () => {
    const t = Date.UTC(2026, 11, 22, 19), v = raDecToVec(100, 20);
    const a = hourAngle(apply(horizonMatrix(t, LAT, LON), v), LAT), b = hourAngle(apply(horizonMatrix(t + HOUR, LAT, LON), v), LAT);
    near(b - a, SIDEREAL, 0.01);
  });
  it('обратная матрица', () => {
    const m = horizonMatrix(Date.UTC(1985, 2, 3), LAT, LON), v = raDecToVec(12, 34);
    near(angle(applyT(m, apply(m, v)), v), 0, 1e-4);
  });
});

describe('небесные тела', () => {
  it('предел видимости', () => {
    expect(magnitudeLimit(-30, -10, 1)).toBe(6);
    expect(magnitudeLimit(-30, 60, 0.97)).toBe(5);
    near(magnitudeLimit(-12, -10, 0), 4.5, 1e-9);
    near(magnitudeLimit(-6, -10, 0), 1.5, 1e-9);
    expect(magnitudeLimit(0, -10, 0)).toBe(-2);
    expect(magnitudeLimit(20, -10, 0)).toBe(-9);
  });
  it('Тромсё: полярный день и полярная ночь', () => {
    expect(sunTimes(Date.UTC(2020, 5, 21, 22), 69.65, 18.96).polar).toBe('day');
    expect(sunTimes(Date.UTC(2020, 11, 21, 22), 69.65, 18.96).polar).toBe('night');
  });
  it('закат перед ночью, рассвет после', () => {
    const utc = Date.UTC(2026, 11, 22, 19), s = sunTimes(utc, LAT, LON);
    expect(s.set!).toBeLessThan(utc);
    expect(s.rise!).toBeGreaterThan(utc);
  });
  it('экватор: кол на горизонте', () => near(altitude(poleOf(0)), 0, 1e-9));
  it('Сидней: южный полюс мира над горизонтом', () => {
    const s = apply(horizonMatrix(Date.UTC(2020, 0, 1), -33.87, 151.2), [0, 0, -1]);
    near(altitude(s), 33.87, 0.2);
    near(azimuth(s), 180, 0.3);
  });
});

describe('твоя звезда', () => {
  it('40 звёзд по возрастанию', () => {
    expect(NEAR_STARS.length).toBe(40);
    for (let i = 1; i < 40; i++) expect(NEAR_STARS[i].ly).toBeGreaterThanOrEqual(NEAR_STARS[i - 1].ly);
  });
  it('не дальше, чем прошло лет', () => {
    expect(findYourStar(16.9, LAT)?.hip).toBe(97649);
    expect(findYourStar(16.6, LAT)?.hip).toBe(8102);
    expect(findYourStar(4.9, LAT)).toBeNull();
    expect(findYourStar(100.1, LAT)).toBeNull();
    expect(findYourStar(6, -33)?.hip).toBe(71683);
    for (let y = 5; y <= 100; y += 0.5) expect(findYourStar(y, LAT)!.ly).toBeLessThanOrEqual(y);
  });
  it('восход Сириуса', () => {
    const t = starRise(101.287, -16.716, 8.6, Date.UTC(2026, 11, 22, 10), LAT, LON)!;
    near(altAz(horizonMatrix(t, LAT, LON), raDecToVec(101.287, -16.716)).alt, 0, 0.8);
  });
});

describe('дневной текст читается', () => {
  it('контраст имён и формы с небом не ниже 4.5 выше 25° над горизонтом', () => {
    for (let sun = -20; sun <= 70; sun += 2) for (const alt of [25, 40, 60, 90]) {
      const { zenith, horizon } = skyLab(sun);
      expect(contrast(hexToRgb('#F6F1E4'), fromOklab(mixLab(horizon, zenith, zenithShare(alt))))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
