import { smooth } from '../astro/sky';

/** Сколько на слух дня, 0..1. Высота Солнца та, по которой красят небо: «Убрать Солнце» включает ночь. */
export const dayShare = (colorAlt: number) => smooth(-9, 1, colorAlt);
/** Ночь и день звучат вместе одинаково громко на любой середине перехода: сумма квадратов равна единице. */
export const blend = (day: number) => ({ day: Math.sin((day * Math.PI) / 2), night: Math.cos((day * Math.PI) / 2) });
/** Птицы и кузнечики: под снегом их нет, остаётся ветер. */
export const birds = (snow: number) => 1 - snow;
