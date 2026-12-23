import { create } from 'zustand';
import { localToUtc, parseIso, toIso, utcToLocal, type LocalTime } from '../astro/time';
import { bodyVec } from '../astro/bodies';
import { altitude, apply, azimuth, horizonMatrix } from '../astro/sky';
import { CONTENT, LANGS, type Lang } from '../content';
import type { Tense } from '../content/ru';
import { engine, type ViewName } from '../gl/engine';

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
export type Mode = 'sky' | 'chase' | 'poster' | 'about';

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
  panel: Panel;
  mode: Mode;
  view: ViewName;
  /** Сколько имён уже проявилось: кол, лошади, разбойники, остальные. */
  reveal: number;
  sunRemoved: boolean;
  trail: number;
  touched: boolean;
  birthday: boolean;
  /** Сейчас на экране день: от этого зависят подпись и кнопка. */
  daylight: boolean;
  /** Полный рендер на WebGL2; без него нет следов. */
  full: boolean;
  set: (p: Partial<State>) => void;
  setLang: (l: Lang) => void;
  edit: (p: Partial<Moment>) => void;
  show: () => void;
  setView: (v: ViewName) => void;
  toggleSun: () => void;
}

export const resolve = (m: Moment): Shown => {
  const r = localToUtc(m.local, m.place.tz);
  return { ...m, utc: r.utc, gap: r.gap };
};
export const placeName = (p: Place, lang: Lang) => p.names?.[lang] ?? p.name;
export const sameMoment = (a: Moment, b: Moment) =>
  toIso(a.local) === toIso(b.local) && a.place.lat === b.place.lat && a.place.lon === b.place.lon;
export const tenseOf = (utc: number): Tense => {
  const d = utc - Date.now();
  return Math.abs(d) < 45 * 60000 ? 'now' : d < 0 ? 'past' : 'future';
};
export const homeView = (p: Place): ViewName => (p.lat < 0 ? 'south' : 'north');

const today = (): Moment => {
  const l = utcToLocal(Date.now(), ZHEZKAZGAN.tz);
  return { place: ZHEZKAZGAN, local: { ...l, h: 23, mi: 0 }, approx: false };
};

const guessLang = (): Lang => {
  try {
    const s = localStorage.getItem('lang') as Lang | null;
    if (s && LANGS.includes(s)) return s;
  } catch { /* хранилище закрыто */ }
  const n = navigator.language.slice(0, 2);
  return n === 'kk' ? 'kk' : n === 'ru' || ['uk', 'be', 'ky', 'uz', 'tg'].includes(n) ? 'ru' : n === 'en' ? 'en' : 'ru';
};

const first = resolve(today());

export const useSky = create<State>((set, get) => ({
  lang: guessLang(),
  draft: first,
  shown: first,
  started: false,
  panel: null,
  mode: 'sky',
  view: 'north',
  reveal: 0,
  sunRemoved: false,
  trail: 0,
  touched: false,
  birthday: false,
  daylight: false,
  full: true,
  set,
  setLang: (lang) => {
    try { localStorage.setItem('lang', lang); } catch { /* хранилище закрыто */ }
    set({ lang });
  },
  edit: (p) => set({ draft: { ...get().draft, ...p } }),
  show: () => {
    const shown = resolve(get().draft);
    set({ shown, draft: shown, started: true, panel: null, reveal: 0, sunRemoved: false, birthday: false });
    writeHash(shown, get().view);
    engine.setCover(false);
    aim(shown, get().view);
    engine.spinTo(shown.utc, shown.place.lat, shown.place.lon, revealNames);
  },
  setView: (view) => {
    const before = get().view;
    if (view === before && !facingSun) return;
    set({ view });
    facingSun = false;
    engine.setView(view);
    if (get().started) writeHash(get().shown, view);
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
        if (facingSun) { facingSun = false; engine.setView(s.view); }
        window.setTimeout(revealNames, engine.reduced ? 0 : 1300);
      }, engine.reduced ? 1200 : 3400);
    } else {
      const { lat, lon } = get().shown.place;
      if (sunAt(engine.utc, lat, lon).alt > -1 && get().view !== 'zenith') faceSun(engine.utc, lat, lon);
    }
  },
}));

let sunTimer = 0;
let revealTimer = 0;
/** Смотрим на Солнце, а не на север. */
let facingSun = false;
export const isFacingSun = () => facingSun;

