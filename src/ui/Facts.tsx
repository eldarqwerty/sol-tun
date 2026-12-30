import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Lenis from 'lenis';
import { altAz, bodiesAt, moonPhase, sunTimes, visiblePlanets, bodyVec } from '../astro/bodies';
import { altitude, apply, azimuth, horizonMatrix } from '../astro/sky';
import { utcToLocal } from '../astro/time';
import { clock } from '../content';
import { engine } from '../gl/engine';
import { PLANET_LOOK } from '../gl/frame';
import { homeView, restoreView, tenseOf, useSky, useT } from '../store/sky';
import { useYourStar, YourStar } from './YourStar';

interface Fact { id: string; art: ReactNode; body: ReactNode; look?: [number, number] }

/** «Что было в ту ночь»: только посчитанное. Небо сверху поворачивается к тому, о чём речь. */
export function Facts({ onReady }: { onReady: () => void }) {
  const t = useT();
  const { shown, mode } = useSky();
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(-1);
  const your = useYourStar();
  const tense = tenseOf(shown.utc);

  const facts = useMemo<Fact[]>(() => {
    const { utc } = shown, { lat, lon, tz } = shown.place;
    const b = bodiesAt(utc, lat, lon), M = horizonMatrix(utc, lat, lon);
    const sunAlt = altitude(apply(M, b.sun)), moon = altAz(M, b.moon), phase = moonPhase(utc);
    const planets = visiblePlanets(b, M, sunAlt).filter((p) => sunAlt < -3 || p.mag < -3.5 && sunAlt < 0);
    const sun = sunTimes(utc, lat, lon), hm = (u: number) => clock(utcToLocal(u, tz));
    const dir = (az: number) => t.dirs[Math.round(az / 45) % 8];
    const sunAz = (u: number) => azimuth(apply(horizonMatrix(u, lat, lon), bodyVec('sun', u, lat, lon)));
    const out: Fact[] = [];

    out.push({
      id: 'moon', art: <MoonArt lit={phase.lit} waxing={phase.name.startsWith('wax') || phase.name === 'firstQuarter'} />, look: moon.alt > 2 ? [moon.az, moon.alt] : undefined,
      body: <><p className="fact-big">{t.facts.moon(tense, phase.name, Math.round(phase.lit * 100))}</p>{tense === 'now' && moon.alt > 5 && phase.lit > (sunAlt > -3 ? 0.25 : 0.03) && <p className="fact-more" data-look="">{t.facts.moonLook(dir(moon.az))}</p>}{moon.alt < 0 && <p className="fact-more">{t.facts.moonDown(tense)}</p>}</>,
    });
    out.push({
      id: 'planets', art: <PlanetArt list={planets.map((p) => p.id)} />, look: planets[0] ? [planets[0].az, planets[0].alt] : undefined,
      body: planets.length
        ? planets.map((p) => <p key={p.id} className="fact-big">{t.facts.planet(tense, p.id, dir(p.az), p.alt < 15)}</p>)
        : <p className="fact-big">{t.facts.noPlanets(tense)}</p>,
    });
    const day = sunAlt > -0.833;
    out.push({
      id: 'sun', art: <SunArt />, look: sun.set ? [sunAz(sun.set), 3] : undefined,
      body: <p className="fact-big">{sun.polar === 'day' ? t.facts.polarDay(tense) : sun.polar === 'night' ? t.facts.polarNight(tense)
        : day ? t.facts.sunDay(tense, hm(sun.rise!), hm(sun.set!)) : t.facts.sun(tense, hm(sun.set!), hm(sun.rise!))}</p>,
    });
    const deg = Math.round(Math.abs(lat)), name = shown.place.names?.[useSky.getState().lang] ?? shown.place.name;
    out.push({
      id: 'pole', art: <PoleArt alt={lat} />, look: lat > 1 ? [0, lat] : undefined,
      body: Math.abs(lat) < 1.5 ? <p className="fact-big">{t.facts.poleLow}</p>
        : lat < 0 ? <p className="fact-big">{t.facts.poleNone(deg)}</p>
          : <><p className="fact-big">{t.facts.pole(tense, deg)}</p><p className="fact-more">{t.facts.poleWhy(name)}</p></>,
    });
    return out;
  }, [shown, t, tense]);

  const count = facts.length + (your ? 1 : 0);
  const looks = useRef(facts); looks.current = facts;

  useEffect(() => { onReady(); }, []);

  useEffect(() => {
    let lenis: Lenis | null = null, now = -1;
    const items = () => [...root.current!.querySelectorAll<HTMLElement>('[data-fact], .facts-title, .fact-last')];
    const read = () => {
      const h = innerHeight, sky = h * (engine.portrait ? 0.44 : 0.46);
      if (scrollY > 4 && !lenis && !engine.reduced) lenis = new Lenis({ autoRaf: true, lerp: 0.13 });
      let best = -1, near = 1e9;
      for (const el of items()) {
        // Текст живёт на степи и тает у горизонта.
        for (const line of el.matches('[data-fact]') ? el.querySelectorAll<HTMLElement>('.fact-art, .fact-big, .fact-more, .fact-acts') : [el]) {
          const r = line.getBoundingClientRect(), o = Math.min(1, Math.max(0, (r.top - sky) / (h * 0.07)));
          line.style.opacity = o.toFixed(2);
          line.style.visibility = o ? 'visible' : 'hidden';
        }
        if (!el.dataset.fact) continue;
        const r = el.getBoundingClientRect(), d = Math.abs(r.top - h * 0.6);
        if (d < near) { near = d; best = +el.dataset.fact; }
      }
      if (scrollY < innerHeight * 0.5) best = -1;
      if (best === now) return;
      const was = now;
      now = best;
      setActive(best);
      const f = looks.current[best];
      if (best < 0) restoreView();
      else if (f?.look) engine.lookAt(engine.focus(...f.look));
      else if (f && was < 0) engine.setView(homeView(shown.place));
    };
    read();
    addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    return () => { removeEventListener('scroll', read); removeEventListener('resize', read); lenis?.destroy(); if (now >= 0) restoreView(); };
  }, [count, shown]);

  const home = () => window.scrollTo({ top: 0, behavior: engine.reduced ? 'auto' : 'smooth' });

  return (
    <section ref={root} id="facts" className="facts" inert={mode === 'about'} aria-labelledby="facts-title">
      <h2 id="facts-title" className="facts-title">{t.facts.title(tense)}</h2>
      {facts.map((f, i) => (
        <div key={f.id} className="fact" data-fact={i}>
          {f.art}
          <div className="fact-body">{f.body}</div>
        </div>
      ))}
      {your && (
        <div className="fact" id="your-star" tabIndex={-1} role="group" aria-label={t.yourStar.title} data-fact={facts.length}>
          <StarArt />
          <div className="fact-body"><YourStar key={shown.utc} found={your} active={active === facts.length} /></div>
        </div>
      )}
      <div className="fact-last">
        <p className="fact-more">{t.facts.names}</p>
        <button type="button" className="link" onClick={home}>{t.facts.back}</button>
        {/* На телефоне в шапке для источников нет места. */}
        <button type="button" className="link narrow" onClick={() => useSky.setState({ mode: 'about' })}>{t.about.link}</button>
      </div>
    </section>
  );
}

