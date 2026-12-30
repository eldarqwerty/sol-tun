import { mix, smooth } from './sky';

const DAY = 86400000;
const yearDay = (utc: number) => (utc - Date.UTC(new Date(utc).getUTCFullYear(), 0, 1)) / DAY + 1;

/** Лежит ли снег: 0 нет, 1 вся степь белая. Решают дата и широта, настоящей погоды сайт не знает. */
export function snowCover(utc: number, lat: number): number {
  // Самый холод на севере около 25 января, на юге около 25 июля.
  const cold = Math.cos(((yearDay(utc) - 25) / 365.25) * 2 * Math.PI) * (lat < 0 ? -1 : 1), a = Math.abs(lat);
  // До 32° снега нет, на 48° он с конца ноября до середины марта, за 70° почти до лета.
  const from = a < 45 ? mix(1.05, 0.45, Math.min(1, Math.max(0, (a - 30) / 15))) : mix(0.45, -0.3, Math.min(1, (a - 45) / 25));
  return smooth(from, from + 0.2, cold);
}

/** Ёлка у юрты: с 15 декабря по 14 января. */
export function newYear(utc: number): number {
  const d = new Date(utc), m = d.getUTCMonth(), day = d.getUTCDate();
  return (m === 11 && day >= 15) || (m === 0 && day <= 14) ? 1 : 0;
}
