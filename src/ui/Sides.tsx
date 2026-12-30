import { useEffect, useRef } from 'react';
import { azimuth, fromAltAz, wrap180 } from '../astro/sky';
import { project, unproject } from '../astro/project';
import { engine } from '../gl/engine';
import type { Frame } from '../gl/frame';
import { groundHeight } from '../gl/ground';
import { useSky, useT } from '../store/sky';
import { spread } from './sideLayout';

const KEYS = ['n', 'e', 's', 'w'] as const;
/** Отступ слова от линии земли и половина его поля для пальца. */
const DROP = 5, HALF = 22, PAD = 8;

/** Где сейчас стоят слова: имена звёзд обходят эти места. */
export let sideBoxes: [number, number, number, number][] = [];

/** Высота края земли на экране над точкой x. */
function edge(f: Frame, x: number): number {
  const front = azimuth(f.proj.F);
  let y = project(f.proj, fromAltAz(groundHeight(front), front)).y;
  for (let i = 0; i < 3; i++) {
    const az = azimuth(unproject(f.proj, x, y));
    y = project(f.proj, fromAltAz(groundHeight(az), az)).y;
  }
  return y;
}

/** Стороны света под линией земли. Едут вместе с поворотом, у края экрана ждут. Нажал и повернулся. */
export function Sides() {
  const t = useT();
  const { view, mode, panel, face } = useSky();
  const root = useRef<HTMLElement>(null);
  const on = view !== 'zenith' && mode === 'sky' && !panel;

  useEffect(() => {
    if (!on) return;
    const els = [...root.current!.children] as HTMLElement[];
    // На телефоне форма сама стоит под словами. Боком её текст спускается ниже линии земли: слова обходят его снизу.
    const form = document.querySelector('.form');
    let sizes: [number, number][] = [], pad = 12, solid: DOMRect[] = [];
    const measure = () => { pad = Math.max(12, parseFloat(getComputedStyle(root.current!).paddingLeft)) - PAD; sizes = els.map((e) => [e.offsetWidth, (e.firstElementChild as HTMLElement).offsetHeight]); solid = form ? [...form.querySelectorAll('[data-solid]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width) : []; engine.invalidate(); };
    measure();
    document.fonts?.ready.then(measure);
    addEventListener('resize', measure);
    const ro = new ResizeObserver(measure);
    if (form) ro.observe(form);
    const hand = els.map(() => 0), push = els.map(() => 0);
    let before = 0, front = -1;
    const off = engine.onFrame((f) => {
      const now = performance.now(), ease = before ? 1 - Math.exp(-Math.min(200, now - before) / 90) : 1;
      before = now;
      const look = azimuth(f.proj.F);
      const items = els.map((e, i) => {
        let rel = wrap180(i * 90 - look);
        // Сторона за спиной держится того края, за который ушла, пока другой не станет заметно ближе.
        if (hand[i] && Math.abs(rel) > 160 && Math.sign(rel) !== hand[i]) rel += hand[i] * 360;
        const side = Math.sign(rel) || 1;
        if (hand[i] && side !== hand[i] && Math.abs(rel) > 90) { e.animate([{ opacity: 0 }, { opacity: 1 }], 200); push[i] = NaN; }
        hand[i] = side;
        const p = project(f.proj, fromAltAz(groundHeight(i * 90), i * 90));
        return { rel, w: sizes[i][0], x: Math.abs(rel) < 100 ? p.x : side * 1e5 };
      });
      const at = spread(items, pad, f.width - pad);
      sideBoxes = [];
      items.forEach((s, i) => {
        const own = Math.min(f.width - pad - s.w / 2, Math.max(pad + s.w / 2, s.x)), want = at[i] - own;
        // Соседи раздвигают слово плавно, а за землёй оно едет точно.
        push[i] = Number.isNaN(push[i]) ? want : push[i] + (want - push[i]) * (engine.reduced ? 1 : ease);
        if (Math.abs(want - push[i]) > 0.5) engine.invalidate(); else push[i] = want;
        const x = own + push[i], half = s.w / 2 - PAD, h = sizes[i][1];
        let y = Math.max(edge(f, x - half), edge(f, x), edge(f, x + half)) + DROP + 14 * f.snow; // под снегом кромка белая: слова ниже неё
        if (!engine.portrait) for (const r of solid) if (x + half > r.left && x - half < r.right && y + h > r.top && y < r.bottom + 12) y = r.bottom + 12;
        els[i].style.transform = `translate3d(${(x - s.w / 2).toFixed(1)}px,${(y + h / 2 - HALF).toFixed(1)}px,0)`;
        sideBoxes.push([x - half, y, x + half, y + h]);
      });
      const near = Math.round(look / 90) % 4;
      if (near !== front) { front = near; els.forEach((e, i) => { if (i === near) e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current'); }); }
    });
    return () => { off(); ro.disconnect(); removeEventListener('resize', measure); sideBoxes = []; };
  }, [on, t]);

  return (
    <nav ref={root} className="sides" data-on={on || undefined} inert={!on} aria-label={t.turn.label}>
      {KEYS.map((k, i) => <button key={k} type="button" className="side" aria-label={t.turn[k]} onClick={() => face(i * 90)}><span>{t.compass[k]}</span></button>)}
    </nav>
  );
}
