import { useEffect, useRef, useState } from 'react';
import { hashOf, homeView, tenseOf, useSky, useT } from '../store/sky';
import { engine } from '../gl/engine';

/** Действия с небом: лежат на степи обычными словами. */
export function Controls({ onFacts }: { onFacts: () => void }) {
  const t = useT();
  const { view, az, setView, trail, shown, set, full } = useSky();
  const [trails, setTrails] = useState(false);
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  const [more, setMore] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const lying = view === 'zenith';

  const turnTrail = (h: number) => { engine.trail = h; set({ trail: h }); engine.invalidate(); };
  const copy = async () => {
    const url = location.origin + location.pathname + hashOf(shown, view, az);
    history.replaceState(null, '', url);
    try { await navigator.clipboard.writeText(url); setCopied('ok'); } catch { setCopied('fail'); }
    window.setTimeout(() => setCopied(''), 2600);
  };

  // На телефоне второстепенное лежит за словом «Ещё», на компьютере видно всё сразу.
  useEffect(() => {
    if (!more) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useSky.getState().panel) return;
      setMore(false);
      moreBtn.current?.focus({ preventScroll: true });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [more]);

  return (
    <nav className="controls" data-solid="" data-more={more || undefined} aria-label={t.aria.sky.split('.')[0]}>
      <button type="button" className="act act-main" aria-pressed={lying} onClick={() => setView(lying ? homeView(shown.place) : 'zenith')}>{lying ? t.actions.stand : t.actions.lie}</button>
      {shown.place.lat > 0 && <button type="button" className="act act-main" onClick={() => set({ mode: 'chase' })}>{t.actions.chase}</button>}
      <button type="button" className="act act-main" onClick={() => set({ mode: 'gift' })}>{t.gift.act}</button>
      <button ref={moreBtn} type="button" className="act more-btn" aria-expanded={more} aria-controls="more-acts" onClick={() => setMore(!more)}>{t.actions.more}</button>
      <div id="more-acts" className="more">
        <button type="button" className="act" onClick={() => set({ mode: 'poster' })}>{t.actions.poster}</button>
        {full && (
          <span className="trails" data-open={trails || undefined}>
            <button type="button" className="act" aria-expanded={trails} aria-controls="trail-range" onClick={() => {
              const on = !trails;
              setTrails(on);
              const from = trail, to = on ? 3 : 0;
              engine.tween('trail', engine.reduced ? 0 : 900, (x) => { turnTrail(from + (to - from) * (1 - (1 - x) ** 3)); });
            }}>{t.actions.trails}</button>
            {trails && (
              <span className="trail-slider">
                <input id="trail-range" type="range" min={0} max={8} step={0.5} value={Math.round(trail * 2) / 2} aria-label={t.actions.trails} aria-valuetext={t.trailHours(trail)}
                  style={{ '--fill': `${(trail / 8) * 100}%` } as React.CSSProperties}
                  onChange={(e) => { engine.stop('trail'); turnTrail(+e.target.value); }} />
                <span className="trail-text">{t.trailHours(Math.round(trail * 2) / 2)}</span>
              </span>
            )}
          </span>
        )}
        <button type="button" className="act" onClick={onFacts}>{t.actions.facts(tenseOf(shown.utc))}</button>
        <button type="button" className="act" onClick={copy}>
          <span role="status">{copied === 'ok' ? t.actions.copied : copied === 'fail' ? t.actions.copyFail : <><span className="wide">{t.actions.link}</span><span className="narrow" aria-label={t.actions.link}>{t.actions.linkShort}</span></>}</span>
        </button>
      </div>
    </nav>
  );
}
