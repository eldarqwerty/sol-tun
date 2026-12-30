import { useEffect, useRef } from 'react';
import { HOUR, SIDEREAL } from '../astro/sky';
import { engine } from '../gl/engine';

/** Название и знак: Темірқазық стоит, а следы звёзд идут вокруг него вместе с небом. */
export function Brand() {
  const turn = useRef<SVGGElement>(null);
  useEffect(() => {
    let was = NaN;
    return engine.onFrame((f) => {
      // Небо на севере идёт против часовой стрелки. Полградуса на таком знаке не видно.
      const a = Math.round(((-(f.utc / HOUR) * SIDEREAL) % 360) * 2) / 2;
      if (a !== was) turn.current?.setAttribute('transform', `rotate(${(was = a)} 20 20)`);
    });
  }, []);
  return (
    <a className="brand" href={import.meta.env.BASE_URL} lang="kk">
      <svg className="mark" viewBox="0 0 40 40" aria-hidden="true">
        <g ref={turn} fill="none" strokeWidth="1.8" strokeLinecap="round">
          <path stroke="var(--robbers)" d="M37 20A17 17 0 0 1 11.5 34.7" />
          <path stroke="var(--star)" d="M5.3 11.5A17 17 0 0 1 25.8 4" />
          <path stroke="var(--horses)" d="M11 23.3A9.6 9.6 0 0 1 21.7 10.6" />
        </g>
        <path fill="var(--star)" d="M20 13.8Q20.7 19.3 26.2 20Q20.7 20.7 20 26.2Q19.3 20.7 13.8 20Q19.3 19.3 20 13.8Z" />
      </svg>
      Сол түн
    </a>
  );
}
