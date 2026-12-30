import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { bodiesAt, visiblePlanets, magnitudeLimit } from '../astro/bodies';
import { altitude, apply } from '../astro/sky';
import { utcToLocal } from '../astro/time';
import { clock, dateWords, LANGS, CONTENT } from '../content';
import { engine } from '../gl/engine';
import { pack } from '../store/gift';
import { toggleSound, useSound } from '../sound/switch';
import { homeView, placeName, readHash, unwrap, useSky, useT } from '../store/sky';
import { Controls } from './Controls';
import { Figures } from './Figures';
import { Labels } from './Labels';
import { Sides } from './Sides';
import { SkyForm } from './SkyForm';
import { Stage } from './Stage';
import { TimeReadout } from './TimeReadout';

const Facts = lazy(() => import('./Facts').then((m) => ({ default: m.Facts })));
const Chase = lazy(() => import('./Chase').then((m) => ({ default: m.Chase })));
const Poster = lazy(() => import('./Poster').then((m) => ({ default: m.Poster })));
const Give = lazy(() => import('./Give').then((m) => ({ default: m.Give })));
const Unwrap = lazy(() => import('./Unwrap').then((m) => ({ default: m.Unwrap })));
const About = lazy(() => import('./About').then((m) => ({ default: m.About })));

export function App() {
  const t = useT();
  const { lang, setLang, mode, set, panel, daylight, sunRemoved, ask, gift, shown } = useSky();
  const sound = useSound();
  const [facts, setFacts] = useState(false);
  const jump = useRef<'' | 'title' | 'star'>('');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.title;
    document.querySelector('meta[name=description]')?.setAttribute('content', t.description);
  }, [lang, t]);

  useEffect(() => {
    // Факты подгружаем, когда человек начал листать.
    const onScroll = () => {
      const p = Math.min(1, Math.max(0, scrollY / (innerHeight * 0.55)));
      engine.setLift(p);
      document.documentElement.style.setProperty('--lift', p.toFixed(3));
      document.documentElement.toggleAttribute('data-low', p > 0.6);
      if (scrollY > 4) setFacts(true);
      if (p > 0.05) engine.paused.add('facts'); else { engine.paused.delete('facts'); engine.wake(); }
    };
    const near = () => setFacts(true);
    onScroll();
    const idle = window.setTimeout(near, 4000);
    addEventListener('scroll', onScroll, { passive: true });
    const onHash = async () => {
      const l = await readHash(location.hash);
      if (!l) return;
      if (l.gift) { scrollTo(0, 0); unwrap(l.moment, l.gift); return; }
      if (useSky.getState().mode === 'open') useSky.setState({ mode: 'sky', gift: null, preview: false });
      useSky.setState({ draft: l.moment });
      const s = useSky.getState();
      s.show();
      if (l.az !== null) s.face(l.az);
      s.setView(l.view);
    };
    addEventListener('hashchange', onHash);
    return () => { removeEventListener('scroll', onScroll); removeEventListener('hashchange', onHash); clearTimeout(idle); };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = useSky.getState(), el = e.target as HTMLElement;
      if (s.mode !== 'sky' || s.panel || e.ctrlKey || e.metaKey || e.altKey) return;
      const free = el === document.body || el.dataset?.sky !== undefined;
      if (!free) return;
      if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); engine.turnBy(e.key === 'ArrowLeft' ? -15 : 15); return; }
      const stop = () => { e.preventDefault(); s.set({ touched: true }); };
      if (e.key === 'ArrowLeft') { stop(); engine.nudge(-10); }
      else if (e.key === 'ArrowRight') { stop(); engine.nudge(10); }
      else if (e.key === 'ArrowUp') { stop(); s.setView('zenith'); }
      else if (e.key === 'ArrowDown') { stop(); const home = homeView(s.shown.place); if (s.view === 'zenith') s.setView(home); else if (!engine.atHome) s.face(engine.homeAz); }
      else if (e.key === 'Enter') { stop(); document.querySelector<HTMLElement>('[data-form=date]')?.click(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute('data-lock', mode !== 'sky');
    if (mode !== 'sky' && mode !== 'about') scrollTo(0, 0);
  }, [mode]);

  const toFacts = (to: 'title' | 'star') => {
    setFacts(true);
    if (facts && document.getElementById('facts')) scrollToFacts(to); else jump.current = to;
  };

  return (
    <>
      <main data-day={(daylight && !sunRemoved) || undefined} data-mode={mode} data-ask={ask === 'ask' || undefined} data-open={panel ?? undefined}>
        <Stage />
        <Figures />
        <Sides />
        <Labels />
        <div className="scrim" />
        <div className="ui" inert={mode === 'poster' || mode === 'about' || mode === 'gift'}>
          <header className="top" data-solid="">
            <a className="brand" href={import.meta.env.BASE_URL} lang="kk">Сол түн</a>
            <div className="langs">
              <div className="langs-pick" role="group" aria-label={t.langLabel}>
                {LANGS.map((l) => <button key={l} type="button" className="lang" lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{CONTENT[l].langName}</button>)}
              </div>
              {sound.can && <button type="button" className="lang sound" data-sound="" aria-pressed={sound.on} onClick={toggleSound}>{t.sound}</button>}
              <button type="button" className="lang about-link" onClick={() => set({ mode: 'about' })}>{t.about.link}</button>
            </div>
          </header>
          {mode !== 'chase' && mode !== 'open' && <SkyForm onStar={() => toFacts('star')} />}
          <Suspense fallback={null}>{mode === 'open' && gift && <Unwrap key={`${shown.utc} ${pack(gift)}`} />}</Suspense>
          <div className="bottom">
            {ask !== 'ask' && mode !== 'open' && <Controls onFacts={() => toFacts('title')} />}
            <TimeReadout />
          </div>
          <Summary />
        </div>
        <Suspense fallback={null}>
          {mode === 'chase' && <Chase />}
          {mode === 'poster' && <Poster />}
          {mode === 'about' && <About />}
          {mode === 'gift' && <Give />}
        </Suspense>
        <Suspense fallback={null}>{facts && (mode === 'sky' || mode === 'about') && <Facts onReady={() => { if (jump.current) { scrollToFacts(jump.current); jump.current = ''; } }} />}</Suspense>
      </main>
    </>
  );
}

