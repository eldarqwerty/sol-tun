import { FIGURE_STARS } from './starSeeds';
import { norm, raDecToVec, type Vec3 } from '../astro/sky';
import type { Lang } from './index';

/** Номера HIP звёзд, из которых сложены фигуры. */
export const ROPE = [11767, 85822, 82080, 77055];
export const HORSE_BOWL = [77055, 79822, 75097, 72607, 77055];
export const ROBBERS_LINE = [67301, 65378, 62956, 59774, 58001, 53910, 54061, 59774];
export const ROBBERS = [54061, 53910, 58001, 59774, 62956, 65378, 67301];
/** Две крайние звезды ковша: какая из них Ақбозат, а какая Көкбозат, источники говорят по-разному. */
export const HORSES = [72607, 75097];

export const figVec = (hip: number): Vec3 => raDecToVec(...FIGURE_STARS[hip]);
const mean = (ids: number[]): Vec3 => {
  const v = ids.map(figVec);
  return norm([0, 1, 2].map((i) => v.reduce((a, b) => a + b[i], 0)) as Vec3);
};

export interface SkyName {
  id: string;
  name: string;
  sub: Record<Lang, string>;
  /** Точка на небе J2000; у планет её каждый раз считает движок. */
  v?: Vec3;
  body?: 'venus' | 'jupiter';
  mag: number;
  big?: boolean;
  /** В какую сторону от полюса отодвинуть подпись, в пикселях. */
  out?: number;
  hip?: number[];
}

export const SKY_NAMES: SkyName[] = [
  { id: 'pole', name: 'Темірқазық', sub: { ru: 'железный кол', kk: 'темір қазық', en: 'the iron stake' }, v: figVec(11767), mag: 2, big: true, hip: [11767] },
  { id: 'horses', name: 'Ақбозат, Көкбозат', sub: { ru: 'две лошади', kk: 'екі ат', en: 'two horses' }, v: mean(HORSES), mag: 2.2, big: true, out: 34, hip: HORSES },
  { id: 'robbers', name: 'Жетіқарақшы', sub: { ru: 'семь разбойников', kk: 'жеті қарақшы', en: 'seven robbers' }, v: mean(ROBBERS), mag: 2.4, big: true, out: 92, hip: ROBBERS },
  { id: 'venus', name: 'Шолпан', sub: { ru: 'Венера', kk: 'Венера', en: 'Venus' }, body: 'venus', mag: -4 },
  { id: 'jupiter', name: 'Есекқырған', sub: { ru: 'Юпитер', kk: 'Юпитер', en: 'Jupiter' }, body: 'jupiter', mag: -2 },
  { id: 'sirius', name: 'Сүмбіле', sub: { ru: 'Сириус', kk: 'Сириус', en: 'Sirius' }, v: figVec(32349), mag: -1.4, hip: [32349] },
  { id: 'pleiades', name: 'Үркер', sub: { ru: 'Плеяды', kk: 'Плеядалар', en: 'the Pleiades' }, v: figVec(17702), mag: 2.8, hip: [17702] },
  { id: 'orion', name: 'Үшарқар, Таразы', sub: { ru: 'пояс Ориона', kk: 'Орион белдеуі', en: "Orion's Belt" }, v: figVec(26311), mag: 1.7, hip: [26311] },
  // Точка в Кассиопее и Лебеде: где полоса выше, там и подпись.
  { id: 'milky', name: 'Құс жолы', sub: { ru: 'птичья дорога, Млечный Путь', kk: 'Құс жолы галактикасы', en: 'the birds’ road, the Milky Way' }, v: raDecToVec(305, 42), mag: 5.6 },
];

export const KAZAKH_BY_HIP: Record<number, string> = Object.fromEntries([
  [11767, 'Темірқазық'], [32349, 'Сүмбіле'], [17702, 'Үркер'], [26311, 'Үшарқар, Таразы'],
  ...ROBBERS.map((h) => [h, 'Жетіқарақшы']),
  ...HORSES.map((h) => [h, 'Ақбозат, Көкбозат']),
]);
