import { mix, smooth } from '../astro/sky';

const DAY = 86400000;
/** Самое тёплое время на севере: около 20 июля. На юге это январь. */
const PEAK = 201;

/** Какой сейчас сезон для сверчков: 0 молчат, 1 разгар. Широта решает, сколько длится тепло. */
export function warmth(utc: number, lat: number): number {
  const d = (utc - Date.UTC(new Date(utc).getUTCFullYear(), 0, 1)) / DAY + 1;
  const heat = Math.cos(((d - PEAK) / 365.25) * 2 * Math.PI) * (lat < 0 ? -1 : 1), a = Math.abs(lat);
  // До 20° тепло весь год, на 48° с середины мая по конец сентября, за 62° сверчков нет.
  const from = a < 20 ? -1.4 : a < 45 ? mix(-1.4, 0.25, (a - 20) / 25) : mix(0.25, 1, Math.min(1, (a - 45) / 17));
  return smooth(from, from + 0.35, heat);
}

/** Насколько слышны сверчки, 0..1. Днём их нет, начинают они в сумерках. */
export const crickets = (utc: number, lat: number, sunAlt: number) => warmth(utc, lat) * (1 - smooth(-8, -2, sunAlt));
