import { useEffect, useRef, useState } from 'react';
import { clock, dateWords } from '../content';
import { engine } from '../gl/engine';
import { count } from '../lib/letters';
import { name, pack, SAY_MAX, words } from '../store/gift';
import { hashOf, homeView, placeName, startGift, unwrap, useSky, useT } from '../store/sky';

/** Подарить небо: кому, пара слов и ссылка. */
export function Give() {
  const t = useT(), g = t.gift;
  const { lang, shown, live, draftGift: gift, set } = useSky();
  const root = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<'' | 'ok' | 'fail'>('');
  const put = (p: Partial<typeof gift>) => { setNote(''); set({ draftGift: { ...gift, ...p } }); };
  const close = () => set({ mode: 'sky' });
  const url = location.origin + location.pathname + hashOf(shown, homeView(shown.place)) + '&g=' + pack(gift);
  const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    engine.paused.add('gift');
    root.current!.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); engine.paused.delete('gift'); engine.wake(); requestAnimationFrame(() => { if (useSky.getState().mode === 'sky' && !useSky.getState().panel) from?.focus?.(); }); };
  }, []);

  const copy = async () => { try { await navigator.clipboard.writeText(url); setNote('ok'); } catch { setNote('fail'); } };
  const send = async () => {
    try { await navigator.share({ text: g.message(name(gift.to).trim()), url }); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); }
  };

  return (
    <div ref={root} className="about give" role="dialog" aria-modal="true" aria-labelledby="give-title" tabIndex={-1} data-lenis-prevent="">
      <div className="about-in">
        <button type="button" className="link" onClick={close}>{t.about.back}</button>
        <h2 id="give-title">{g.title}</h2>
        {live ? (
          <>
            <p>{g.now}</p>
            <button type="button" className="cta" onClick={() => startGift()}>{t.ask.pick}</button>
          </>
        ) : (
          <>
            <p>{g.lead}</p>
            <p className="give-night">{dateWords(shown.local, lang)}{shown.approx ? '' : `, ${clock(shown.local)}`}, {placeName(shown.place, lang)} <button type="button" className="link" onClick={() => startGift(true)}>{t.change.date}</button></p>
            <div className="give-names">
              <div className="picker"><label htmlFor="give-to">{g.to}</label><input id="give-to" type="text" autoComplete="off" value={gift.to} placeholder={g.toPh} onChange={(e) => put({ to: name(e.target.value) })} /></div>
              <div className="picker"><label htmlFor="give-by">{g.by}</label><input id="give-by" type="text" autoComplete="off" value={gift.by} placeholder={g.byPh} onChange={(e) => put({ by: name(e.target.value) })} /></div>
            </div>
            <div className="picker give-say">
              <label htmlFor="give-say">{g.say}</label>
              <textarea id="give-say" rows={3} value={gift.say} placeholder={g.sayPh} aria-describedby="give-left" onChange={(e) => put({ say: words(e.target.value) })} />
              <span id="give-left" className="hintline">{gift.say ? t.poster.left(SAY_MAX - count(gift.say)) : ''}</span>
            </div>
            <label className="tick"><input type="checkbox" checked={gift.birth} onChange={(e) => put({ birth: e.target.checked })} />{g.birth}</label>
            <div className="give-acts">
              {canShare && <button type="button" className="cta" onClick={send}>{g.send}</button>}
              <button type="button" className={canShare ? 'link' : 'cta'} onClick={copy}>{t.actions.link}</button>
              <button type="button" className="link" onClick={() => void unwrap(shown, gift, true)}>{g.preview}</button>
            </div>
            <p className="note" role="status">{note === 'ok' ? g.copied : note === 'fail' ? g.manual : ''}</p>
            {note === 'fail' && <div className="picker"><input type="text" readOnly aria-label={t.actions.link} value={url} autoFocus onFocus={(e) => e.currentTarget.select()} /></div>}
            <p className="hintline">{g.privacy}</p>
          </>
        )}
      </div>
    </div>
  );
}
