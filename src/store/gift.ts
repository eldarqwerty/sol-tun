import { cut } from '../lib/letters';

/** Подарок целиком лежит в ссылке: сервера нет, и слов никто, кроме друга, не увидит. */
export interface Gift {
  to: string; by: string; say: string;
  /** Это день рождения: от этого зависит, что сказать про звезду. */
  birth: boolean;
}
export const NAME_MAX = 30, SAY_MAX = 160;
export const EMPTY: Gift = { to: '', by: '', say: '', birth: true };

/** Управляющие знаки и знаки, которые переворачивают строку. */
const ODD = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export const name = (s: string) => cut(s.replace(/\s+/g, ' ').replace(ODD, ''), NAME_MAX);
export const words = (s: string) => cut(s.replace(/\r\n?/g, '\n').replace(ODD, '').replace(/\n{3,}/g, '\n\n'), SAY_MAX);
const clean = (g: Gift): Gift => ({ to: name(g.to).trim(), by: name(g.by).trim(), say: words(g.say).trim(), birth: g.birth });

export function pack(g: Gift): string {
  const c = clean(g), b = new TextEncoder().encode([c.birth ? '1' : '0', c.to, c.by, c.say].join('\n'));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** null, если это не подарок или ссылку испортили по дороге. */
export function unpack(s: string | null): Gift | null {
  if (!s || s.length > 6000 || !/^[\w-]+$/.test(s)) return null;
  try {
    const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const [birth, to, by, ...say] = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))).split('\n');
    if ((birth !== '0' && birth !== '1') || to === undefined || by === undefined || !say.length) return null;
    return clean({ to, by, say: say.join('\n'), birth: birth === '1' });
  } catch { return null; }
}
