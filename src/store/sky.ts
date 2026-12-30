import { create } from 'zustand';
import { localToUtc, parseIso, toIso, utcToLocal, type LocalTime } from '../astro/time';
import { bodyVec } from '../astro/bodies';
import { altitude, apply, azimuth, horizonMatrix, wrap180 } from '../astro/sky';
import { CONTENT, LANGS, type Lang } from '../content';
import type { Tense } from '../content/ru';
import { wrap360 } from '../astro/project';
import { engine, type ViewName } from '../gl/engine';
import { EMPTY, unpack, type Gift } from './gift';

export interface Place {
  lat: number; lon: number; tz: string;
  name: string;
  names?: Record<Lang, string>;
  /** Введены координаты: имени у места нет. */
  bare?: boolean;
}
export interface Moment { place: Place; local: LocalTime; approx: boolean }
export interface Shown extends Moment { utc: number; gap: boolean }
export type Panel = null | 'date' | 'time' | 'city';
/** gift: собираем подарок, open: открываем чужой. */
export type Mode = 'sky' | 'chase' | 'poster' | 'about' | 'gift' | 'open';

export const ZHEZKAZGAN: Place = {
  lat: 47.783, lon: 67.767, tz: 'Asia/Qyzylorda', name: 'Жезказган',
  names: { ru: 'Жезказган', kk: 'Жезқазған', en: 'Zhezkazgan' },
};

interface State {
  lang: Lang;
  draft: Moment;
  shown: Shown;
  /** Человек уже нажимал «Показать ту ночь» или пришёл по ссылке. */
  started: boolean;
  /** Первый визит без ссылки: 'ask' вопрос на экране, 'born' дата рождения выбрана, но ночь ещё не показана. */
  ask: null | 'ask' | 'born';
  panel: Panel;
  mode: Mode;
  view: ViewName;
  /** Куда человек повернулся сам, целые градусы. null: обычный взгляд, ночью на полюс, днём на Солнце. */
  az: number | null;
  /** Сколько имён уже проявилось: кол, лошади, разбойники, остальные. */
  reveal: number;
  sunRemoved: boolean;
  trail: number;
  touched: boolean;
  birthday: boolean;
  /** Показана настоящая минута, а не выбранная. */
  live: boolean;
  /** Подарок, который открывают, и смотрит ли его сам даритель. */
  gift: Gift | null;
  preview: boolean;
  /** Что уже написано в форме подарка. */
  draftGift: Gift;
  /** Дату выбирают для подарка: покажем ночь и вернёмся к форме. */
  giving: boolean;
  /** Сейчас на экране день: от этого зависят подпись и кнопка. */
  daylight: boolean;
  /** Полный рендер на WebGL2; без него нет следов. */
  full: boolean;
  set: (p: Partial<State>) => void;
  setLang: (l: Lang) => void;
  edit: (p: Partial<Moment>) => void;
  show: () => void;
  /** Небо этой минуты. quiet: только вернуть небо, вопрос на первом экране остаётся. */
  showNow: (quiet?: boolean) => void;
  /** Лечь на траву или встать. */
  setView: (v: ViewName) => void;
  /** Повернуться лицом к азимуту. */
  face: (az: number) => void;
  toggleSun: () => void;
}

export const resolve = (m: Moment): Shown => {
  const r = localToUtc(m.local, m.place.tz);
  return { ...m, utc: r.utc, gap: r.gap };
};
export const placeName = (p: Place, lang: Lang) => p.names?.[lang] ?? p.name;
export const sameMoment = (a: Moment, b: Moment) =>
  toIso(a.local) === toIso(b.local) && a.place.lat === b.place.lat && a.place.lon === b.place.lon;
export const sameDay = (a: LocalTime, b: LocalTime) => a.y === b.y && a.m === b.m && a.d === b.d;
export const tenseOf = (utc: number): Tense => {
  const d = utc - Date.now();
  return Math.abs(d) < 45 * 60000 ? 'now' : d < 0 ? 'past' : 'future';
};
export const homeView = (p: Place): ViewName => (p.lat < 0 ? 'south' : 'north');

const present = (place: Place): Shown => resolve({ place, local: utcToLocal(Date.now(), place.tz), approx: false });

const guessLang = (): Lang => {
  try {
    const s = localStorage.getItem('lang') as Lang | null;
    if (s && LANGS.includes(s)) return s;
  } catch { /* хранилище закрыто */ }
  const n = navigator.language.slice(0, 2);
  return n === 'kk' ? 'kk' : n === 'ru' || ['uk', 'be', 'ky', 'uz', 'tg'].includes(n) ? 'ru' : n === 'en' ? 'en' : 'ru';
};

