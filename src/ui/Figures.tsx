import { useEffect, useRef } from 'react';
import { apply } from '../astro/sky';
import { project } from '../astro/project';
import { figVec, HORSE_BOWL, ROBBERS_LINE, ROPE } from '../content/kazakhNames';
import { engine } from '../gl/engine';
import { useSky } from '../store/sky';

const LINES = { rope: ROPE.map(figVec), bowl: HORSE_BOWL.map(figVec), robbers: ROBBERS_LINE.map(figVec) };

/** Линии фигур: аркан с лошадьми и семь разбойников. Около звёзд линия прерывается, чтобы звезду было видно. */
export function Figures() {
  const svg = useRef<SVGSVGElement>(null);
  const reveal = useSky((s) => s.reveal);
  const mode = useSky((s) => s.mode);

  useEffect(() => {
    const paths = Object.fromEntries(Object.keys(LINES).map((k) => [k, svg.current!.querySelector<SVGPathElement>(`[data-line=${k}]`)!]));
    return engine.onFrame((f) => {
      const dim = Math.min(1, Math.max(0, (f.limit - 1.2) / 1.6)) * (f.lat > 0 ? 1 : 0);
      svg.current!.style.opacity = String(dim);
      if (!dim) return;
      for (const k of Object.keys(LINES) as (keyof typeof LINES)[]) {
        let d = '';
        const pts = LINES[k].map((v) => { const h = apply(f.M, v); return { ...project(f.proj, h), z: h[2] }; });
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1];
          if (!a.visible || !b.visible || a.z < 0.03 || b.z < 0.03) continue; // за сопками не рисуем
          const l = Math.hypot(b.x - a.x, b.y - a.y), g = Math.min(7, l * 0.2) / (l || 1);
          const x = (t: number) => (a.x + (b.x - a.x) * t).toFixed(1), y = (t: number) => (a.y + (b.y - a.y) * t).toFixed(1);
          d += `M${x(g)} ${y(g)}L${x(1 - g)} ${y(1 - g)}`;
        }
        paths[k].setAttribute('d', d);
      }
    });
  }, []);

  return (
    <svg ref={svg} className="figures" aria-hidden="true" data-mode={mode}>
      <path data-line="rope" className="rope" data-on={reveal >= 2 || undefined} />
      <path data-line="bowl" className="rope bowl" data-on={reveal >= 2 || undefined} />
      <path data-line="robbers" className="gang" data-on={reveal >= 3 || undefined} />
    </svg>
  );
}
