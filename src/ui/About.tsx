import { useEffect, useRef } from 'react';
import { useSky, useT } from '../store/sky';
import { engine } from '../gl/engine';

/** Источники, точность, приватность. */
export function About() {
  const t = useT();
  const set = useSky((s) => s.set);
  const root = useRef<HTMLDivElement>(null);
  const close = () => set({ mode: 'sky' });
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    engine.paused.add('about');
    root.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); engine.paused.delete('about'); engine.wake(); requestAnimationFrame(() => from?.focus?.()); };
  }, []);
  return (
    <div ref={root} className="about" role="dialog" aria-modal="true" aria-labelledby="about-title" tabIndex={-1} data-lenis-prevent="">
      <div className="about-in">
        <button type="button" className="link" onClick={close}>{t.about.back}</button>
        <h2 id="about-title">{t.about.title}</h2>
        <p>{t.about.privacy}</p>
        <p>{t.about.names}</p>
        <p>{t.about.accuracy}</p>
        <h3>{t.about.dataTitle}</h3>
        <ul>
          {t.about.data.map(([what, who, url]) => <li key={what}><a href={url} target="_blank" rel="noreferrer">{what}</a><span>{who}</span></li>)}
        </ul>
      </div>
    </div>
  );
}
