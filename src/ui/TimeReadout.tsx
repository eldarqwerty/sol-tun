import { useEffect, useRef, useState } from 'react';
import { utcToLocal, type LocalTime } from '../astro/time';
import { dayMonth } from '../content';
import { engine } from '../gl/engine';
import { useSky, useT } from '../store/sky';
import Counter from '../lib/react-bits/Counter';

/** Время, которое сейчас на небе. Цифры перекатываются вслед за рукой. */
export function TimeReadout() {
  const t = useT();
  const { lang, shown, touched, mode, live, showNow } = useSky();
  const [now, setNow] = useState<LocalTime>(shown.local);
  const [away, setAway] = useState(false);
  /** Часы на экране не настоящие: небо крутили или выбрана другая ночь. */
  const [other, setOther] = useState(false);
  const last = useRef(0);
  const lastAt = useRef(0);
  const tz = shown.place.tz;

  useEffect(() => {
    let tail = 0;
    const read = (utc: number) => { setNow(utcToLocal(utc, tz)); setAway(Math.abs(utc - shown.utc) > 90000); setOther(Math.abs(utc - Date.now()) > 90000); };
    const off = engine.onFrame((f) => {
      const m = Math.floor(f.utc / 60000), at = performance.now();
      if (m === last.current) return;
      clearTimeout(tail);
      // Во время быстрого вращения хватает десяти обновлений в секунду.
      if (at - lastAt.current < 90) { tail = window.setTimeout(() => read(engine.utc), 100); return; }
      last.current = m;
      lastAt.current = at;
      read(f.utc);
    });
    return () => { off(); clearTimeout(tail); };
  }, [tz, shown.utc]);

  const day = now.d !== shown.local.d || now.m !== shown.local.m || now.y !== shown.local.y;
  return (
    <div className="readout" data-solid="" data-mode={mode}>
      <div className="digits" role="timer" aria-live="off">
        <Counter value={now.h} minDigits={2} intro={false} bounce={0} duration={0.42} stagger={0} fade={0.12} fontSize="inherit" motionBlur={false} />
        <span aria-hidden="true">:</span>
        <Counter value={now.mi} minDigits={2} intro={false} bounce={0} duration={0.42} stagger={0} fade={0.12} fontSize="inherit" motionBlur={false} />
      </div>
      <div className="readout-note">
        {day && <span>{dayMonth(now, lang)}</span>}
        {mode === 'sky' && !touched && !day && <span className="hint">{t.hint}</span>}
        {mode === 'sky' && (touched || day) && (
          <>
            {away && !live && <button type="button" className="link" title={t.backBtn} aria-label={t.backBtn} onClick={() => engine.turnTo(shown.utc)}>{t.backShort}</button>}
            {other && <button type="button" className="link" title={t.nowBtn} aria-label={t.nowBtn} onClick={() => showNow(true)}>{t.nowShort}</button>}
          </>
        )}
      </div>
    </div>
  );
}
