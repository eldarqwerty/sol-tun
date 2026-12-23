import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { clock, dateWords } from '../content';
import { placeName, sameMoment, tenseOf, useSky, useT, type Panel } from '../store/sky';
import { engine } from '../gl/engine';

const DatePicker = lazy(() => import('./DatePicker').then((m) => ({ default: m.DatePicker })));
const TimePicker = lazy(() => import('./DatePicker').then((m) => ({ default: m.TimePicker })));
const CitySearch = lazy(() => import('./CitySearch').then((m) => ({ default: m.CitySearch })));

/** Форма это предложение: «Небо 23 декабря 2026, в 23:00, над городом Жезказган». */
export function SkyForm() {
  const t = useT();
  const { lang, draft, shown, started, panel, daylight, sunRemoved, view, set, edit, show, toggleSun } = useSky();
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [spinning, setSpinning] = useState(false);
  const pending = !started || !sameMoment(draft, shown);

  const open = (p: Panel) => (e: React.MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget;
    set({ panel: panel === p ? null : p });
  };
  const close = () => { set({ panel: null }); opener.current?.focus({ preventScroll: true }); };

  useEffect(() => {
    if (panel) engine.paused.add('panel'); else engine.paused.delete('panel');
    engine.wake();
    if (!panel) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) set({ panel: null }); };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', out, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', out, true); };
  }, [panel]);

  // На телефоне форма лежит на степи: горизонт держится над ней.
  useEffect(() => {
    const el = root.current!;
    const ro = new ResizeObserver(() => {
      if (useSky.getState().panel || innerWidth >= innerHeight * 0.85) return;
      engine.setFloor(el.getBoundingClientRect().top);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = () => {
    setSpinning(true);
    show();
    window.setTimeout(() => setSpinning(false), engine.reduced ? 100 : 2600);
  };

  const word = (p: Exclude<Panel, null>, text: string, label: string, cls = '') => (
    <button type="button" className={`word ${cls}`} data-form={p} data-solid={p === 'date' ? '' : undefined} aria-expanded={panel === p} aria-label={`${label}: ${text}`} onClick={open(p)}>{text}</button>
  );
  const approxNote = draft.approx;

  return (
    <div ref={root} className="form" data-panel={panel ?? undefined} data-view={view}>
      <h1 className="sentence">
        <span className="s-pre" data-solid="">{t.sentence.pre}</span>
        {word('date', dateWords(draft.local, lang), t.change.date, 's-date')}
        <span className="s-line" data-solid="">
          {t.sentence.line(!draft.place.bare).map((part, i) =>
            part === 'TIME' ? <span key={i}>{word('time', clock(draft.local), t.change.time)}</span>
              : part === 'CITY' ? <span key={i}>{word('city', placeName(draft.place, lang), t.change.city)}</span>
                : <span key={i}>{part}</span>)}
        </span>
      </h1>

      {panel && (
        <div className="panel">
          <Suspense fallback={<p className="note">…</p>}>
            {panel === 'date' && <DatePicker onDone={close} />}
            {panel === 'time' && <TimePicker onDone={close} />}
            {panel === 'city' && <CitySearch onDone={close} />}
          </Suspense>
        </div>
      )}

      {!panel && (
        <div className="under" data-solid="">
          {pending && !spinning && (
            <>
              <button type="button" className="cta" onClick={go}>{t.show}</button>
              <button type="button" className="link" aria-pressed={approxNote} onClick={() => edit({ approx: !approxNote, local: approxNote ? draft.local : { ...draft.local, h: 23, mi: 0 } })}>
                {approxNote ? t.unsureOn : t.unsure}
              </button>
            </>
          )}
          {!pending && !spinning && shown.gap && <p className="note">{t.gap}</p>}
          {!spinning && (daylight || sunRemoved) && !pending && (
            <div className="daylight">
              <p className="note">{t.day.text(tenseOf(shown.utc))}</p>
              <button type="button" className="cta" onClick={toggleSun}>{sunRemoved ? t.day.restore : t.day.remove}</button>
            </div>
          )}
          {!pending && !spinning && shown.place.lat < 0 && !daylight && <p className="note">{t.noPole}</p>}
        </div>
      )}
    </div>
  );
}