const sunAt = (utc: number, lat: number, lon: number) => {
  const h = apply(horizonMatrix(utc, lat, lon), bodyVec('sun', utc, lat, lon));
  return { alt: altitude(h), az: azimuth(h) };
};
function faceSun(utc: number, lat: number, lon: number) {
  const s = sunAt(utc, lat, lon);
  facingSun = true;
  // Солнце держим справа от текста.
  engine.lookAt((w, h) => engine.gaze(s.az - (w < h * 0.85 ? 0 : 42), Math.max(36, s.alt - 30), w, h));
}
/** Вернуть обычный взгляд после фактов или погони. */
export function restoreView() {
  const s = useSky.getState(), { lat, lon } = s.shown.place;
  if (facingSun && !s.sunRemoved) faceSun(s.shown.utc, lat, lon); else { facingSun = false; engine.setView(s.view); }
}
/** Куда смотреть на новом месте: днём на Солнце, ночью на полюс. */
function aim(s: Shown, view: ViewName) {
  const { lat, lon } = s.place;
  if (view === 'zenith') return;
  const home = homeView(s.place);
  useSky.setState({ view: home });
  if (sunAt(s.utc, lat, lon).alt > -0.8) faceSun(s.utc, lat, lon);
  else if (facingSun || engine.view !== home) { facingSun = false; engine.setView(home); }
}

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

export const hashOf = (s: Shown, view: ViewName) =>
  `#d=${toIso(s.local)}&at=${+s.place.lat.toFixed(3)},${+s.place.lon.toFixed(3)}` +
  (s.place.bare ? '' : `&n=${encodeURIComponent(s.place.name)}`) + `&v=${view}` + (s.approx ? '&t=approx' : '');
export const writeHash = (s: Shown, view: ViewName) => history.replaceState(null, '', hashOf(s, view));

export async function tzAt(lat: number, lon: number): Promise<string> {
  if (Math.abs(lat - ZHEZKAZGAN.lat) < 0.01 && Math.abs(lon - ZHEZKAZGAN.lon) < 0.01) return ZHEZKAZGAN.tz;
  const { default: lookup } = await import('@photostructure/tz-lookup');
  return lookup(lat, lon);
}

export async function readHash(hash: string): Promise<{ moment: Moment; view: ViewName } | null> {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const local = parseIso(q.get('d') ?? ''), at = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(q.get('at') ?? '');
  if (!local || !at) return null;
  const lat = +at[1], lon = +at[2];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const name = (q.get('n') ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), v = q.get('v');
  const place: Place = { lat, lon, tz: await tzAt(lat, lon), name: name || coordText(lat, lon), bare: !name };
  if (tzEqualsHome(lat, lon)) place.names = ZHEZKAZGAN.names;
  const view: ViewName = v === 'zenith' ? 'zenith' : homeView(place);
  return { moment: { place, local, approx: q.get('t') === 'approx' }, view };
}
const tzEqualsHome = (lat: number, lon: number) => Math.abs(lat - ZHEZKAZGAN.lat) < 0.01 && Math.abs(lon - ZHEZKAZGAN.lon) < 0.01;
export const coordText = (lat: number, lon: number) => `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

/** Старт: ссылка или сегодняшний вечер. */
export async function boot() {
  const link = location.hash ? await readHash(location.hash) : null;
  if (link) {
    const shown = resolve(link.moment);
    useSky.setState({ shown, draft: shown, view: link.view, started: true, reveal: 0, sunRemoved: false });
    engine.lat = shown.place.lat; engine.lon = shown.place.lon;
    engine.setView(link.view, true);
    engine.setTime(shown.utc);
    if (link.view !== 'zenith') aim(shown, link.view);
  } else {
    const s = useSky.getState().shown;
    engine.lat = s.place.lat; engine.lon = s.place.lon;
    engine.setTime(s.utc);
  }
  window.setTimeout(revealNames, engine.reduced ? 200 : 1500);
}

engine.onFrame((f) => {
  const day = f.sunAlt > -0.8;
  if (day !== useSky.getState().daylight) useSky.setState({ daylight: day });
  if (!day && useSky.getState().sunRemoved && !engine.running) { useSky.setState({ sunRemoved: false }); engine.stop('cover'); engine.cover = 0; }
});

export const useT = () => CONTENT[useSky((s) => s.lang)];
