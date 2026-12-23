import type { Vec3 } from './sky';
import { raDecToVec } from './sky';

export interface NearStar {
  hip: number;
  /** Расстояние в световых годах: 3261.56 / параллакс, Hipparcos (van Leeuwen 2007). */
  ly: number;
  ra: number;
  dec: number;
  ru: string;
  en: string;
}

/**
 * 40 звёзд, до которых свет идёт от 4 до 97 лет.
 * α Центавра: параллакс 747.17 mas (Kervella 2016), остальные из Hipparcos 2007.
 */
export const NEAR_STARS: NearStar[] = [
  { hip: 71683, ly: 4.4, ra: 219.902, dec: -60.834, ru: 'Альфа Центавра', en: 'Alpha Centauri' },
  { hip: 32349, ly: 8.6, ra: 101.287, dec: -16.716, ru: 'Сириус', en: 'Sirius' },
  { hip: 16537, ly: 10.5, ra: 53.233, dec: -9.458, ru: 'Ран', en: 'Ran' },
  { hip: 37279, ly: 11.5, ra: 114.825, dec: 5.225, ru: 'Процион', en: 'Procyon' },
  { hip: 8102, ly: 11.9, ra: 26.017, dec: -15.937, ru: 'Тау Кита', en: 'Tau Ceti' },
  { hip: 97649, ly: 16.7, ra: 297.696, dec: 8.868, ru: 'Альтаир', en: 'Altair' },
  { hip: 3821, ly: 19.4, ra: 12.276, dec: 57.815, ru: 'Ахирд', en: 'Achird' },
  { hip: 91262, ly: 25.0, ra: 279.235, dec: 38.784, ru: 'Вега', en: 'Vega' },
  { hip: 113368, ly: 25.1, ra: 344.413, dec: -29.622, ru: 'Фомальгаут', en: 'Fomalhaut' },
  { hip: 22449, ly: 26.3, ra: 72.46, dec: 6.961, ru: 'Табит', en: 'Tabit' },
  { hip: 86974, ly: 27.1, ra: 266.615, dec: 27.721, ru: 'Мю Геркулеса', en: 'Mu Herculis' },
  { hip: 17378, ly: 29.5, ra: 55.812, dec: -9.763, ru: 'Рана', en: 'Rana' },
  { hip: 37826, ly: 33.8, ra: 116.329, dec: 28.026, ru: 'Поллукс', en: 'Pollux' },
  { hip: 81693, ly: 35.0, ra: 250.322, dec: 31.603, ru: 'Дзета Геркулеса', en: 'Zeta Herculis' },
  { hip: 57632, ly: 35.9, ra: 177.265, dec: 14.572, ru: 'Денебола', en: 'Denebola' },
  { hip: 69673, ly: 36.7, ra: 213.915, dec: 19.182, ru: 'Арктур', en: 'Arcturus' },
  { hip: 107556, ly: 38.7, ra: 326.76, dec: -16.127, ru: 'Денеб Альгеди', en: 'Deneb Algedi' },
  { hip: 24608, ly: 42.8, ra: 79.172, dec: 45.998, ru: 'Капелла', en: 'Capella' },
  { hip: 116727, ly: 46.0, ra: 354.837, dec: 77.632, ru: 'Эррай', en: 'Errai' },
  { hip: 44127, ly: 47.3, ra: 134.802, dec: 48.042, ru: 'Талита', en: 'Talitha' },
  { hip: 86032, ly: 48.6, ra: 263.734, dec: 12.56, ru: 'Рас-Альхаге', en: 'Rasalhague' },
  { hip: 105199, ly: 49.0, ra: 319.645, dec: 62.586, ru: 'Альдерамин', en: 'Alderamin' },
  { hip: 36850, ly: 50.9, ra: 113.65, dec: 31.888, ru: 'Кастор', en: 'Castor' },
  { hip: 746, ly: 54.7, ra: 2.295, dec: 59.15, ru: 'Каф', en: 'Caph' },
  { hip: 54872, ly: 58.4, ra: 168.527, dec: 20.524, ru: 'Зосма', en: 'Zosma' },
  { hip: 8796, ly: 63.3, ra: 28.27, dec: 29.579, ru: 'Моталлах', en: 'Mothallah' },
  { hip: 9884, ly: 65.8, ra: 31.793, dec: 23.462, ru: 'Гамаль', en: 'Hamal' },
  { hip: 21421, ly: 66.6, ra: 68.98, dec: 16.509, ru: 'Альдебаран', en: 'Aldebaran' },
  { hip: 102488, ly: 72.7, ra: 311.553, dec: 33.97, ru: 'Альджанах', en: 'Aljanah' },
  { hip: 76267, ly: 75.0, ra: 233.672, dec: 26.715, ru: 'Альфекка', en: 'Alphecca' },
  { hip: 49669, ly: 79.3, ra: 152.093, dec: 11.967, ru: 'Регул', en: 'Regulus' },
  { hip: 53910, ly: 79.7, ra: 165.46, dec: 56.382, ru: 'Мерак', en: 'Merak' },
  { hip: 28360, ly: 81.1, ra: 89.882, dec: 44.947, ru: 'Менкалинан', en: 'Menkalinan' },
  { hip: 62956, ly: 82.6, ra: 193.507, dec: 55.96, ru: 'Алиот', en: 'Alioth' },
  { hip: 65378, ly: 85.8, ra: 200.981, dec: 54.925, ru: 'Мицар', en: 'Mizar' },
  { hip: 84012, ly: 88.4, ra: 257.595, dec: -15.725, ru: 'Сабик', en: 'Sabik' },
  { hip: 14576, ly: 89.9, ra: 47.042, dec: 40.956, ru: 'Алголь', en: 'Algol' },
  { hip: 80331, ly: 92.1, ra: 245.998, dec: 61.514, ru: 'Эта Дракона', en: 'Eta Draconis' },
  { hip: 3419, ly: 96.3, ra: 10.897, dec: -17.987, ru: 'Дифда', en: 'Diphda' },
  { hip: 677, ly: 97.0, ra: 2.097, dec: 29.09, ru: 'Альферац', en: 'Alpheratz' },
];

export const YEAR_MS = 365.25 * 86400000;

/** Полных лет света между моментом и «сейчас». */
export const yearsSince = (thenUtc: number, nowUtc: number) => (nowUtc - thenUtc) / YEAR_MS;

/** Поднимается ли звезда над горизонтом этого места хотя бы раз в сутки (с запасом 2°). */
export const everRises = (dec: number, lat: number) => 90 - Math.abs(lat - dec) > 2;

/**
 * Звезда, чей свет вышел сразу после той ночи: ближе всего к возрасту, но не больше.
 * Сначала ищем среди тех, что видны из этого места.
 */
export function findYourStar(years: number, lat: number): NearStar | null {
  if (years < 5 || years > 100) return null;
  const fit = NEAR_STARS.filter((s) => s.ly <= years).sort((a, b) => b.ly - a.ly);
  return fit.find((s) => everRises(s.dec, lat)) ?? fit[0] ?? null;
}

export const starVec = (s: { ra: number; dec: number }): Vec3 => raDecToVec(s.ra, s.dec);
