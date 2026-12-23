/**
 * Собирает компактные данные для браузера.
 * Запуск: npm run data. Сеть не нужна: всё лежит в node_modules и scripts/sources.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'scripts/sources');
const out = join(root, 'public/data');
mkdirSync(out, { recursive: true });

const DEG = Math.PI / 180;
const celestial = (f: string) =>
  JSON.parse(readFileSync(join(root, 'node_modules/d3-celestial/data', f), 'utf8'));
const save = (name: string, data: string | Buffer) => {
  writeFileSync(join(out, name), data);
  console.log(name.padEnd(16), (statSync(join(out, name)).size / 1024).toFixed(1), 'КБ');
};
const r = (n: number, d: number) => Number(n.toFixed(d));
const vec = (ra: number, dec: number) => [
  Math.cos(dec * DEG) * Math.cos(ra * DEG),
  Math.cos(dec * DEG) * Math.sin(ra * DEG),
  Math.sin(dec * DEG),
];

/* Звёзды: от ярких к слабым, чтобы предел по величине был просто числом вершин. */
type StarF = { id: number; properties: { mag: number; bv: string }; geometry: { coordinates: [number, number] } };
const stars: StarF[] = celestial('stars.6.json').features.sort(
  (a: StarF, b: StarF) => a.properties.mag - b.properties.mag,
);
const bin = new Float32Array(stars.length * 5);
const hips = new Uint32Array(stars.length);
stars.forEach((s, i) => {
  const [x, y, z] = vec(...s.geometry.coordinates);
  const bv = parseFloat(s.properties.bv);
  bin.set([x, y, z, s.properties.mag, Number.isFinite(bv) ? bv : 0.6], i * 5);
  hips[i] = s.id;
});
save('stars.bin', Buffer.from(bin.buffer));
save('hip.bin', Buffer.from(hips.buffer));
console.log('  звёзд:', stars.length);

/* Имена и расстояния. */
const plx = new Map(
  readFileSync(join(src, 'hipparcos2007.csv'), 'utf8').trim().split('\n').slice(1)
    .map((l) => l.split(',').map(Number))
    .map(([hip, p, e]) => [hip, [p, e]] as const),
);
const starnames = celestial('starnames.json') as Record<string, { name?: string; ru?: string }>;
/** Имена, которых нет в базе по-русски, или где там стоит редкая калька. */
const fixRu: Record<number, string> = { 81693: 'Дзета Геркулеса', 86032: 'Рас-Альхаге', 74785: 'Зубен-эль-Шемали' };
const fixName: Record<number, string> = { 81693: 'Zeta Herculis' };
const figure = [11767, 85822, 82080, 77055, 79822, 75097, 72607, 67301, 65378, 62956, 59774, 58001, 53910, 54061, 17702, 26311, 32349, 91262, 24608];
const yourStarIds = [...readFileSync(join(root, 'src/astro/yourStar.ts'), 'utf8').matchAll(/hip: (\d+)/g)].map((m) => +m[1]);
const names: Record<string, { name: string; ru: string; ly?: number }> = {};
const lyOf = (hip: number) => {
  const p = plx.get(hip);
  if (!p || p[1] / p[0] > 0.2) return undefined; // расстояние известно слишком грубо
  const ly = 3261.56 / p[0];
  return ly < 100 ? r(ly, 1) : ly < 1000 ? Math.round(ly / 10) * 10 : Math.round(ly / 100) * 100;
};
let bright = 0;
for (const s of stars) {
  const n = starnames[s.id];
  if (!n?.name) continue;
  if (bright++ < 60 || figure.includes(s.id) || yourStarIds.includes(s.id)) {
    const name = fixName[s.id] ?? n.name;
    names[s.id] = { name, ru: fixRu[s.id] ?? n.ru ?? name, ly: lyOf(s.id) };
  }
}
save('names.json', JSON.stringify(names));
console.log('  имён:', Object.keys(names).length);

/* Линии созвездий, 2 знака. */
const lines = celestial('constellations.lines.json').features.map(
  (f: { id: string; geometry: { coordinates: number[][][] } }) => [
    f.id, f.geometry.coordinates.map((l) => l.map(([ra, dec]) => [r(ra, 2), r(dec, 2)])),
  ],
);
save('lines.json', JSON.stringify(Object.fromEntries(lines)));

/* Вшитые в код: 50 самых ярких и звёзды фигур. */
const seed = stars.slice(0, 50).flatMap((s) => {
  const [x, y, z] = vec(...s.geometry.coordinates);
  return [r(x, 5), r(y, 5), r(z, 5), s.properties.mag, r(parseFloat(s.properties.bv) || 0, 2)];
});
const byHip = new Map(stars.map((s) => [s.id, s]));
const fig = Object.fromEntries(figure.map((h) => {
  const s = byHip.get(h);
  if (!s) throw new Error(`Нет звезды HIP ${h}`);
  return [h, s.geometry.coordinates];
}));
writeFileSync(join(root, 'src/content/starSeeds.ts'),
  `// Создано scripts/build-data.ts, руками не править.\n` +
  `/** 50 самых ярких звёзд: x, y, z, величина, B−V. */\nexport const SEED_STARS: number[] = ${JSON.stringify(seed)};\n` +
  `/** Звёзды фигур: HIP → [RA, Dec] в градусах, J2000. */\nexport const FIGURE_STARS: Record<number, [number, number]> = ${JSON.stringify(fig)};\n`);

/*
 * Млечный Путь. Каждая граница полигона обходит небо кругом, поэтому заливаем не по строкам,
 * а по меридианам: идём от северного полюса (он заведомо снаружи) и меняем «снаружи/внутри»
 * на каждом пересечении. Разрыва на ±180° при этом нет вообще.
 */
