import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
import { darkness } from '../astro/bodies';
import { HOUR } from '../astro/sky';
import { HORSE, RIDER } from '../content/drawings';
import { HORSES, ROBBERS } from '../content/kazakhNames';
import { engine } from '../gl/engine';
import { restoreView, useSky, useT } from '../store/sky';
import { layout, matrix, pieces } from './chaseFigures';

gsap.registerPlugin(MorphSVGPlugin);

const NIGHT = 40000;

/** Погоня: вся ночь за сорок секунд. Линии превращаются в лошадей и всадников. */
export function Chase() {
  const t = useT();
  const { shown, set } = useSky();
  const svg = useRef<SVGSVGElement>(null);
  const line = useRef<gsap.core.Timeline | null>(null);
  const span = useRef({ from: 0, to: 0 });
  const leaving = useRef(false);
  const [step, setStep] = useState(-1);
  const [over, setOver] = useState(false);
  const still = engine.reduced;

  const play = () => {
    setOver(false);
    const { from, to } = span.current;
    if (still) { setStep(0); engine.turnTo(from + (to - from) / 8, 0); return; }
    engine.turnTo(from, 1200, () => engine.run(to, NIGHT, () => setOver(true)));
  };

  useEffect(() => {
    engine.paused.add('chase');
    const { lat, lon } = shown.place, away = !engine.atHome;
    // Погоня идёт вокруг кола. Куда человек смотрел до неё, помнит store.
    if (away) engine.lookAt((w, h) => engine.gaze(engine.homeAz, 36, w, h));
    const dark = darkness(engine.utc, lat, lon);
    // В белые ночи темноты нет: небо гасим сами и берём ту же ночь по времени.
    const mid = shown.utc;
    span.current = dark && dark.to - dark.from > 2 * HOUR ? dark : { from: mid - 4 * HOUR, to: mid + 4 * HOUR };
    if (!dark || dark.to - dark.from <= 2 * HOUR || engine.frame.sunAlt > -10) engine.setDark(true);

    const paths = [...svg.current!.querySelectorAll<SVGPathElement>('[data-art]')];
    const ropes = [...svg.current!.querySelectorAll<SVGPathElement>('[data-rope]')];
    const f0 = engine.frame, start = pieces(f0.proj, f0.M, f0.pole);
    [...start.horses, ...start.gang].forEach((d, i) => paths[i].setAttribute('d', d));
    const tl = gsap.timeline();
    line.current = tl;
    // Лошади появляются со своей строкой, разбойники со своей.
    if (still) paths.forEach((p, i) => p.setAttribute('d', i < 2 ? HORSE : RIDER));
    else {
      paths.forEach((p, i) => tl.to(p, { duration: 1.3, ease: 'power3.inOut', morphSVG: { shape: i < 2 ? HORSE : RIDER, type: 'rotational' }, attr: { 'fill-opacity': 1 } }, i < 2 ? 1.2 + i * 0.12 : 2.0 + (i - 2) * 0.09));
      tl.fromTo(ropes, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'power2.out' }, 1.5);
    }
    let last = -1;
    const off = engine.onFrame((f) => {
      const L = layout(f.proj, f.M, f.pole), all = [...L.horses, ...L.gang];
      paths.forEach((p, i) => { p.setAttribute('transform', matrix(all[i])); p.style.opacity = String(all[i].alpha); });
      ropes.forEach((p, i) => p.setAttribute('d', L.ropes[i]));
      if (still || leaving.current) return;
      const { from, to } = span.current, k = (f.utc - from) / (to - from);
      const s = k < -0.02 || k > 1.02 ? last : Math.min(3, Math.max(0, Math.floor(k * 4)));
      if (s !== last) { last = s; setStep(s); }
    });
    play();
    // Рука может вмешаться: отпустишь, и ночь пойдёт дальше с того же места.
    let resume = 0;
    const tick = window.setInterval(() => {
      if (still || leaving.current) return;
      if (engine.dragging || Math.abs(engine.omega) > 0.5) { resume = performance.now(); return; }
      if (!engine.running && resume && performance.now() - resume > 700) {
        resume = 0;
        const { from, to } = span.current;
        if (engine.utc < to && engine.utc > from - 12 * HOUR) { setOver(false); engine.run(to, Math.max(1500, ((to - engine.utc) / (to - from)) * NIGHT), () => setOver(true)); }
        else setOver(true);
      }
    }, 200);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
    addEventListener('keydown', key);
    return () => {
      off(); clearInterval(tick); removeEventListener('keydown', key); tl.kill();
      engine.paused.delete('chase');
      engine.setDark(false);
      if (away) restoreView();
      engine.wake();
    };
  }, []);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    setStep(-1);
    const done = () => { set({ mode: 'sky' }); engine.turnTo(shown.utc); };
    const tl = line.current;
    if (still || !tl) { done(); return; }
    engine.stop('time');
    tl.timeScale(2.6).reverse().eventCallback('onReverseComplete', done);
  };
  const next = () => {
    if (step === 3) { setStep(0); engine.turnTo(at(0), 0); return; }
    setStep(step + 1);
    engine.turnTo(at(step + 1), 0);
    if (step + 1 === 3) setOver(true);
  };
  const at = (i: number) => span.current.from + ((span.current.to - span.current.from) * (i * 2 + 1)) / 8;

  return (
    <>
      <svg ref={svg} className="chase-art" aria-hidden="true">
        {HORSES.map((h) => <path key={h} data-rope="" fill="none" stroke="var(--horses)" strokeWidth={1.3} />)}
        {HORSES.map((h) => <path key={h} data-art="" fill="var(--horses)" fillOpacity={still ? 1 : 0} stroke="var(--horses)" strokeWidth={1.2} />)}
        {ROBBERS.map((h) => <path key={h} data-art="" fill="var(--robbers)" fillOpacity={still ? 1 : 0} stroke="var(--robbers)" strokeWidth={1.2} />)}
      </svg>
      <div className="chase-text" data-solid="">
        <div className="chase-lines" aria-live="polite">
          {t.chase.lines.map((l, i) => <p key={l} data-on={i === step || undefined} aria-hidden={i !== step}>{l}</p>)}
        </div>
        <div className="chase-acts">
          {still && <button type="button" className="link" onClick={next}>{step === 3 ? t.chase.again : t.chase.next}</button>}
          {!still && over && <button type="button" className="link" onClick={play}>{t.chase.again}</button>}
          <button type="button" className="link" onClick={leave}>{t.chase.stop}</button>
        </div>
      </div>
    </>
  );
}
