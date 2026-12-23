import {
  Body, Equator, Illumination, MakeTime, MoonPhase, SearchAltitude, SearchRiseSet, DefineStar, AstroTime,
} from 'astronomy-engine';
import { altitude, apply, azimuth, clamp, horizonMatrix, makeObserver, raDecToVec, HOUR, type Mat3, type Vec3 } from './sky';

export type PlanetId = 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn';
export type BodyId = 'sun' | 'moon' | PlanetId;
export interface BodyState { id: BodyId; v: Vec3; mag: number }

const BODY: Record<BodyId, Body> = {
  sun: Body.Sun, moon: Body.Moon, mercury: Body.Mercury, venus: Body.Venus,
  mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn,
};
export const PLANETS: PlanetId[] = ['venus', 'jupiter', 'mars', 'saturn', 'mercury'];
const time = (utc: number) => MakeTime(new Date(utc));

/** Видимое с места положение в J2000: проходит через ту же матрицу, что и звёзды. */
export function bodyVec(id: BodyId, utc: number, lat: number, lon: number): Vec3 {
  const e = Equator(BODY[id], time(utc), makeObserver(lat, lon), false, true);
  return raDecToVec(e.ra * 15, e.dec);
}

export interface SkyBodies {
  utc: number;
  sun: Vec3;
  moon: Vec3;
  /** Освещённая доля диска, 0..1. */
  moonLit: number;
  planets: { id: PlanetId; v: Vec3; mag: number }[];
}

export function bodiesAt(utc: number, lat: number, lon: number): SkyBodies {
  const t = time(utc);
  return {
    utc,
    sun: bodyVec('sun', utc, lat, lon),
    moon: bodyVec('moon', utc, lat, lon),
    moonLit: Illumination(Body.Moon, t).phase_fraction,
    planets: PLANETS.map((id) => ({ id, v: bodyVec(id, utc, lat, lon), mag: Illumination(BODY[id], t).mag })),
  };
}

export const altAz = (m: Mat3, v: Vec3) => {
  const h = apply(m, v);
  return { alt: altitude(h), az: azimuth(h) };
};

export type MoonPhaseName = 'new' | 'waxingCrescent' | 'firstQuarter' | 'waxingGibbous' | 'nearFull' | 'full' | 'waningGibbous' | 'lastQuarter' | 'waningCrescent';
export function moonPhase(utc: number): { lit: number; name: MoonPhaseName } {
  const t = time(utc), deg = MoonPhase(t), lit = Illumination(Body.Moon, t).phase_fraction;
  const name: MoonPhaseName =
    lit < 0.015 ? 'new'
      : lit > 0.99 ? 'full'
        : lit > 0.94 ? 'nearFull'
          : Math.abs(deg - 90) < 7 ? 'firstQuarter'
            : Math.abs(deg - 270) < 7 ? 'lastQuarter'
              : deg < 90 ? 'waxingCrescent' : deg < 180 ? 'waxingGibbous' : deg < 270 ? 'waningGibbous' : 'waningCrescent';
  return { lit, name };
}

/** До какой величины видны звёзды при данной высоте Солнца. −2 значит «никаких». */
export function magnitudeLimit(sunAlt: number, moonAlt: number, moonLit: number): number {
  const table: [number, number][] = [[-18, 6], [-12, 4.5], [-6, 1.5], [0, -2]];
  let lim = -2 - 7 * clamp(sunAlt / 4, 0, 1); // днём не видно даже Венеру
  if (sunAlt <= -18) lim = 6;
  else for (let i = 0; i < 3; i++) {
    const [a, m] = table[i], [b, n] = table[i + 1];
    if (sunAlt >= a && sunAlt < b) lim = m + ((sunAlt - a) / (b - a)) * (n - m);
  }
  // Яркая Луна забирает одну величину; порог сделан плавным, чтобы звёзды не гасли рывком.
  const lit = clamp((moonLit - 0.78) / 0.04, 0, 1), up = clamp((moonAlt - 17) / 6, 0, 1);
  return lim - lit * up;
}

/** Предельная величина планеты: в сумерках они видны раньше звёзд. */
export function visiblePlanets(b: SkyBodies, m: Mat3, sunAlt: number) {
  const lim = magnitudeLimit(sunAlt, -90, 0);
  return b.planets.map((p) => ({ ...p, ...altAz(m, p.v) })).filter((p) => p.alt > 1 && p.mag <= Math.max(lim, sunAlt < -3 ? -3 : -9));
}

export interface SunTimes {
  set: number | null;
  rise: number | null;
  /** Если заката нет: Солнце всё время над горизонтом или всё время под ним. */
  polar: 'day' | 'night' | null;
}
const ms = (t: AstroTime | null) => (t ? t.date.getTime() : null);

/** Закат перед ночью и рассвет после неё; если момент дневной, то закат и рассвет ближайшие вокруг. */
export function sunTimes(utc: number, lat: number, lon: number): SunTimes {
  const o = makeObserver(lat, lon), t = time(utc);
  const up = altitude(apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon))) > -0.833;
  const find = (dir: 1 | -1, days: number) => ms(SearchRiseSet(Body.Sun, o, dir, t, days));
  // Ночью: закат ищем назад, рассвет вперёд. Днём: рассвет назад, закат вперёд.
  const set = find(-1, up ? 1.1 : -1.1), rise = find(1, up ? -1.1 : 1.1);
  if (set === null || rise === null) return { set, rise, polar: up ? 'day' : 'night' };
  return { set, rise, polar: null };
}

/** Тёмная часть ночи вокруг момента: Солнце ниже −10°. */
export function darkness(utc: number, lat: number, lon: number): { from: number; to: number } | null {
  const o = makeObserver(lat, lon);
  const alt = altitude(apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon)));
  const start = alt < -10 ? time(utc) : SearchAltitude(Body.Sun, o, -1, time(utc), 1.1, -10);
  if (!start) return null;
  const from = alt < -10 ? SearchAltitude(Body.Sun, o, -1, start, -1.1, -10) : start;
  const to = SearchAltitude(Body.Sun, o, 1, start, 1.1, -10);
  return from && to ? { from: from.date.getTime(), to: to.date.getTime() } : null;
}

/** Ближайший восход звезды после момента, или null, если она не восходит или не заходит. */
export function starRise(ra: number, dec: number, ly: number, utc: number, lat: number, lon: number): number | null {
  DefineStar(Body.Star1, ra / 15, dec, Math.max(1, ly));
  return ms(SearchRiseSet(Body.Star1, makeObserver(lat, lon), 1, time(utc), 1.1));
}

/** Середина ближайшей ночи нужна там, где важна только темнота. */
export const HALF_DAY = 12 * HOUR;