const W = 2048, H = 1024;
const sum = new Float32Array(W * H);
const weights = [0.2, 0.2, 0.2, 0.2, 0.2];
const sigmas = [22, 15, 11, 9, 7];
celestial('mw.json').features.forEach((f: { geometry: { coordinates: number[][][][] } }, li: number) => {
  const cross: number[][] = Array.from({ length: W }, () => []);
  for (const poly of f.geometry.coordinates) for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i], [x1r, y1] = ring[(i + 1) % ring.length];
      let dx = x1r - x0;
      if (dx > 180) dx -= 360; if (dx < -180) dx += 360;
      if (!dx) continue;
      // столбцы с центрами в ra = (c + .5) * 360 / W − 180
      const a = ((x0 + 180) / 360) * W - 0.5, b = a + (dx / 360) * W;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      for (let c = Math.ceil(lo); c < hi; c++) {
        cross[((c % W) + W) % W].push(y0 + ((c - a) / (b - a)) * (y1 - y0));
      }
    }
  }
  const layer = new Float32Array(W * H);
  let odd = 0;
  cross.forEach((ys, c) => {
    ys.sort((p, q) => q - p);
    if (ys.length % 2) odd++;
    for (let k = 0; k + 1 < ys.length; k += 2) {
      const top = ((90 - ys[k]) / 180) * H, bot = ((90 - ys[k + 1]) / 180) * H;
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, bot); y++) {
        layer[y * W + c] += Math.min(1, Math.min(y + 1, bot) - Math.max(y, top));
      }
    }
  });
  if (odd) console.warn(`  слой ${li + 1}: ${odd} столбцов с нечётным числом пересечений`);
  blur(layer, sigmas[li]);
  for (let i = 0; i < sum.length; i++) sum[i] += layer[i] * weights[li];
});

/** Размытие Гаусса на сфере: по RA ядро шире у полюсов, край склеен с краем. */
function blur(a: Float32Array, s: number) {
  const tmp = new Float32Array(a.length);
  const kernel = (sig: number) => {
    const n = Math.ceil(sig * 2.6), k = new Float32Array(n * 2 + 1);
    let t = 0;
    for (let i = -n; i <= n; i++) t += k[i + n] = Math.exp(-(i * i) / (2 * sig * sig));
    return { n, k: k.map((v) => v / t) };
  };
  for (let y = 0; y < H; y++) {
    const { n, k } = kernel(Math.min(60, s / Math.max(0.12, Math.cos((90 - ((y + 0.5) / H) * 180) * DEG))));
    let any = false;
    for (let x = 0; x < W && !any; x++) any = a[y * W + x] > 0;
    if (!any) continue;
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (let i = -n; i <= n; i++) v += a[y * W + ((x + i + W) % W)] * k[i + n];
      tmp[y * W + x] = v;
    }
  }
  const { n, k } = kernel(s);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (let i = -n; i <= n; i++) v += tmp[Math.min(H - 1, Math.max(0, y + i)) * W + x] * k[i + n];
    a[y * W + x] = v;
  }
}
const px = Buffer.from(Uint8Array.from(sum, (v) => Math.round(Math.min(1, v) * 255)));
const webp = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 62, effort: 6 }).toBuffer();
save('milkyway.webp', webp);

/* Города. */
type City = { cityId: number; name: string; country: string; adminCode: string; population: number; loc: { coordinates: [number, number] } };
const all: City[] = require('all-the-cities');
const ru: Record<string, string> = JSON.parse(readFileSync(join(src, 'city-names-ru.json'), 'utf8'));
const adminName = new Map(readFileSync(join(src, 'admin1-geonames.txt'), 'utf8').split('\n').map((l) => l.split('\t')).map((a) => [a[0], a[1]]));
const kz = readFileSync(join(src, 'cities-kz.tsv'), 'utf8').trim().split('\n').map((l) => {
  const [match, kk, rus, en, alt] = l.split('\t');
  return { match, kk, ru: rus, en, alt: alt ? alt.split('|') : [] };
});
const picked = all
  .filter((c) => c.population >= 15000 || (c.country === 'KZ' && c.population >= 1000))
  .sort((a, b) => b.population - a.population);
// В базе 3.1.0 Сатпаева нет, добавляем сами (координаты GeoNames).
picked.push({ cityId: -1, name: 'Satpayev', country: 'KZ', adminCode: '12', population: 69916, loc: { coordinates: [67.53, 47.9] } });
picked.sort((a, b) => b.population - a.population);
const admins: string[] = [], adminIx = new Map<string, number>();
const kzOut: (typeof kz[number] & { lat: number; lon: number; pop: number })[] = [];
const rows = picked.map((c) => {
  const key = `${c.country}.${c.adminCode}`;
  if (!adminIx.has(key)) { adminIx.set(key, admins.length); admins.push(adminName.get(key) ?? ''); }
  const [lon, lat] = c.loc.coordinates;
  if (c.country === 'KZ') {
    const k = kz.find((q) => q.match === c.name);
    if (k && !kzOut.some((q) => q.match === k.match)) kzOut.push({ ...k, lat: r(lat, 3), lon: r(lon, 3), pop: c.population });
  }
  const row: (string | number)[] = [c.name, c.country, adminIx.get(key)!, r(lat, 3), r(lon, 3)];
  const rn = ru[c.cityId];
  if (rn && rn !== c.name) row.push(rn);
  return row;
});
for (const k of kz) if (!kzOut.some((q) => q.match === k.match)) console.warn('  нет в базе:', k.match);
save('cities.json', JSON.stringify({ admins, rows }));
save('cities-kz.json', JSON.stringify(kzOut));
console.log('  городов:', rows.length, 'из них казахстанских с тремя именами:', kzOut.length);