const Art = ({ children }: { children: ReactNode }) => <svg className="fact-art" viewBox="0 0 96 96" aria-hidden="true" fill="none" stroke="var(--star)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">{children}</svg>;

function MoonArt({ lit, waxing }: { lit: number; waxing: boolean }) {
  const r = 36, k = (1 - 2 * lit) * r, s = waxing ? 1 : -1;
  return (
    <Art>
      <circle cx={48} cy={48} r={r} strokeOpacity={0.35} />
      <path transform={`translate(48 48) scale(${s} 1)`} d={`M0,${-r}A${r},${r} 0 0 1 0,${r}A${Math.abs(k).toFixed(2)},${r} 0 0 ${k > 0 ? 0 : 1} 0,${-r}Z`} fill="var(--star)" stroke="none" />
    </Art>
  );
}
function PlanetArt({ list }: { list: string[] }) {
  const n = Math.max(1, list.length);
  return (
    <Art>
      <path d="M4,78C24,70 44,84 92,74" />
      {list.map((id, i) => <circle key={id} cx={n === 1 ? 48 : 14 + (68 * i) / (n - 1)} cy={42 - 14 * Math.sin(((i + 0.5) / n) * Math.PI)} r={id === 'venus' ? 7 : id === 'jupiter' ? 6 : 4} fill={PLANET_LOOK[id].color} stroke="none" />)}
    </Art>
  );
}
const SunArt = () => (
  <Art>
    <path d="M4,66C24,60 40,70 92,64" />
    <path d="M22,63A26,26 0 0 1 74,65" fill="var(--horses)" stroke="none" />
    <path d="M48,24V14M22,34L15,27M74,34L81,27" stroke="var(--horses)" />
  </Art>
);
function PoleArt({ alt }: { alt: number }) {
  const a = (Math.max(-60, Math.min(90, alt)) * Math.PI) / 180, x = 14 + 66 * Math.cos(a), y = 80 - 66 * Math.sin(a);
  return (
    <Art>
      <path d="M4,80H92" />
      <path d={`M14,80L${x.toFixed(1)},${y.toFixed(1)}`} strokeOpacity={0.5} strokeDasharray="1 5" />
      <path d={`M36,80A22,22 0 0 ${alt < 0 ? 1 : 0} ${(14 + 22 * Math.cos(a)).toFixed(1)},${(80 - 22 * Math.sin(a)).toFixed(1)}`} stroke="var(--robbers)" />
      <circle cx={x} cy={y} r={4} fill="var(--star)" stroke="none" />
    </Art>
  );
}
const StarArt = () => (
  <Art>
    <circle cx={76} cy={20} r={6} fill="var(--star)" stroke="none" />
    <path d="M66,28C48,42 32,56 14,80" strokeDasharray="1 7" />
    <circle cx={12} cy={83} r={2.5} fill="var(--robbers)" stroke="none" />
  </Art>
);