const first = present(ZHEZKAZGAN);

export const useSky = create<State>((set, get) => ({
  lang: guessLang(),
  draft: first,
  shown: first,
  started: false,
  ask: null,
  panel: null,
  mode: 'sky',
  view: 'north',
  az: null,
  reveal: 0,
  sunRemoved: false,
  trail: 0,
  touched: false,
  birthday: false,
  live: true,
  gift: null,
  preview: false,
  draftGift: EMPTY,
  giving: false,
  daylight: false,
  full: true,
  set,
  setLang: (lang) => {
    try { localStorage.setItem('lang', lang); } catch { /* хранилище закрыто */ }
    set({ lang });
  },
  edit: (p) => set({ draft: { ...get().draft, ...p } }),
  show: () => {
    const shown = resolve(get().draft), { ask, birthday, shown: old, giving } = get();
    // Ночь рождения остаётся ею, пока не сменили день: время и город можно уточнять.
    const born = !giving && (ask === 'born' || (birthday && sameDay(old.local, shown.local)));
    set({ shown, draft: shown, started: true, ask: null, panel: null, reveal: 0, sunRemoved: false, birthday: born, live: false });
    engine.setCover(false);
    aim(shown, get().view);
    writeHash(shown, get().view, null);
    engine.spinTo(shown.utc, shown.place.lat, shown.place.lon, () => {
      revealNames();
      // Дать взглянуть на ночь и вернуться к подарку.
      if (giving) window.setTimeout(() => { const s = get(); if (s.giving && s.mode === 'sky' && !s.panel && s.shown === shown) set({ mode: 'gift', giving: false }); }, 1600);
    });
  },
  showNow: (quiet) => {
    if (quiet && get().ask) { engine.turnTo(Date.now(), 1100, () => engine.goLive()); return; }
    const { shown: old, view, live, ask, sunRemoved } = get(), shown = present(old.place);
    const gap = Math.abs(engine.utc - shown.utc), far = gap > 26 * 3600000;
    set({ shown, draft: shown, started: true, ask: null, panel: null, sunRemoved: false, birthday: false, live: true, giving: false, ...(far && { reveal: 0 }) });
    if (sunRemoved) engine.setCover(false);
    // С первого экрана уходим на то же самое небо: ни поворота, ни прыжка.
    if (live && ask && engine.live) { writeHash(shown, view, get().az); return; }
    if (get().az === null || far) aim(shown, view);
    writeHash(shown, view, get().az);
    engine.turnTo(shown.utc, 1100, () => { engine.goLive(); if (far) revealNames(); });
  },
  setView: (view) => {
    if (view === get().view) return;
    set({ view });
    look();
    if (get().started) writeHash(get().shown, view, get().az);
  },
  face: (to) => {
    const { shown, mode } = get();
    if (mode !== 'sky') return;
    const az = chosen(to, shown);
    sun = null;
    set({ az });
    // Чем дальше поворот, тем он дольше: от 900 до 1200 мс.
    const arc = Math.abs(wrap180((az ?? engine.homeAz) - engine.heading));
    engine.face(az, engine.reduced ? 0 : 900 + (300 * arc) / 180);
  },
  toggleSun: () => {
    const on = !get().sunRemoved;
    set({ sunRemoved: on });
    engine.setCover(on);
    clearTimeout(sunTimer);
    if (on) {
      // Дать насмотреться, как проступают звёзды, и только потом повернуться к колу.
      set({ reveal: 0 });
      sunTimer = window.setTimeout(() => {
        const s = get();
        if (!s.sunRemoved || s.mode !== 'sky') return;
        if (sun) { sun = null; if (s.view !== 'zenith') engine.setView(s.view); }
        window.setTimeout(revealNames, engine.reduced ? 0 : 1300);
      }, engine.reduced ? 1200 : 3400);
    } else {
      const { lat, lon } = get().shown.place;
      const s = sunAt(engine.utc, lat, lon);
      // Кто повернулся сам, того к Солнцу не разворачиваем.
      if (s.alt > -1 && get().az === null) { sun = s; if (get().view !== 'zenith') look(); }
    }
  },
}));

let sunTimer = 0;
let revealTimer = 0;
/** Солнце, к которому мы стоим лицом. null: смотрим на полюс или туда, куда человек повернулся сам. */
let sun: { alt: number; az: number } | null = null;

