import { useEffect, useMemo, useRef, useState } from 'react';
import { everRises, findYourStar, starVec, yearsSince } from '../astro/yourStar';
import { bodyVec, starRise } from '../astro/bodies';
import { altitude, apply, azimuth, horizonMatrix, HOUR } from '../astro/sky';
import { utcToLocal } from '../astro/time';
import { clock, number } from '../content';
import { engine } from '../gl/engine';
import { useSky, useT } from '../store/sky';

/** Звезда, чей свет в пути примерно столько же лет, сколько прошло с той ночи. */
export function useYourStar() {
  const { lang, shown } = useSky();
  const t = useT();
  return useMemo(() => {
    const now = Date.now(), { lat, lon, tz } = shown.place, years = yearsSince(shown.utc, now), star = findYourStar(years, lat);
    if (!star) return null;
    const v = starVec(star), M = horizonMatrix(now, lat, lon), h = apply(M, v), alt = altitude(h), az = azimuth(h);
    const sun = altitude(apply(M, bodyVec('sun', now, lat, lon)));
    let where: string, at = now;
    if (!everRises(star.dec, lat)) where = star.dec < lat ? t.yourStar.never : t.yourStar.neverNorth;
    else if (alt > 1) where = t.yourStar.where(t.dirs[Math.round(az / 45) % 8], Math.round(alt)) + (sun > -5 ? ' ' + t.yourStar.day : '');
    else {
      const rise = starRise(star.ra, star.dec, star.ly, now, lat, lon);
      if (rise === null) where = '';
      else {
        where = t.yourStar.rises(clock(utcToLocal(rise, tz)), utcToLocal(rise, tz).d !== utcToLocal(now, tz).d);
        at = rise + 1.5 * HOUR; // покажем её уже над степью
      }
    }
    return { star, v, gap: years - star.ly, where, at, up: everRises(star.dec, lat), name: lang === 'en' ? star.en : star.ru, ly: number(star.ly, lang) };
  }, [shown, lang, t]);
}
export type Found = NonNullable<ReturnType<typeof useYourStar>>;

/** Небо поворачивается к звезде и показывает, где она сейчас. */
export function YourStar({ found, active }: { found: Found; active: boolean }) {
  const t = useT();
  const { birthday, set, shown } = useSky();
  const [on, setOn] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const back = useRef(false);

  const show = () => {
    const { lat, lon } = shown.place, h = apply(horizonMatrix(found.at, lat, lon), found.v);
    back.current = true;
    engine.lookAt(engine.focus(azimuth(h), altitude(h)));
    engine.setDark(true);
    engine.spinTo(found.at, lat, lon, () => setOn(true));
  };
  const leave = () => {
    if (!back.current) return;
    back.current = false;
    setOn(false);
    engine.setDark(false);
    engine.spinTo(shown.utc, shown.place.lat, shown.place.lon);
  };
  useEffect(() => { if (!active) leave(); }, [active]);
  useEffect(() => () => { if (back.current) { engine.setDark(false); engine.setTime(shown.utc); } }, []);
  useEffect(() => {
    if (!on) return;
    return engine.onFrame(() => {
      const p = engine.where(found.v), e = mark.current;
      if (e) { e.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; e.style.visibility = p.alt > 0 && p.visible ? 'visible' : 'hidden'; }
    });
  }, [on, found]);

  return (
    <>
      <p className="fact-big">{t.yourStar.dist(found.name, found.ly)}</p>
      <p className="fact-big">{t.yourStar.light(found.gap, birthday)}</p>
      <p className="fact-more">{found.where}</p>
      <div className="fact-acts">
        {found.up && <button type="button" className="link" onClick={show}>{t.yourStar.find}</button>}
        <label className="tick"><input type="checkbox" checked={birthday} onChange={(e) => set({ birthday: e.target.checked })} />{t.yourStar.birthday}</label>
      </div>
      {on && <div ref={mark} className="star-mark" aria-hidden="true"><span>{found.name}</span></div>}
    </>
  );
}
