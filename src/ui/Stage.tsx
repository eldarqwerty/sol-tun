import { useEffect, useRef } from 'react';
import { engine } from '../gl/engine';
import { useSky, useT } from '../store/sky';
import { probe } from './hover';

/** Холст и всё, что делает рука: тянуть, приближать, наводить. */
export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const t = useT();

  useEffect(() => {
    const el = canvas.current!;
    engine.attach(el).then(() => useSky.setState({ full: engine.renderer!.full }));
    const g = area.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch = 0, start = { x: 0, y: 0, t: 0 }, moved = 0;
    const pos = (e: { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY });
    const busy = () => { const s = useSky.getState(); return s.mode === 'poster' || s.mode === 'about'; };

    const down = (e: PointerEvent) => {
      if (busy() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      fingers.set(e.pointerId, pos(e));
      g.setPointerCapture(e.pointerId);
      if (fingers.size === 1) {
        start = { ...pos(e), t: performance.now() };
        moved = 0;
        engine.grab(e.clientX, e.clientY);
        g.dataset.grab = '';
      } else if (fingers.size === 2) {
        engine.release();
        engine.omega = 0;
        const [a, b] = [...fingers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && !busy()) probe(e.clientX, e.clientY, false);
        return;
      }
      const events = e.getCoalescedEvents?.() ?? [];
      if (fingers.size === 1) {
        moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
        for (const c of events.length ? events : [e]) engine.drag(c.clientX, c.clientY);
        if (moved > 6) { probe(-1, -1, false); if (!useSky.getState().touched) useSky.setState({ touched: true }); }
      }
      fingers.set(e.pointerId, pos(e));
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) engine.zoomBy(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2, true);
        pinch = d;
      }
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size === 0) {
        engine.release();
        delete g.dataset.grab;
        if (moved < 6 && performance.now() - start.t < 400 && e.type === 'pointerup') probe(e.clientX, e.clientY, true);
      } else if (fingers.size === 1) {
        const [p] = fingers.values();
        engine.grab(p.x, p.y);
      }
    };
    const wheel = (e: WheelEvent) => {
      if (busy()) return;
      // Над нижней третью и во время чтения фактов колесо листает страницу.
      const low = e.clientY > innerHeight * 0.7 || scrollY > 4;
      if (low && !e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      engine.zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY);
    };
    const leave = () => probe(-1, -1, false);
    g.addEventListener('pointerdown', down);
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
    g.addEventListener('pointerleave', leave);
    g.addEventListener('wheel', wheel, { passive: false });
    return () => {
      g.removeEventListener('pointerdown', down);
      g.removeEventListener('pointermove', move);
      g.removeEventListener('pointerup', up);
      g.removeEventListener('pointercancel', up);
      g.removeEventListener('pointerleave', leave);
      g.removeEventListener('wheel', wheel);
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="sky" aria-hidden="true" />
      <div ref={area} className="grab" tabIndex={0} role="application" aria-label={t.aria.sky} data-sky="" />
    </>
  );
}
