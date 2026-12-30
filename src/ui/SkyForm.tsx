import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { findYourStar, yearsSince } from '../astro/yourStar';
import { clock, dateWords } from '../content';
import { dayAt, placeName, sameDay, sameMoment, startGift, tenseOf, useSky, useT, type Panel } from '../store/sky';
import { engine } from '../gl/engine';

const DatePicker = lazy(() => import('./DatePicker').then((m) => ({ default: m.DatePicker })));
const TimePicker = lazy(() => import('./DatePicker').then((m) => ({ default: m.TimePicker })));
const CitySearch = lazy(() => import('./CitySearch').then((m) => ({ default: m.CitySearch })));

/** Форма это предложение: «Небо 23 декабря 2026, в 23:00, над городом Жезказган». */
export function SkyForm({ onStar }: { onStar: () => void }) {
  const t = useT();
  const { lang, draft, shown, started, ask, reveal, panel, daylight, sunRemoved, view, set, edit, show, showNow, toggleSun } = useSky();
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [spinning, setSpinning] = useState(false);
  const pending = !started || !sameMoment(draft, shown);

  const open = (p: Panel) => (e: React.MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget;
    // Не знаешь часа рождения, начинаем с одиннадцати вечера, а не с этой минуты.
    if (ask === 'ask') edit({ local: { ...draft.local, h: 23, mi: 0 } });
    set({ panel: panel === p ? null : p });
  };
  /** Закрыть выбор. С первого экрана уходим к предложению, если дата выбрана, иначе остаётся вопрос. */
  const settle = (sure: boolean) => {
    const s = useSky.getState();
    if (s.ask !== 'ask') { set({ panel: null }); return; }
    const chose = sure || !sameDay(s.draft.local, s.shown.local);
    set({ panel: null, ask: chose ? 'born' : 'ask', draft: chose ? s.draft : s.shown });
  };
  const close = (sure = true) => { settle(sure); opener.current?.focus({ preventScroll: true }); };
  // Кнопка «Выбрать дату» исчезла вместе с вопросом: следующий шаг это «Показать ту ночь».
  useEffect(() => { if (ask === 'born') root.current!.querySelector<HTMLElement>('.cta')?.focus({ preventScroll: true }); }, [ask]);

  useEffect(() => {
    if (panel) engine.paused.add('panel'); else engine.paused.delete('panel');
    engine.wake();
    if (!panel) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) settle(false); };
    // Пока выбирают, колесо крутит столбик под курсором, а не страницу и не небо.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const box = root.current!.querySelector('.wheels')?.getBoundingClientRect();
      if (box && e.clientY > box.top - 16 && e.clientY < box.bottom + 16) {
        const far = (u: Element) => { const r = u.getBoundingClientRect(); return Math.max(r.left - e.clientX, e.clientX - r.right, 0); };
        const column = [...root.current!.querySelectorAll('.wheels ul')].sort((a, b) => far(a) - far(b))[0];
        if (far(column) < 90) column.dispatchEvent(new CustomEvent('turn', { detail: e.deltaY * (e.deltaMode ? 33 : 1) }));
      } else if (root.current!.contains(e.target as Node) && root.current!.getBoundingClientRect().bottom > innerHeight) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('wheel', wheel, { capture: true, passive: false });
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', out, true);
    return () => { window.removeEventListener('wheel', wheel, true); window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', out, true); };
  }, [panel]);

  // На телефоне форма лежит на степи: горизонт держится над ней.
  useEffect(() => {
    const el = root.current!;
    const ro = new ResizeObserver(() => {
      if (useSky.getState().panel || innerWidth >= innerHeight * 0.85) return;
      engine.setFloor(el.getBoundingClientRect().top);
    });
    ro.observe(el);
    // Строка действий под формой тоже меняет высоту и двигает форму.
    const under = el.parentElement!.querySelector('.bottom');
    if (under) ro.observe(under);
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
  const star = useMemo(() => started && !!findYourStar(yearsSince(shown.utc, Date.now()), shown.place.lat), [started, shown]);
  const lit = daylight && !sunRemoved;

  return (
    <div ref={root} className="form" data-panel={panel ?? undefined} data-view={view}>
      {ask === 'ask' ? <h1 className="question" data-solid="">{t.ask.question}</h1> : <h1 className="sentence">
        <span className="s-pre" data-solid="">{t.sentence.pre}</span>
        {word('date', dateWords(draft.local, lang), t.change.date, 's-date')}
        <span className="s-line" data-solid="">
          {t.sentence.line(!draft.place.bare).map((part, i) =>
            part === 'TIME' ? <span key={i}>{word('time', clock(draft.local), t.change.time)}</span>
              : part === 'CITY' ? <span key={i}>{word('city', placeName(draft.place, lang), t.change.city)}</span>
                : <span key={i}>{part}</span>)}
        </span>
      </h1>}

      {panel && (
        <div className="panel">
          <Suspense fallback={<p className="note">…</p>}>
            {panel === 'date' && <DatePicker onDone={() => close()} />}
            {panel === 'time' && <TimePicker onDone={() => close()} />}
            {panel === 'city' && <CitySearch onDone={() => close()} />}
          </Suspense>
        </div>
      )}

      {!panel && ask === 'ask' && (
        <div className="under" data-solid="">
          <button type="button" className="cta" data-form="date" onClick={open('date')}>{t.ask.pick}</button>
          <button type="button" className="link" onClick={() => showNow()}>{t.ask.today}</button>
          <button type="button" className="link" onClick={() => startGift()}>{t.gift.friend}</button>
        </div>
      )}
      {!panel && ask !== 'ask' && (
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
              <p className="note">{dayAt(shown) ? t.day.text(tenseOf(shown.utc)) : t.day.turned}</p>
              <button type="button" className="cta" onClick={toggleSun}>{sunRemoved ? t.day.restore : t.day.remove}</button>
            </div>
          )}
          {!pending && !spinning && shown.place.lat < 0 && !daylight && <p className="note">{t.noPole}</p>}
          {/* Место держим заранее, чтобы на телефоне горизонт не сдвинулся, когда ссылка проступит. */}
          {star && (spinning || (!pending && !lit)) && (
            <button type="button" className="link star-link" data-on={(!spinning && !pending && reveal >= 4) || undefined} onClick={onStar}>{t.ask.star}</button>
          )}
        </div>
      )}
    </div>
  );
}
