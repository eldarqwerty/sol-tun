import { useEffect, useRef } from 'react';
import { altitude, apply, fromAltAz, type Vec3 } from '../astro/sky';
import { project } from '../astro/project';
import { figVec, HORSE_BOWL, ROBBERS_LINE, ROPE, SKY_NAMES } from '../content/kazakhNames';
import { number } from '../content';
import { engine } from '../gl/engine';
import type { Frame } from '../gl/frame';
import { named, useSky, useT } from '../store/sky';
import { useHover } from './hover';
import { sideBoxes } from './Sides';
import { measureText } from './textBoxes';

const MAX = 6;
const FIGURES = [ROPE, HORSE_BOWL, ROBBERS_LINE].map((l) => l.map(figVec));
type Box = [number, number, number, number];
const hit = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

const compassAt = (f: Frame, i: number) => project(f.proj, fromAltAz(7.5, i * 90));
const compassBoxes = (f: Frame): Box[] => [0, 1, 2, 3].map((i) => { const p = compassAt(f, i); return [p.x - 32, p.y - 12, p.x + 32, p.y + 12]; });

/** Имена на небе. Положение меняет движок каждый кадр, React только создаёт подписи. */
export function Labels() {
  const root = useRef<HTMLDivElement>(null);
  const lang = useSky((s) => s.lang);
  const mode = useSky((s) => s.mode);

  useEffect(() => {
    const els = SKY_NAMES.map((n) => root.current!.querySelector<HTMLElement>(`[data-name=${n.id}]`)!);
    let sizes = els.map((e) => [e.offsetWidth, e.offsetHeight]);
    const measure = () => { sizes = els.map((e) => [e.offsetWidth, e.offsetHeight]); engine.invalidate(); };
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    const shown = els.map(() => false);
    const pick = els.map(() => 0), place = els.map(() => [0, 0]);
    let busy: Box[] = [], busyAt = 0, before = 0;

    const off = engine.onFrame((f) => {
      const now = performance.now(), ease = 1 - Math.exp(-Math.min(200, now - before) / 110);
      before = now;
      measureText(now);
      if (now - busyAt > 400) {
        // Места, занятые текстом интерфейса.
        busyAt = now;
        busy = [...document.querySelectorAll('[data-solid]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - 8, r.top - 8, r.right + 8, r.bottom + 8]);
      }
      const { reveal, mode: m } = useSky.getState();
      const boxes: Box[] = f.proj.F[2] > 0.97 ? compassBoxes(f) : [...sideBoxes];
      let count = 0;
      // Точки на линиях фигур: сюда имена не кладём.
      const dots: [number, number, boolean][] = [];
      if (f.lat > 0 && reveal >= 2) for (const line of FIGURES) {
        const gang = line === FIGURES[2];
        const q = line.map((v) => project(f.proj, apply(f.M, v)));
        for (let j = 0; j + 1 < q.length; j++) for (let e = 0; e <= 4; e++) dots.push([q[j].x + (q[j + 1].x - q[j].x) * e / 4, q[j].y + (q[j + 1].y - q[j].y) * e / 4, gang]);
      }
      if (m === 'chase' && f.lat > 0) {
        // Аркан от кола к лошадям тоже занят.
        const a = project(f.proj, apply(f.M, FIGURES[0][0])), b = project(f.proj, apply(f.M, FIGURES[1][3]));
        for (let e = 0.15; e < 1; e += 0.15) dots.push([a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, false]);
      }
      // Рисунки погони шире линий: держимся от них дальше.
      const wide = m === 'chase' ? Math.max(16, f.proj.S * 0.05) : 6;
      SKY_NAMES.forEach((n, i) => {
        const around = n.id === 'pole' ? 6 : wide;
        const [w, h] = sizes[i];
        const v = n.body ? f.bodies.planets.find((p) => p.id === n.body)!.v : n.v!;
        const at = apply(f.M, v), p = project(f.proj, at);
        const c = project(f.proj, f.pole), dx = p.x - c.x, dy = p.y - c.y, l = Math.hypot(dx, dy) || 1;
        const ux = dx / l, uy = dy / l, k = f.proj.S / 518;
        // Несколько мест вокруг фигуры: берём первое, где имя не ложится на линии.
        const spots: [number, number][] = n.id === 'pole'
          ? [[-w / 2, -h - 14], [16, -h - 4], [-w - 16, -h / 2], [16, -h / 2], [-w / 2, 16]]
          : n.out
            ? [
              [ux * (n.out * k + 18) - w / 2 + (ux * w) / 2, uy * (n.out * k + 18) - h / 2 + (uy * h) / 2],
              [-w / 2, n.out * k + 22], [-w - n.out * k - 26, -h / 2], [n.out * k + 26, -h / 2], [-w * 0.8, n.out * k + 24], [-w / 2, -h - n.out * k - 22], [-w * 0.8, -h - n.out * k - 22],
              [-w * 0.2, n.out * k + 22], [-w * 0.2, -h - n.out * k - 22], [n.out * k + 26, n.out * k * 0.6], [-w - n.out * k - 26, n.out * k * 0.6],
              // На узком экране над фигурой уже стоит имя кола: встаём строкой выше.
              ...[0.4, 0.5, 0.6].map((q): [number, number] => [-w * q, -2.5 * h - n.out! * k - 20]),
            ]
            : [[14, -h / 2 - 2], [-w - 14, -h / 2 - 2], [-w / 2, 14], [-w / 2, -h - 14]];
        const free = (o: [number, number]) => {
          const b: Box = [p.x + o[0], p.y + o[1], p.x + o[0] + w, p.y + o[1] + h];
          if (n.out) {
            // Имя должно быть ближе к своей фигуре, чем к чужой.
            const gap = [Infinity, Infinity];
            for (const [x, y, gang] of dots) { const g = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])), i = +(gang === (n.id === 'robbers')); gap[i] = Math.min(gap[i], g); }
            if (gap[0] < gap[1] * 1.05) return false;
          }
          return b[0] > 8 && b[2] < f.width - 8 && b[1] > 8 && b[3] < f.height - 40 && !boxes.some((q) => hit(q, b)) && !busy.some((q) => hit(q, b))
            && !dots.some((d) => d[0] > b[0] - around && d[0] < b[2] + around && d[1] > b[1] - around && d[1] < b[3] + around);
        };
        let fits = true;
        if (!spots[pick[i]] || !free(spots[pick[i]])) { const q = spots.findIndex(free); fits = q >= 0; pick[i] = Math.max(0, q); }
        const to = spots[pick[i]], o = place[i];
        // Место сменилось: имя переезжает, а не прыгает.
        const g = shown[i] ? ease : 1;
        o[0] += (to[0] - o[0]) * g; o[1] += (to[1] - o[1]) * g;
        if (shown[i] && Math.abs(to[0] - o[0]) + Math.abs(to[1] - o[1]) > 0.6) engine.invalidate();
        const x = p.x + o[0], y = p.y + o[1];
        const step = n.id === 'pole' ? 1 : n.id === 'horses' ? 2 : n.id === 'robbers' ? 3 : 4;
        const lim = n.id === 'milky' ? (f.milky > 0.3 ? 9 : -9) : n.body ? Math.max(f.limit, f.colorAlt < -4 ? -3 : -9) : f.limit;
        const inside = x > 8 && x + w < f.width - 8 && y > 8 && y + h < f.height - 40;
        const box: Box = [x, y, x + w, y + h];
        let ok = reveal >= step && p.visible && altitude(at) > (n.big ? 5 : 7) && n.mag < lim - 0.4 && inside && count < MAX && f.proj.S * f.zoom > 60
          && !engine.spinning && Math.abs(f.blur) < 26 && !(n.big && n.id !== 'pole' && f.lat < 0) && !(m === 'chase' && (!n.big || (!fits && n.id !== 'pole')));
        if (ok) ok = !boxes.some((b) => hit(b, box)) && !busy.some((b) => hit(b, box));
        // Вокруг имени воздух: два имени рядом не должны читаться как одно.
        if (ok) { boxes.push([x - 14, y - 2, x + w + 14, y + h + 2]); count++; }
        if (ok !== shown[i]) { shown[i] = ok; els[i].toggleAttribute('data-on', ok); if (ok) named.forEach((say) => say(n.id)); }
        if (ok || shown[i] || els[i].style.opacity !== '0') els[i].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      });
    });
    return () => { off(); window.removeEventListener('resize', measure); };
  }, [lang]);

  return (
    <div ref={root} className="labels" aria-hidden="true" data-mode={mode}>
      {SKY_NAMES.map((n) => (
        <div key={n.id} data-name={n.id} className={`name${n.big ? ' name-big' : ''}`}>
          <span className="name-kz" lang="kk">{n.name}</span>
          {(lang !== 'kk' || n.id === 'venus' || n.id === 'jupiter' || n.id === 'sirius' || n.id === 'pleiades') && <span className="name-sub">{n.sub[lang]}</span>}
        </div>
      ))}
      <Compass />
      <HoverTag />
    </div>
  );
}

