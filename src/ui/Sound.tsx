import type { CSSProperties } from 'react';
import { setVolume, toggleSound, useSound } from '../sound/switch';
import { useT } from '../store/sky';

/** Выключатель с волной: молчит, и она ровная, звучит, и она тем выше, чем громче. Под ним ползунок. */
export function Sound() {
  const t = useT(), { on, can, volume } = useSound();
  if (!can) return null;
  return (
    <div className="sound-box">
      <button type="button" className="lang sound" data-sound="" aria-pressed={on} onClick={toggleSound}>
        <svg className="wave" viewBox="0 0 24 16" aria-hidden="true">
          <path style={{ transform: `scaleY(${on ? 0.12 + 0.88 * volume : 0.02})` }} vectorEffect="non-scaling-stroke" d="M1 8C2.8 1 4.7 1 6.5 8S10.2 15 12 8S15.7 1 17.5 8S21.2 15 23 8" />
        </svg>
        {t.sound}
      </button>
      {on && <input className="volume" type="range" min={0} max={100} step={5} value={Math.round(volume * 100)} aria-label={t.volume}
        style={{ '--fill': `${volume * 100}%` } as CSSProperties} onChange={(e) => setVolume(+e.target.value / 100)} />}
    </div>
  );
}
