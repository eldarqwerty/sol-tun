import { ru } from './ru';
import { kk } from './kk';
import { en } from './en';
import type { LocalTime } from '../astro/time';

export type Lang = 'ru' | 'kk' | 'en';
export type Content = typeof ru;
export const CONTENT: Record<Lang, Content> = { ru, kk, en };
export const LANGS: Lang[] = ['ru', 'kk', 'en'];
/** Chrome поставляется без казахской локали: тогда числа и страны берём по-русски, а месяцы держим свои. */
const hasKk = Intl.DateTimeFormat.supportedLocalesOf('kk-KZ').length > 0;
export const LOCALE: Record<Lang, string> = { ru: 'ru-RU', kk: hasKk ? 'kk-KZ' : 'ru-RU', en: 'en-GB' };
const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

const asDate = (t: LocalTime) => {
  const d = new Date(0);
  d.setUTCFullYear(t.y, t.m - 1, t.d);
  return d;
};
/** «23 декабря 2026»: без хвоста «г.». */
export const dateWords = (t: LocalTime, lang: Lang) =>
  lang === 'kk' ? `${t.y} ж. ${dayMonth(t, lang)}` : new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(asDate(t)).replace(/\s*г\.?$/, '');
export const dayMonth = (t: LocalTime, lang: Lang) =>
  lang === 'kk' ? `${t.d} ${KK_MONTHS[t.m - 1]}` : new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(asDate(t));
export const monthNames = (lang: Lang) =>
  lang === 'kk' ? KK_MONTHS : Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, i, 5))));
export const clock = (t: LocalTime) => `${String(t.h).padStart(2, '0')}:${String(t.mi).padStart(2, '0')}`;
export const number = (v: number, lang: Lang, digits = 1) => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: digits }).format(v);
