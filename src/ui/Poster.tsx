import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { CustomEase } from 'gsap/CustomEase';
import { gazeToQuat, ZENITH } from '../astro/project';
import { altitude, apply, horizonMatrix } from '../astro/sky';
import { bodyVec } from '../astro/bodies';
import { toIso } from '../astro/time';
import { clock, dateWords } from '../content';
import { EDITIONS, type EditionId } from '../poster/editions';
import { drawScene, fontsFor, measure, milkyMap, toBlob } from '../poster/render';
import { buildScene, type Scene } from '../poster/scene';
import type { Vec3 } from '../astro/sky';
import { engine } from '../gl/engine';
import { placeName, restoreView, useSky, useT } from '../store/sky';

gsap.registerPlugin(Flip, CustomEase);
CustomEase.create('land', '0.22,1,0.36,1');

const SHEET = 1414.33, STORY = 1777.78, MAX = 60;
const letters = new Intl.Segmenter();
const count = (s: string) => [...letters.segment(s)].length;
const cut = (s: string) => [...letters.segment(s.replace(/[\r\n]+/g, ' '))].slice(0, MAX).map((x) => x.segment).join('');

/** Плакат: небо сжимается в круг и ложится на лист. */
export function Poster() {
  const t = useT();
  const { lang, shown, set } = useSky();
  const [edition, setEdition] = useState<EditionId>('night');
  const [line, setLine] = useState('');
  const [figures, setFigures] = useState(false);
  const [sign, setSign] = useState(true);
  const [milky, setMilky] = useState<((v: Vec3) => number) | null>(null);
  const [fonts, setFonts] = useState(0);
  const [stage, setStage] = useState<'lift' | 'sheet' | 'done'>(engine.reduced ? 'done' : 'lift');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  const { utc, place } = shown;
  const day = useMemo(() => altitude(apply(horizonMatrix(utc, place.lat, place.lon), bodyVec('sun', utc, place.lat, place.lon))) > -0.8, [utc, place]);
  const scene = (height: number): Scene => buildScene({
    utc, lat: place.lat, lon: place.lon, stars: engine.stars, milky, edition: EDITIONS[edition], figures, sign, line, height, measure,
    date: dateWords(shown.local, lang), place: placeName(place, lang),
    time: clock(shown.local) + (shown.approx ? `, ${t.poster.approx}` : '') + (day ? `, ${t.poster.day}` : ''),
    coords: `${Math.abs(place.lat).toFixed(3)}° ${place.lat < 0 ? 'S' : 'N'}, ${Math.abs(place.lon).toFixed(3)}° ${place.lon < 0 ? 'W' : 'E'}`,
    site: (location.host + import.meta.env.BASE_URL).replace(/\/$/, ''),
  });

  useEffect(() => { milkyMap().then((m) => setMilky(() => m)); }, []);
  useEffect(() => { fontsFor(line + placeName(place, lang) + dateWords(shown.local, lang) + 'Сол түнҚқҒғҮүҰұІіӨөSol 0°N').then(() => setFonts((n) => n + 1)); }, [line, lang, shown, place]);

  // Лист перерисовываем только когда что-то поменялось.
  useEffect(() => {
    const draw = () => { const c = canvas.current; if (c?.clientWidth) drawScene(c, scene(SHEET), c.clientWidth * Math.min(2, devicePixelRatio || 1)); };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas.current!);
    return () => ro.disconnect();
  }, [edition, line, figures, sign, milky, fonts, lang, shown]);

  // Небо ложится: сначала взгляд уходит в зенит, потом круг летит на лист.
  useEffect(() => {
    engine.paused.add('poster');
    if (engine.reduced) return;
    engine.setTime(utc);
    engine.lookAt((w, h) => ({ q: gazeToQuat(ZENITH), S: Math.min(w * 0.94, h * 0.88) / 4, cx: w / 2, cy: h / 2 }), 1000);
    const id = window.setTimeout(() => {
      let live = false; // при подписке приходит старый кадр, а его на холсте уже нет
      const off = engine.onFrame((f) => {
        if (!live || f.utc !== utc) return;
        // Сразу после отрисовки холст ещё не очищен: берём с него круг неба.
        const src = document.querySelector<HTMLCanvasElement>('.sky')!, d = disc.current!, R = f.proj.S * 2, k = src.width / f.width;
        d.width = d.height = Math.round(R * 2 * k);
        d.getContext('2d')!.drawImage(src, (f.proj.cx - R) * k, (f.proj.cy - R) * k, R * 2 * k, R * 2 * k, 0, 0, d.width, d.height);
        Object.assign(d.style, { width: `${R * 2}px`, height: `${R * 2}px`, left: `${f.proj.cx - R}px`, top: `${f.proj.cy - R}px` });
      });
      live = true;
      engine.invalidate();
      requestAnimationFrame(() => requestAnimationFrame(() => { off(); setStage('sheet'); }));
    }, 1040);
    return () => clearTimeout(id);
  }, []);

  useLayoutEffect(() => {
    if (stage !== 'sheet') return;
    const d = disc.current!, s = sheet.current!.getBoundingClientRect(), k = s.width / 1000, { disc: c } = scene(SHEET);
    const from = Flip.getState(d);
    Object.assign(d.style, { left: `${s.left + (c.x - c.r) * k}px`, top: `${s.top + (c.y - c.r) * k}px`, width: `${c.r * 2 * k}px`, height: `${c.r * 2 * k}px` });
    const tl = gsap.timeline({ onComplete: () => setStage('done') });
    tl.add(Flip.from(from, { duration: 0.95, ease: 'land', scale: true }), 0)
      .fromTo(sheet.current, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.6, ease: 'land' }, 0.18)
      .to(d, { opacity: 0, duration: 0.35, ease: 'none' }, 0.72);
    return () => { tl.kill(); };
  }, [stage === 'sheet']);

  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    root.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); engine.paused.delete('poster'); engine.wake(); requestAnimationFrame(() => from?.focus?.()); };
  }, []);
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    root.current!.dataset.leave = '';
    restoreView();
    window.setTimeout(() => set({ mode: 'sky' }), 240);
  };

  const save = async (kind: 'png' | 'svg' | 'story') => {
    setBusy(kind); setNote('');
    try {
      await fontsFor(line);
      await new Promise((r) => setTimeout(r, 30)); // даём кнопке показать, что мы заняты
      const sc = scene(kind === 'story' ? STORY : SHEET), title = t.poster.sheet(dateWords(shown.local, lang), placeName(place, lang));
      let blob: Blob;
      if (kind === 'svg') {
        const { toSvg } = await import('../poster/svg');
        blob = new Blob([await toSvg(sc, title, measure)], { type: 'image/svg+xml' });
      } else {
        const c = document.createElement('canvas');
        drawScene(c, sc, kind === 'story' ? 1080 : 3000);
        blob = await toBlob(c);
        c.width = c.height = 0;
      }
      const name = `sol-tun-${toIso(shown.local).slice(0, 10)}${kind === 'story' ? '-story' : ''}.${kind === 'svg' ? 'svg' : 'png'}`;
      const file = new File([blob], name, { type: blob.type });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); setNote(t.poster.done); setBusy(''); return; }
        catch (e) { if ((e as Error).name === 'AbortError') { setBusy(''); return; } }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.append(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setNote(t.poster.done);
    } catch { setNote(t.poster.fail); }
    setBusy('');
  };

  const left = MAX - count(line);
  return (
    <div ref={root} className="poster" data-stage={stage} role="dialog" aria-modal="true" aria-labelledby="poster-title" tabIndex={-1} data-lenis-prevent="">
      <div className="poster-in">
        <div ref={sheet} className="sheet"><canvas ref={canvas} role="img" aria-label={t.poster.sheet(dateWords(shown.local, lang), placeName(place, lang))} /></div>
        <div className="poster-side">
          <button type="button" className="link" onClick={close}>{t.poster.close}</button>
          <h2 id="poster-title">{t.poster.title}</h2>
          <fieldset>
            <legend>{t.poster.edition}</legend>
            {(['night', 'snow', 'cinnabar'] as const).map((id) => (
              <label key={id} className="edition">
                <input type="radio" name="edition" checked={edition === id} onChange={() => setEdition(id)} />
                <span className="swatch" style={{ background: EDITIONS[id].sheet, color: EDITIONS[id].accent }} />{t.poster[id]}
              </label>
            ))}
          </fieldset>
          {edition === 'snow' && <p className="hintline">{t.poster.snowNote}</p>}
          <div className="own picker">
            <label htmlFor="own-line">{t.poster.line}</label>
            <input id="own-line" type="text" value={line} placeholder={t.poster.linePh} autoComplete="off" onChange={(e) => setLine(cut(e.target.value))} aria-describedby="own-left" />
            <span id="own-left" className="hintline">{line ? t.poster.left(left) : ''}</span>
          </div>
          <div className="ticks">
            {place.lat > 0 && <label className="tick"><input type="checkbox" checked={figures} onChange={(e) => setFigures(e.target.checked)} />{t.poster.figures}</label>}
            <label className="tick"><input type="checkbox" checked={sign} onChange={(e) => setSign(e.target.checked)} />{t.poster.sign}</label>
          </div>
          <div className="saves">
            <button type="button" className="cta" disabled={!!busy} onClick={() => save('png')}>{busy === 'png' ? t.poster.busy : t.poster.savePng}</button>
            <button type="button" className="link" disabled={!!busy} onClick={() => save('svg')}>{busy === 'svg' ? t.poster.busy : t.poster.saveSvg}</button>
            <button type="button" className="link" disabled={!!busy} onClick={() => save('story')}>{busy === 'story' ? t.poster.busy : t.poster.saveStory}</button>
          </div>
          <p className="hintline" role="status">{note}</p>
        </div>
      </div>
      {stage !== 'done' && <canvas ref={disc} className="disc" aria-hidden="true" />}
    </div>
  );
}