/** К началу фактов или сразу к блоку «Твоя звезда». */
function scrollToFacts(to: 'title' | 'star') {
  const el = to === 'star' ? document.getElementById('your-star') : null;
  window.scrollTo({ top: el ? el.getBoundingClientRect().top + scrollY - innerHeight * 0.52 : innerHeight, behavior: engine.reduced ? 'auto' : 'smooth' });
  el?.focus({ preventScroll: true });
}

/** Описание неба для диктора. Меняется, когда вращение остановилось. */
function Summary() {
  const t = useT();
  const { lang, shown } = useSky();
  const [text, setText] = useState('');
  useEffect(() => {
    const say = () => {
      const { lat, lon, tz } = shown.place, l = utcToLocal(engine.utc, tz), b = bodiesAt(engine.utc, lat, lon), M = engine.frame?.M;
      if (!M) return;
      const sun = altitude(apply(M, b.sun)), moon = altitude(apply(M, b.moon));
      const seen = visiblePlanets(b, M, sun).filter((p) => p.mag < magnitudeLimit(sun, moon, b.moonLit) + 0.5).map((p) => t.planets[p.id]);
      setText(t.aria.summary(placeName(shown.place, lang), dateWords(l, lang), clock(l), seen, moon > 0 ? Math.round(b.moonLit * 100) : null) + (sun > -0.8 && !useSky.getState().sunRemoved ? ' ' + t.day.text('now') : ''));
    };
    const id = window.setTimeout(say, 600), off = engine.onSettle(say);
    return () => { clearTimeout(id); off(); };
  }, [lang, shown, t]);
  return <p className="visually-hidden" role="status" id="sky-summary">{text}</p>;
}

