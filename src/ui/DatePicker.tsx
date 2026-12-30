import { useEffect, useId, useRef, useState } from 'react';
import { daysInMonth, YEAR_MAX, YEAR_MIN } from '../astro/time';
import { monthNames } from '../content';
import { useSky, useT } from '../store/sky';

interface WheelProps { label: string; items: string[]; value: number; onChange: (i: number) => void; wide?: boolean }
const ROW = 44;

/** Колонка выбора: крутится пальцем, стрелками или набором цифр. */
function Wheel({ label, items, value, onChange, wide }: WheelProps) {
  const el = useRef<HTMLUListElement>(null);
  const timer = useRef(0);
  const typed = useRef({ s: '', t: 0 });
  const own = useRef(false);
  const id = useId();
  useEffect(() => {
    const e = el.current!;
    if (Math.round(e.scrollTop / ROW) !== value) { own.current = true; e.scrollTop = value * ROW; }
  }, [value, items.length]);
  // «Готово» могут нажать, пока колонка ещё докатывается.
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (i: number) => onChange(Math.min(items.length - 1, Math.max(0, i)));
  const latest = useRef({ value, pick, long: false });
  latest.current = { value, pick, long: items.length > 60 };
  // Колесо мыши: щелчок это одна строка. Тачпад шлёт мелкие шаги, их копим до строки.
  useEffect(() => {
    let sum = 0, at = 0;
    const turn = (e: Event) => {
      const d = (e as CustomEvent<number>).detail, now = performance.now(), quick = now - at < 70, { value: v, pick: go, long } = latest.current;
      at = now;
      let n = 0;
      if (Math.abs(d) >= 50) { n = Math.sign(d) * (long && quick ? 4 : 1); sum = 0; } else { sum += d; n = Math.trunc(sum / ROW); sum -= n * ROW; }
      if (n) go(v + n);
    };
    const u = el.current!;
    u.addEventListener('turn', turn);
    return () => u.removeEventListener('turn', turn);
  }, []);
  return (
    <div className={`wheel${wide ? ' wheel-wide' : ''}`}>
      <span id={id} className="wheel-label">{label}</span>
      <ul
        ref={el} role="listbox" tabIndex={0} aria-labelledby={id} aria-activedescendant={`${id}-${value}`}
        onScroll={() => {
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            if (own.current) { own.current = false; return; }
            const i = Math.round(el.current!.scrollTop / ROW);
            if (i !== value) pick(i);
          }, 90);
        }}
        onKeyDown={(e) => {
          const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key];
          if (step) { e.preventDefault(); pick(value + step); return; }
          if (/^\d$/.test(e.key)) {
            const now = Date.now();
            typed.current = { s: now - typed.current.t < 1200 ? typed.current.s + e.key : e.key, t: now };
            const n = +typed.current.s;
            const i = items.findIndex((x) => +x === n);
            if (i >= 0) pick(i); else if (Number.isNaN(+items[0]) && n >= 1 && n <= items.length) pick(n - 1);
          }
        }}
      >
        <li aria-hidden="true" className="wheel-pad" />
        {items.map((x, i) => (
          <li key={x} id={`${id}-${i}`} role="option" aria-selected={i === value} onClick={() => pick(i)}>{x}</li>
        ))}
        <li aria-hidden="true" className="wheel-pad" />
      </ul>
    </div>
  );
}

const p2 = (n: number) => String(n).padStart(2, '0');
const YEARS = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, i) => String(YEAR_MIN + i));

export function DatePicker({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { lang, draft: { local }, edit } = useSky();
  const months = monthNames(lang);
  const text = `${p2(local.d)}.${p2(local.m)}.${local.y}`;
  const [typed, setTyped] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const id = useId();

  const put = (y: number, m: number, d: number) => edit({ local: { ...local, y, m, d: Math.min(d, daysInMonth(y, m)) } });
  const type = (raw: string) => {
    // Точки ставим сами: можно просто набрать восемь цифр.
    const n = raw.replace(/\D/g, '').slice(0, 8);
    const s = /[.\-/ ]/.test(raw) ? raw.replace(/[-/ ]/g, '.').slice(0, 10) : [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('.');
    setTyped(s);
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
    if (!m) { setBad(false); return; }
    const [d, mo, y] = m.slice(1).map(Number);
    const ok = y >= YEAR_MIN && y <= YEAR_MAX && mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
    setBad(!ok);
    if (ok) edit({ local: { ...local, y, m: mo, d } });
  };

  return (
    <div className="picker" role="group" aria-label={t.date.title}>
      <div className="typed">
        <label htmlFor={id}>{t.date.type}</label>
        <input id={id} inputMode="numeric" autoComplete="off" autoFocus={matchMedia('(pointer: fine)').matches} value={typed ?? text} aria-invalid={bad}
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => type(e.target.value)} onBlur={() => { if (!bad) setTyped(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !bad) onDone(); }} />
        {bad && <p className="note" role="alert">{t.date.bad}</p>}
      </div>
      <div className="wheels">
        <Wheel label={t.date.day} items={Array.from({ length: daysInMonth(local.y, local.m) }, (_, i) => String(i + 1))} value={local.d - 1} onChange={(i) => { setTyped(null); put(local.y, local.m, i + 1); }} />
        <Wheel wide label={t.date.month} items={months} value={local.m - 1} onChange={(i) => { setTyped(null); put(local.y, i + 1, local.d); }} />
        <Wheel label={t.date.year} items={YEARS} value={local.y - YEAR_MIN} onChange={(i) => { setTyped(null); put(YEAR_MIN + i, local.m, local.d); }} />
      </div>
      <button type="button" className="cta cta-small" onClick={onDone}>{t.date.done}</button>
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => p2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => p2(i));

export function TimePicker({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { draft: { local, approx }, edit } = useSky();
  return (
    <div className="picker" role="group" aria-label={t.time.title}>
      <div className="wheels">
        <Wheel label={t.time.hours} items={HOURS} value={local.h} onChange={(h) => edit({ approx: false, local: { ...local, h } })} />
        <Wheel label={t.time.minutes} items={MINUTES} value={local.mi} onChange={(mi) => edit({ approx: false, local: { ...local, mi } })} />
      </div>
      <div className="row">
        <button type="button" className="cta cta-small" onClick={onDone}>{t.date.done}</button>
        <button type="button" className="link" aria-pressed={approx} onClick={() => { edit({ approx: true, local: { ...local, h: 23, mi: 0 } }); onDone(); }}>{t.unsure}</button>
      </div>
    </div>
  );
}
