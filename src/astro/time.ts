/** Местное время ↔ UTC через базу часовых поясов, которая есть в каждом браузере. */

export interface LocalTime { y: number; m: number; d: number; h: number; mi: number }

export interface Resolved {
  utc: number;
  /** Смещение в минутах, действовавшее в тот момент. */
  offset: number;
  /** Такого времени не было: часы перевели вперёд, мы сдвинули момент на величину перевода. */
  gap: boolean;
}

const MIN = 60000;
const cache = new Map<string, Intl.DateTimeFormat>();
const fmt = (tz: string) => {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' });
    cache.set(tz, f);
  }
  return f;
};

/** Смещение пояса от UTC в минутах на данный момент. До поясного времени бывает дробным. */
export function offsetAt(tz: string, utc: number): number {
  const name = fmt(tz).formatToParts(utc).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-−])(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?/.exec(name);
  if (!m) return 0;
  const v = +m[2] * 60 + +(m[3] ?? 0) + +(m[4] ?? 0) / 60;
  return m[1] === '+' ? v : -v;
}

const asUtc = (t: LocalTime) => {
  const d = new Date(0);
  d.setUTCFullYear(t.y, t.m - 1, t.d);
  d.setUTCHours(t.h, t.mi, 0, 0);
  return d.getTime();
};

/** Два прохода: первое смещение берём наугад, второе уже для правильного момента. */
export function localToUtc(t: LocalTime, tz: string): Resolved {
  const wall = asUtc(t);
  const before = offsetAt(tz, wall - 86400000);
  const first = offsetAt(tz, wall - before * MIN);
  const utc = wall - first * MIN;
  const off = offsetAt(tz, utc);
  if (off === first) {
    // Время, которое было дважды, понимаем как первое из двух.
    const early = wall - before * MIN;
    if (before !== first && offsetAt(tz, early) === before) return { utc: early, offset: before, gap: false };
    return { utc, offset: off, gap: false };
  }
  const second = wall - off * MIN;
  if (offsetAt(tz, second) === off) return { utc: second, offset: off, gap: false };
  // Ни одно смещение не подходит само себе: этого часа не было. Идём вперёд.
  const shifted = wall - Math.min(first, off) * MIN;
  return { utc: shifted, offset: offsetAt(tz, shifted), gap: true };
}

export function utcToLocal(utc: number, tz: string): LocalTime {
  const d = new Date(utc + offsetAt(tz, utc) * MIN);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}

export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const p2 = (n: number) => String(n).padStart(2, '0');
export const toIso = (t: LocalTime) => `${String(t.y).padStart(4, '0')}-${p2(t.m)}-${p2(t.d)}T${p2(t.h)}:${p2(t.mi)}`;

export const YEAR_MIN = 1900;
export const YEAR_MAX = 2100;

export function parseIso(s: string): LocalTime | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (y < YEAR_MIN || y > YEAR_MAX || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo) || h > 23 || mi > 59) return null;
  return { y, m: mo, d, h, mi };
}