/** Лёжа подписываем стороны: восток слева, и это правильно. */
function Compass() {
  const view = useSky((s) => s.view);
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = [...root.current!.children] as HTMLElement[];
    return engine.onFrame((f) => {
      const up = f.proj.F[2] > 0.97;
      root.current!.toggleAttribute('data-on', up && view === 'zenith');
      if (!up) return;
      els.forEach((e, i) => {
        const p = compassAt(f, i);
        e.style.transform = `translate(-50%,-50%) translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
      });
    });
  }, [view]);
  return (
    <div ref={root} className="compass">
      {(['n', 'e', 's', 'w'] as const).map((k) => <span key={k}>{t.compass[k]}</span>)}
    </div>
  );
}

function HoverTag() {
  const { found } = useHover();
  const lang = useSky((s) => s.lang);
  const t = useT();
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!found) return;
    return engine.onFrame((f) => {
      const live: Vec3 = found.body === 'moon' ? f.bodies.moon : found.body === 'sun' ? f.bodies.sun : found.body ? f.bodies.planets.find((p) => p.id === found.body)!.v : found.v;
      const p = engine.where(live), e = el.current;
      if (!e) return;
      const w = e.offsetWidth, left = p.x + 20 + w > f.width - 8;
      e.style.transform = `translate3d(${(left ? p.x - w - 16 : p.x + 16).toFixed(1)}px,${(p.y - 14).toFixed(1)}px,0)`;
      e.style.visibility = p.alt > 0 ? 'visible' : 'hidden';
    });
  }, [found]);
  if (!found) return null;
  const own = found.body ? (found.body === 'moon' ? t.star.moon : found.body === 'sun' ? t.star.sun : t.planets[found.body as 'venus']) : lang === 'en' ? found.name! : found.ru!;
  const dist = found.ly ? (found.ly >= 100 ? t.star.lyFar(number(found.ly, lang)) : t.star.ly(number(found.ly, lang))) : found.body && !['moon', 'sun'].includes(found.body) ? t.star.planet : '';
  return (
    <div ref={el} className="hover-tag">
      <b>{own}</b>
      {found.kaz && found.kaz !== own && <span lang="kk">{found.kaz}</span>}
      {dist && <span>{dist}</span>}
    </div>
  );
}
