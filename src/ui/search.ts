/** Поиск города: любой язык, любой регистр, одна опечатка прощается. */
export interface CityRow { name: string; ru?: string; kk?: string; country: string; admin: string; lat: number; lon: number }
export interface Index { keys: string[][]; rows: CityRow[] }

const KZ: Record<string, string> = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и', ё: 'е', й: 'и', ъ: '', ь: '' };
const LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ы: 'y', э: 'e', ю: 'yu', я: 'ya',
};
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/й/g, 'и').replace(/[\u0300-\u036f]/g, '')
  .replace(/[әғқңөұүһіёйъь]/g, (c) => KZ[c]).replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ı/g, 'i')
  .replace(/[^\p{L}\p{N}]/gu, '');
const latin = (s: string) => s.replace(/[а-я]/g, (c) => LAT[c] ?? c);

/** Отличаются не больше чем на одну букву: замена, пропуск, лишняя или две соседние местами. */
export function within1(a: string, b: string): boolean {
  if (a === b) return true;
  const d = a.length - b.length;
  if (Math.abs(d) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (d === 0) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return d > 0 ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function rank(q: string, k: string): number {
  if (k === q) return 0;
  if (k.startsWith(q)) return 1;
  if (q.length < 3) return 9;
  if (within1(q, k)) return 2;
  if (q.length >= 4) {
    // Опечатка в начале ещё недописанного слова.
    if ([-1, 0, 1].some((n) => q.length + n <= k.length && within1(q, k.slice(0, q.length + n)))) return 3;
    if (k.includes(q)) return 4;
  }
  return 9;
}

const FIRST = ['Astana', 'Almaty', 'Zhezkazgan', 'Shymkent', 'Karaganda'];
export function find(ix: Index, query: string, max = 8): CityRow[] {
  const q = fold(query);
  if (!q) {
    // Пока ничего не введено: сначала главные города, потом остальной Казахстан.
    const order = (r: CityRow) => { const i = FIRST.indexOf(r.name); return i < 0 ? FIRST.length : i; };
    return ix.rows.filter((r) => r.kk).sort((a, b) => order(a) - order(b)).slice(0, max);
  }
  const l = latin(q), scored: [number, number][] = [];
  for (let i = 0; i < ix.keys.length; i++) {
    let best = 9;
    for (const k of ix.keys[i]) {
      best = Math.min(best, rank(q, k), l !== q ? rank(l, k) + 0.5 : 9);
      if (!best) break;
    }
    if (best < 9) scored.push([best, i]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max).map(([, i]) => ix.rows[i]);
}

type RawKz = { match: string; kk: string; ru: string; en: string; alt: string[]; lat: number; lon: number };
export function buildIndex(raw: { admins: string[]; rows: (string | number)[][] }, kz: RawKz[]): Index {
  const byPlace = new Map(kz.map((k) => [`${k.lat},${k.lon}`, k]));
  const rows: CityRow[] = [], keys: string[][] = [];
  for (const r of raw.rows) {
    const [name, country, admin, lat, lon, ru] = r as [string, string, number, number, number, string | undefined];
    const k = country === 'KZ' ? byPlace.get(`${lat},${lon}`) : undefined;
    rows.push(k ? { name: k.en, ru: k.ru, kk: k.kk, country, admin: raw.admins[admin], lat, lon } : { name, ru, country, admin: raw.admins[admin], lat, lon });
    keys.push((k ? [k.ru, k.kk, k.en, name, ...k.alt] : ru ? [name, ru] : [name]).map(fold));
  }
  return { rows, keys };
}

let cached: Promise<Index> | null = null;
export const loadCities = () =>
  (cached ??= (async () => {
    const base = import.meta.env.BASE_URL + 'data/';
    const [a, b] = await Promise.all(['cities.json', 'cities-kz.json'].map(async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(f); return r.json(); }));
    return buildIndex(a, b);
  })().catch((e) => { cached = null; throw e; }));

/** Области Казахстана по-русски и по-казахски: в базе они только латиницей. */
export const KZ_REGIONS: Record<string, [string, string]> = {
  // Города республиканского значения: подпись повторила бы имя.
  Astana: ['Астана', 'Астана'], Almaty: ['Алматы', 'Алматы'], Shymkent: ['Шымкент', 'Шымкент'],
  'West Kazakhstan': ['Западно-Казахстанская область', 'Батыс Қазақстан облысы'], Mangystau: ['Мангистауская область', 'Маңғыстау облысы'],
  'Atyrau Oblisi': ['Атырауская область', 'Атырау облысы'], Aktobe: ['Актюбинская область', 'Ақтөбе облысы'], 'East Kazakhstan': ['Восточно-Казахстанская область', 'Шығыс Қазақстан облысы'],
  Aqmola: ['Акмолинская область', 'Ақмола облысы'], 'North Kazakhstan': ['Северо-Казахстанская область', 'Солтүстік Қазақстан облысы'], 'Pavlodar Region': ['Павлодарская область', 'Павлодар облысы'],
  Kyzylorda: ['Кызылординская область', 'Қызылорда облысы'], Kostanay: ['Костанайская область', 'Қостанай облысы'], Karaganda: ['Карагандинская область', 'Қарағанды облысы'],
  Zhambyl: ['Жамбылская область', 'Жамбыл облысы'], Turkistan: ['Туркестанская область', 'Түркістан облысы'], 'Almaty Region': ['Алматинская область', 'Алматы облысы'],
  'Abai Region': ['область Абай', 'Абай облысы'], 'Zhetysu Region': ['область Жетысу', 'Жетісу облысы'], 'Ulytau Region': ['область Улытау', 'Ұлытау облысы'],
};
