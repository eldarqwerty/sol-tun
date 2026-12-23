import { create } from 'zustand';
import { angle, dot, type Vec3 } from '../astro/sky';
import { KAZAKH_BY_HIP } from '../content/kazakhNames';
import { engine } from '../gl/engine';

export interface Found { v: Vec3; body?: string; hip?: number; name?: string; ru?: string; kaz?: string; ly?: number }
export const useHover = create<{ found: Found | null; pinned: boolean }>(() => ({ found: null, pinned: false }));

let names: Record<string, { name: string; ru: string; ly?: number }> | null = null;
let loading: Promise<void> | null = null;
const load = () =>
  (loading ??= Promise.all([
    fetch(import.meta.env.BASE_URL + 'data/names.json').then((r) => r.json()).then((j) => { names = j; }),
    engine.loadHips(),
  ]).then(() => {}).catch(() => { loading = null; }));

/** Что под курсором или пальцем. Ищем среди звёзд с именами и планет. */
export async function probe(x: number, y: number, tap: boolean) {
  const st = useHover.getState();
  if (x < 0 || engine.spinning) { if (st.found && !st.pinned) useHover.setState({ found: null }); if (engine.dragging && st.found) useHover.setState({ found: null, pinned: false }); return; }
  if (!names) { await load(); if (!names) return; }
  const f = engine.frame, v = engine.under(x, y);
  const reach = ((tap ? 26 : 15) / (f.proj.S)) * 57.3;
  let best: Found | null = null, near = reach;
  const bodies: [string, Vec3, number][] = [['moon', f.bodies.moon, 0], ['sun', f.bodies.sun, 0], ...f.bodies.planets.map((p) => [p.id, p.v, p.mag] as [string, Vec3, number])];
  for (const [id, b, mag] of bodies) {
    const d = angle(v, b) - 0.6;
    if (id === 'sun' && f.cover > 0.5) continue;
    if (d < near && engine.where(b).alt > 0 && (id === 'moon' || id === 'sun' || mag <= Math.max(f.limit, -3))) {
      near = Math.max(0, d);
      best = { v: b, body: id, kaz: id === 'venus' ? 'Шолпан' : id === 'jupiter' ? 'Есекқырған' : undefined };
    }
  }
  if (!best && engine.hips) {
    const s = engine.stars, min = Math.cos((reach * Math.PI) / 180);
    let score = -1;
    for (let i = 0; i < engine.hips.length; i++) {
      const o = i * 5, mag = s[o + 3];
      if (mag > f.limit + 0.1) break;
      const n = names[engine.hips[i]];
      if (!n) continue;
      const c = dot(v, [s[o], s[o + 1], s[o + 2]]);
      if (c < min) continue;
      const q = 1 - Math.acos(Math.min(1, c)) / ((reach * Math.PI) / 180) + (6 - mag) * 0.05;
      if (q > score) {
        score = q;
        best = { v: [s[o], s[o + 1], s[o + 2]], hip: engine.hips[i], ...n, kaz: KAZAKH_BY_HIP[engine.hips[i]] };
      }
    }
    if (best && engine.where(best.v).alt < 0) best = null;
  }
  const now = useHover.getState().found;
  if (tap) useHover.setState({ found: best, pinned: !!best });
  else if ((now?.hip ?? now?.body) !== (best?.hip ?? best?.body)) useHover.setState({ found: best, pinned: false });
}