const sunAt = (utc: number, lat: number, lon: number) => {
  const h = apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon));
  return { alt: altitude(h), az: azimuth(h) };
};
export const dayAt = (s: Shown) => sunAt(s.utc, s.place.lat, s.place.lon).alt > -0.8;
/** Взгляд туда, где человек его оставил: лёжа, к Солнцу, на выбранный азимут или на полюс. */
function look() {
  const { view } = useSky.getState(), s = sun;
  if (view === 'zenith' || !s) { engine.setView(view); return; }
  engine.view = view;
  beside(s.az, s.alt);
}
/** Светило держим справа от текста. */
export const beside = (az: number, alt: number) => engine.lookAt((w, h) => engine.gaze(az - (w < h * 0.85 ? 0 : 42), Math.max(36, alt - 30), w, h));
/** Вернуть взгляд после фактов, плаката или погони. */
export function restoreView() {
  const s = useSky.getState();
  if (s.sunRemoved) sun = null;
  look();
  if (s.live && Math.abs(engine.utc - Date.now()) < 5 * 60000) engine.goLive();
}
/** Куда смотреть в новую ночь: днём на Солнце, ночью на полюс. Прежний поворот забываем. */
function aim(s: Shown, view: ViewName) {
  const { lat, lon } = s.place, home = homeView(s.place), still = engine.atHome && engine.view === home;
  sun = dayAt(s) ? sunAt(s.utc, lat, lon) : null;
  engine.look = null;
  useSky.setState({ az: null });
  if (view === 'zenith') return;
  useSky.setState({ view: home });
  if (sun || !still) look();
}
/** Выбранный азимут целыми градусами. null, если это и есть обычный взгляд. */
export function chosen(az: number, s: Shown): number | null {
  const a = Math.round(wrap360(az)) % 360, home = homeView(s.place) === 'south' ? 180 : 0;
  return !dayAt(s) && (a === home || a === engine.usualAz(s.place.lat)) ? null : a;
}

/** Кому сказать, что имя только что проступило на небе. */
export const named = new Set<(id: string) => void>();

let hashTimer = 0;
engine.onTurn((done) => {
  // Повернулся сам: Солнце больше не ведёт взгляд.
  sun = null;
  if (!done) return;
  useSky.setState({ az: engine.look && chosen(engine.look.az, useSky.getState().shown) });
  // Адрес пишем после остановки и не чаще, чем разрешает браузер.
  clearTimeout(hashTimer);
  hashTimer = window.setTimeout(() => { const s = useSky.getState(); if (s.started) writeHash(s.shown, s.view, s.az); }, 250);
});

/** Имена проступают по одному: кол, лошади, разбойники, остальные. */
export function revealNames() {
  clearTimeout(revealTimer);
  const step = () => {
    const r = useSky.getState().reveal;
    if (r >= 4) return;
    useSky.setState({ reveal: r + 1 });
    revealTimer = window.setTimeout(step, r === 0 ? 700 : 850);
  };
  step();
}

/* ——— адрес после # ——— */

export const hashOf = (s: Shown, view: ViewName, az: number | null = null) =>
  `#d=${toIso(s.local)}&at=${+s.place.lat.toFixed(3)},${+s.place.lon.toFixed(3)}` +
  (s.place.bare ? '' : `&n=${encodeURIComponent(s.place.name)}`) + `&v=${view}` + (az === null ? '' : `&az=${az}`) + (s.approx ? '&t=approx' : '');
export const writeHash = (s: Shown, view: ViewName, az: number | null) => history.replaceState(null, '', hashOf(s, view, az));
/** Азимут из ссылки: целое число от 0 до 359, иначе его как будто нет. */
export const parseAz = (s: string | null) => (s !== null && /^\d{1,3}$/.test(s) && +s < 360 ? +s : null);

export async function tzAt(lat: number, lon: number): Promise<string> {
  if (Math.abs(lat - ZHEZKAZGAN.lat) < 0.01 && Math.abs(lon - ZHEZKAZGAN.lon) < 0.01) return ZHEZKAZGAN.tz;
  const { default: lookup } = await import('@photostructure/tz-lookup');
  return lookup(lat, lon);
}

