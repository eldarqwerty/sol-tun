import { POLE, TRAIL, TRAIL_W } from '../lib/mark';

/** Знак и название. */
export const Brand = () => (
  <a className="brand" href={import.meta.env.BASE_URL} lang="kk">
    <svg className="mark" viewBox="2.5 2.5 30 35" aria-hidden="true">
      <path d={TRAIL} fill="none" stroke="var(--robbers)" strokeWidth={TRAIL_W} strokeLinecap="round" />
      <path d={POLE} fill="var(--star)" />
    </svg>
    Сол түн
  </a>
);
