import { useEffect, useRef, useState } from 'react';
import { bodyVec } from '../astro/bodies';
import { altitude, apply, azimuth, horizonMatrix, HOUR, type Vec3 } from '../astro/sky';
import { clock, dateWords } from '../content';
import { engine } from '../gl/engine';
import { count } from '../lib/letters';
import { beside, dayAt, endGift, homeView, placeName, revealNames, tenseOf, useSky, useT } from '../store/sky';
import { useYourStar } from './YourStar';

type Step = 'cover' | 'night' | 'star' | 'words';

/** Когда звезда за ближайшие сутки стоит выше всего в темноте. null, если в темноте её нет. */
function bestTonight(v: Vec3, lat: number, lon: number): number | null {
  const now = Date.now();
  let best: number | null = null, top = 3;
  for (let i = 0; i <= 96; i++) {
    const at = now + i * HOUR / 4, M = horizonMatrix(at, lat, lon), alt = altitude(apply(M, v));
    if (alt > top && altitude(apply(M, bodyVec('sun', at, lat, lon))) < -10) { top = alt; best = at; }
  }
  return best;
}

/** Открыть подарок: небо этой минуты, потом та ночь, звезда и слова. Дальше ведёт человек, а не таймер. */
export function Unwrap() {
  const t = useT(), g = t.gift;
  const { lang, shown, gift, preview } = useSky();
  const found = useYourStar();
  const [step, setStep] = useState<Step | null>('cover');
  const root = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const day = dayAt(shown), { lat, lon } = shown.place;
  const star = found?.up ? found : null;

  // На телефоне горизонт держится над текстом, как у формы.
  useEffect(() => {
    alive.current = true;
    const ro = new ResizeObserver(() => { if (innerWidth < innerHeight * 0.85) engine.setFloor(root.current!.getBoundingClientRect().top); });
    ro.observe(root.current!);
    return () => { alive.current = false; ro.disconnect(); engine.setDark(false); };
  }, []);
  useEffect(() => {
    if (step && step !== 'cover') root.current!.querySelector<HTMLElement>(`[data-step=${step}]`)?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (step !== 'star' || !star) return;
    return engine.onFrame(() => {
      const p = engine.where(star.v), e = mark.current;
      if (e) { e.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; e.toggleAttribute('data-left', p.x > innerWidth - e.firstElementChild!.clientWidth - 40); e.style.visibility = p.alt > 0 && p.visible ? 'visible' : 'hidden'; }
    });
  }, [step, star]);

  const come = (to: Step) => () => { if (alive.current) setStep(to); };
  const toNight = () => { setStep(null); engine.setCover(day); engine.spinTo(shown.utc, lat, lon, () => { revealNames(); come('night')(); }); };
  const toStar = () => {
    const at = bestTonight(star!.v, lat, lon) ?? star!.at, h = apply(horizonMatrix(at, lat, lon), star!.v);
    setStep(null);
    beside(azimuth(h), altitude(h));
    engine.setDark(true);
    engine.spinTo(at, lat, lon, come('star'));
  };
  const toWords = () => {
    if (step === 'night') { setStep('words'); return; }
    setStep(null);
    engine.setView(homeView(shown.place));
    engine.setDark(false);
    engine.spinTo(shown.utc, lat, lon, come('words'));
  };

  if (!gift) return null;
  const scene = (id: Step, body: React.ReactNode, acts: React.ReactNode) => (
    <section data-step={id} data-on={step === id || undefined} inert={step !== id} tabIndex={-1}>
      {body}
      <div className="unwrap-acts">{acts}</div>
    </section>
  );
  const next = (go: () => void) => <button type="button" className="cta" onClick={go}>{t.chase.next}</button>;
  return (
    <>
      <div ref={root} className="unwrap" data-solid="">
        {scene('cover', <>
          <h1>{g.cover(gift.to)}</h1>
          {gift.by && <p className="unwrap-by">{g.from(gift.by)}</p>}
        </>, <>
          <button type="button" className="cta" onClick={toNight}>{g.open}</button>
          {preview && <button type="button" className="link" onClick={() => endGift('back')}>{g.back}</button>}
        </>)}
        {scene('night', <>
          <p className="unwrap-big">{g.night(tenseOf(shown.utc), dateWords(shown.local, lang), shown.approx ? '' : clock(shown.local), placeName(shown.place, lang), !!shown.place.bare)}</p>
          {day && <p className="note">{g.day}</p>}
        </>, next(star ? toStar : toWords))}
        {star && scene('star', <>
          <p className="unwrap-big">{t.yourStar.dist(star.name, star.ly)}</p>
          <p className="note">{t.yourStar.light(star.gap, gift.birth)}</p>
        </>, next(toWords))}
        {scene('words', <>
          <p className="unwrap-say" data-long={count(gift.say) > 70 || undefined}>{gift.say || g.yours}</p>
          {gift.by && <p className="unwrap-by">{gift.by}</p>}
        </>, preview
          ? <button type="button" className="cta" onClick={() => endGift('back')}>{g.back}</button>
          : <>
            <button type="button" className="cta" onClick={() => endGift('stay')}>{g.stay}</button>
            <button type="button" className="link" onClick={() => endGift('give')}>{g.friend}</button>
          </>)}
      </div>
      {step === 'star' && star && <div ref={mark} className="star-mark" aria-hidden="true"><span>{star.name}</span></div>}
    </>
  );
}