export async function readHash(hash: string): Promise<{ moment: Moment; view: ViewName; az: number | null; gift: Gift | null } | null> {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const local = parseIso(q.get('d') ?? ''), at = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q.get('at') ?? '');
  if (!local || !at) return null;
  const lat = +at[1], lon = +at[2];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const name = (q.get('n') ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), v = q.get('v');
  const place: Place = { lat, lon, tz: await tzAt(lat, lon), name: name || coordText(lat, lon), bare: !name };
  if (tzEqualsHome(lat, lon)) place.names = ZHEZKAZGAN.names;
  const view: ViewName = v === 'zenith' ? 'zenith' : homeView(place);
  return { moment: { place, local, approx: q.get('t') === 'approx' }, view, az: parseAz(q.get('az')), gift: unpack(q.get('g')) };
}
const tzEqualsHome = (lat: number, lon: number) => Math.abs(lat - ZHEZKAZGAN.lat) < 0.01 && Math.abs(lon - ZHEZKAZGAN.lon) < 0.01;
export const coordText = (lat: number, lon: number) => `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

/** Открыть подарок. Начинаем с неба этой минуты над тем же местом, та ночь придёт по нажатию. */
export function unwrap(moment: Moment, gift: Gift, preview = false) {
  const shown = resolve(moment);
  clearTimeout(revealTimer); clearTimeout(sunTimer);
  sun = null;
  engine.look = null;
  engine.setCover(false);
  engine.lat = shown.place.lat; engine.lon = shown.place.lon;
  useSky.setState({ shown, draft: shown, gift, preview, mode: 'open', view: homeView(shown.place), az: null, started: true, ask: null, panel: null, reveal: 0, sunRemoved: false, live: false, giving: false, birthday: preview ? useSky.getState().birthday : gift.birth });
  engine.setView(homeView(shown.place), true);
  engine.goLive();
}
/** Подарок открыт: остаться под этим небом, подарить своё или вернуться к форме. */
export function endGift(to: 'stay' | 'give' | 'back') {
  const { shown } = useSky.getState();
  useSky.setState({ gift: null, preview: false, mode: to === 'back' ? 'gift' : 'sky' });
  aim(shown, homeView(shown.place));
  // Днём Солнце уже убрано: оставляем друга под теми же звёздами.
  if (to !== 'back' && dayAt(shown)) {
    sun = null;
    engine.setView(homeView(shown.place));
    useSky.setState({ sunRemoved: true });
  } else engine.setCover(false);
  engine.setTime(shown.utc);
  revealNames();
  writeHash(shown, homeView(shown.place), null);
  if (to === 'give') startGift();
}
/** Выбрать дату для подарка. keep: уточняем уже выбранную ночь, час не трогаем. */
export function startGift(keep = false) {
  const { shown } = useSky.getState();
  scrollTo(0, 0);
  useSky.setState({ mode: 'sky', giving: true, panel: 'date', draft: keep ? shown : { ...shown, approx: false, local: { ...shown.local, h: 23, mi: 0 } } });
}

/** Старт: ссылка или небо этой минуты. */
export async function boot() {
  const link = location.hash ? await readHash(location.hash) : null;
  if (link?.gift) {
    unwrap(link.moment, link.gift);
    return;
  }
  if (link) {
    const shown = resolve(link.moment), az = link.az === null ? null : chosen(link.az, shown);
    useSky.setState({ shown, draft: shown, view: link.view, az, started: true, reveal: 0, sunRemoved: false, live: false });
    engine.lat = shown.place.lat; engine.lon = shown.place.lon;
    if (az === null) aim(shown, link.view); else engine.look = { az, alt: 36 };
    if (!sun || link.view === 'zenith') engine.setView(link.view, true);
    engine.setTime(shown.utc);
  } else {
    const s = useSky.getState().shown;
    useSky.setState({ ask: 'ask' });
    engine.lat = s.place.lat; engine.lon = s.place.lon;
    aim(s, 'north');
    engine.goLive();
  }
  window.setTimeout(revealNames, engine.reduced ? 200 : 1500);
}

engine.onFrame((f) => {
  // Пока небо идёт по настоящим часам, минута в предложении идёт вместе с ним.
  const s = useSky.getState();
  if (engine.live && s.live && s.mode === 'sky' && !s.panel && f.utc - s.shown.utc >= 60000 && sameMoment(s.draft, s.shown)) {
    const shown = present(s.shown.place);
    useSky.setState({ shown, draft: shown });
    if (s.started) writeHash(shown, s.view, s.az);
  }
  const day = f.sunAlt > -0.8;
  if (day !== useSky.getState().daylight) useSky.setState({ daylight: day });
  if (!day && useSky.getState().sunRemoved && !engine.running) { useSky.setState({ sunRemoved: false }); engine.stop('cover'); engine.cover = 0; }
});

export const useT = () => CONTENT[useSky((s) => s.lang)];
