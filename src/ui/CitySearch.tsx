import { useEffect, useId, useMemo, useState } from 'react';
import { LOCALE } from '../content';
import { coordText, tzAt, useSky, useT, type Place } from '../store/sky';
import { find, KZ_REGIONS, loadCities, type CityRow, type Index } from './search';

export function CitySearch({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { lang, edit } = useSky();
  const [index, setIndex] = useState<Index | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const [manual, setManual] = useState(false);
  const id = useId();
  useEffect(() => { loadCities().then(setIndex, () => setFailed(true)); }, []);
  const found = useMemo(() => (index ? find(index, q, innerHeight < 700 ? 5 : 7) : []), [index, q]);
  const regions = useMemo(() => new Intl.DisplayNames(LOCALE[lang], { type: 'region' }), [lang]);

  const label = (c: CityRow) => (lang === 'kk' ? c.kk ?? c.ru ?? c.name : lang === 'ru' ? c.ru ?? c.name : c.name);
  const where = (c: CityRow) => {
    const own = c.country === 'KZ' && lang !== 'en' ? KZ_REGIONS[c.admin]?.[lang === 'ru' ? 0 : 1] : undefined;
    let country = c.country;
    try { country = regions.of(c.country) ?? c.country; } catch { /* код без имени */ }
    return [own ?? c.admin, country].filter((s) => s && s !== label(c)).join(', ');
  };
  const pick = async (c: CityRow) => {
    const place: Place = { lat: c.lat, lon: c.lon, tz: await tzAt(c.lat, c.lon), name: label(c), names: { ru: c.ru ?? c.name, kk: c.kk ?? c.ru ?? c.name, en: c.name } };
    edit({ place });
    onDone();
  };
  const none = !!index && !!q.trim() && !found.length;

  return (
    <div className="picker city">
      {!failed && (
        <>
          <label htmlFor={id} className="visually-hidden">{t.city.title}</label>
          <input
            id={id} className="city-input" autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={t.city.placeholder} value={q}
            role="combobox" aria-expanded={found.length > 0} aria-controls={`${id}-list`} aria-activedescendant={found[at] ? `${id}-${at}` : undefined}
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(found.length - 1, at + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)); }
              else if (e.key === 'Enter' && found[at]) { e.preventDefault(); void pick(found[at]); }
            }}
          />
          {!index && <p className="note" role="status">{t.city.loading}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={t.city.title} className="cities">
            {found.map((c, i) => (
              <li key={`${c.lat},${c.lon}`} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => void pick(c)}>
                <span>{label(c)}</span><small>{where(c)}</small>
              </li>
            ))}
          </ul>
          <p className="visually-hidden" role="status">{index && q ? t.city.results(found.length) : ''}</p>
        </>
      )}
      {none && <p className="note">{t.city.none}</p>}
      {failed && <p className="note">{t.city.fail}</p>}
      {none || failed || manual ? <Coords onDone={onDone} /> : <button type="button" className="link" onClick={() => setManual(true)}>{t.city.byCoords}</button>}
    </div>
  );
}

function Coords({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { edit } = useSky();
  const [lat, setLat] = useState(''), [lon, setLon] = useState(''), [bad, setBad] = useState(false);
  const a = useId(), b = useId();
  const num = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.').replace('−', '-')) : NaN);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const y = num(lat), x = num(lon);
    if (!(Math.abs(y) <= 90 && Math.abs(x) <= 180)) { setBad(true); return; }
    edit({ place: { lat: y, lon: x, tz: await tzAt(y, x), name: coordText(y, x), bare: true } });
    onDone();
  };
  return (
    <form className="coords" onSubmit={submit}>
      <div><label htmlFor={a}>{t.city.lat}</label><input id={a} inputMode="text" placeholder="47.783" value={lat} onChange={(e) => { setLat(e.target.value); setBad(false); }} /></div>
      <div><label htmlFor={b}>{t.city.lon}</label><input id={b} inputMode="text" placeholder="67.767" value={lon} onChange={(e) => { setLon(e.target.value); setBad(false); }} /></div>
      <button type="submit" className="cta cta-small">{t.city.use}</button>
      {bad && <p className="note" role="alert">{t.city.bad}</p>}
    </form>
  );
}
