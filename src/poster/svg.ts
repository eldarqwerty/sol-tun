import { parse, type Font } from 'opentype.js';
import type { Scene } from './scene';

const PARTS = ['cyrillic', 'cyrillic-ext', 'latin', 'latin-ext'];
const cache = new Map<number, Promise<Font[]>>();
const load = (wt: number) => {
  if (!cache.has(wt)) {
    const p = Promise.all(PARTS.map(async (n) => parse(await (await fetch(`${import.meta.env.BASE_URL}fonts/${n}-${wt}.ttf`)).arrayBuffer())));
    p.catch(() => cache.delete(wt));
    cache.set(wt, p);
  }
  return cache.get(wt)!;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Текст кривыми. Чего нет в шрифте, например эмодзи, остаётся текстом. */
function outline(fonts: Font[], s: string, x: number, y: number, size: number, align: string, widthOf: (s: string) => number) {
  const runs: { f: Font | null; s: string }[] = [];
  for (const c of new Intl.Segmenter().segment(s)) {
    const ch = c.segment, f = fonts.find((q) => [...ch].every((u) => q.charToGlyphIndex(u) > 0)) ?? null, last = runs[runs.length - 1];
    if (last && (last.f === f || (ch === ' ' && last.f))) last.s += ch; else runs.push({ f, s: ch });
  }
  const wide = (r: (typeof runs)[number]) => (r.f ? r.f.getAdvanceWidth(r.s, size) : widthOf(r.s));
  let at = align === 'right' ? x - runs.reduce((a, r) => a + wide(r), 0) : x, d = '', rest = '';
  for (const r of runs) {
    if (r.f) d += r.f.getPath(r.s, at, y, size).toPathData(2);
    else rest += `<text x="${at.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}">${esc(r.s)}</text>`;
    at += wide(r);
  }
  return { d, rest };
}

/** Тот же плакат в SVG для типографии. Размер листа А3. */
export async function toSvg(sc: Scene, title: string, measure: (s: string, size: number, wt: number) => number): Promise<string> {
  const fonts = { 300: await load(300), 500: await load(500) };
  let body = '';
  for (const p of sc.prims) {
    const a = p.a !== undefined && p.a < 1 ? ` opacity="${p.a}"` : '';
    if (p.k === 'path') {
      body += `<path d="${p.d}" fill="${p.fill ?? 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.w ?? 1}"` : ''}${p.m ? ` transform="${p.m}"` : ''}${a}/>\n`;
    } else if (p.k === 'dots') {
      let d = '';
      for (let i = 0; i < p.p.length; i += 3) { const r = p.p[i + 2].toFixed(2); d += `M${(p.p[i] - p.p[i + 2]).toFixed(1)},${p.p[i + 1].toFixed(1)}a${r},${r} 0 1 0 ${(2 * +r).toFixed(2)},0a${r},${r} 0 1 0 ${(-2 * +r).toFixed(2)},0`; }
      body += `<path d="${d}" fill="${p.fill}"${a}/>\n`;
    } else {
      const { d, rest } = outline(fonts[p.wt], p.s, p.x, p.y, p.size, p.align ?? 'left', (s) => measure(s, p.size, p.wt));
      if (p.halo) body += `<path d="${d}" fill="none" stroke="${p.halo}" stroke-width="5"/>\n`;
      if (d) body += `<path d="${d}" fill="${p.fill}"${a}/>\n`;
      if (rest) body += `<g fill="${p.fill}" font-family="sans-serif">${rest}</g>\n`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="${((297 * sc.h) / sc.w).toFixed(2)}mm" viewBox="0 0 ${sc.w} ${sc.h}" stroke-linecap="round" stroke-linejoin="round">\n<title>${esc(title)}</title>\n<rect width="100%" height="100%" fill="${sc.sheet}"/>\n${body}</svg>\n`;
}
