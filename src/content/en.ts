import type { Content } from './index';
import type { MoonPhaseName, PlanetId } from '../astro/bodies';
import type { Tense } from './ru';

const v = (t: Tense, past: string, now: string, future: string) => (t === 'past' ? past : t === 'now' ? now : future);
const planets: Record<PlanetId, string> = { venus: 'Venus', jupiter: 'Jupiter', mars: 'Mars', saturn: 'Saturn', mercury: 'Mercury' };
const phases: Record<MoonPhaseName, string> = {
  new: 'new', waxingCrescent: 'a young, thin crescent', firstQuarter: 'at first quarter, exactly half', waxingGibbous: 'waxing, more than half',
  nearFull: 'almost full', full: 'full', waningGibbous: 'waning, more than half', lastQuarter: 'at last quarter, exactly half', waningCrescent: 'an old, thin crescent',
};

export const en: Content = {
  title: 'Сол түн. The sky on that night',
  description: 'Enter a date, a time and a city. See the real starry sky over that place at that minute, turn it by hand and save it as a poster.',
  langName: 'Eng',
  langLabel: 'Language',
  sound: 'Sound',
  volume: 'Volume',
  sentence: { pre: 'The sky on', line: (city) => ['at ', 'TIME', city ? ', over ' : ', over the point ', 'CITY'] },
  /** Первый экран и то, что проступает после него. */
  ask: { question: 'What was the sky like the night you were born?', pick: 'Choose a date', today: 'See the sky right now', star: 'Find your star' },
  change: { date: 'Change the date', time: 'Change the time', city: 'Change the city' },
  unsure: 'I don’t remember exactly',
  unsureOn: 'Approximate time',
  show: 'Show that night',
  gap: 'The clocks went forward that night and this hour never happened. Showing one hour later.',
  hint: 'Drag the sky and time will move',
  backBtn: 'Back to the chosen minute',
  backShort: 'Back',
  nowBtn: 'Go to the present moment',
  nowShort: 'Now',
  actions: {
    more: 'More',
    lie: 'Lie on the grass', stand: 'Stand up', trails: 'Trails', chase: 'Show the chase', poster: 'Make a poster',
    facts: (t) => v(t, 'What happened that night', 'What is happening now', 'What will happen that night'), link: 'Copy link', linkShort: 'Link', copied: 'Link copied', copyFail: 'Copy the address from the browser bar',
  },
  trailHours: (h) => (h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : 'off'),
  day: {
    text: (t) => v(t, 'It was daylight. The stars were in their places, but the Sun was hiding them.', 'It is daylight. The stars are in their places, but the Sun is hiding them.', 'It will be daylight. The stars will be in their places, but the Sun will hide them.'),
    /** Выбрана ночь, но небо докрутили до дня. */
    turned: 'The sky has turned round to daytime. The stars are in their places, but the Sun is hiding them.',
    remove: 'Remove the Sun', restore: 'Bring the Sun back',
  },
  noPole: 'The iron stake can’t be seen from here',
  compass: { n: 'north', e: 'east', s: 'south', w: 'west' },
  turn: { label: 'Compass directions', n: 'Turn north', e: 'Turn east', s: 'Turn south', w: 'Turn west' },
  compassNote: 'When you look up, east is on the left',
  date: { title: 'Date', type: 'Type it: day, month, year', day: 'Day', month: 'Month', year: 'Year', done: 'Done', bad: 'There is no such day. Years run from 1900 to 2100.' },
  time: { title: 'Time', hours: 'Hours', minutes: 'Minutes' },
  city: {
    title: 'City', placeholder: 'City', loading: 'Loading cities', none: 'That city isn’t on the list. Enter coordinates:',
    byCoords: 'Enter coordinates', lat: 'Latitude', lon: 'Longitude', use: 'Use this place', bad: 'Latitude from −90 to 90, longitude from −180 to 180.', fail: 'The city list didn’t load. Enter coordinates:',
    results: (n) => `Found: ${n}`,
  },
  chase: {
    lines: [
      'Temirqazyq, the iron stake. It barely moves, and the whole sky walks around it.',
      'Two horses are tied to it, Aqbozat and Kökbozat.',
      'Seven robbers follow them, Zhetiqaraqshy. They want to steal the horses.',
      'They ride all night and never catch up: the sky turns as one, and the distance between them stays the same.',
    ],
    stop: 'Finish', next: 'Next', again: 'Once more',
  },
  star: { ly: (n) => `${n} light-years`, lyFar: (n) => `about ${n} light-years`, close: 'Close', planet: 'planet', moon: 'Moon', sun: 'Sun' },
  planets,
  dirs: ['in the north', 'in the north-east', 'in the east', 'in the south-east', 'in the south', 'in the south-west', 'in the west', 'in the north-west'],
  facts: {
    title: (t) => v(t, 'What happened that night', 'What is happening now', 'What will happen that night'),
    moon: (t, p, pct) => `The Moon ${v(t, 'was', 'is', 'will be')} ${phases[p]}, ${pct}% lit.`,
    moonLook: (dir) => `(You can look right now: it is ${dir}.)`,
    moonDown: (t) => v(t, 'At that minute it was below the horizon.', 'It is below the horizon now.', 'At that minute it will be below the horizon.'),
    planet: (t, p, dir, low) => `${planets[p]} ${v(t, 'stood', 'stands', 'will stand')} ${dir}${low ? ', low over the steppe' : ''}.`,
    noPlanets: (t) => v(t, 'No planets were visible at that minute.', 'No planets are visible now.', 'No planets will be visible at that minute.'),
    sun: (t, set, rise) => `The Sun ${v(t, 'set', 'sets', 'will set')} at ${set} and ${v(t, 'rose', 'rises', 'will rise')} at ${rise}.`,
    sunDay: (t, rise, set) => `The Sun ${v(t, 'rose', 'rises', 'will rise')} at ${rise} and ${v(t, 'set', 'sets', 'will set')} at ${set}.`,
    polarDay: (t) => v(t, 'The Sun didn’t set: it was polar day.', 'The Sun doesn’t set: it is polar day.', 'The Sun won’t set: it will be polar day.'),
    polarNight: (t) => v(t, 'The Sun didn’t rise: it was polar night.', 'The Sun doesn’t rise: it is polar night.', 'The Sun won’t rise: it will be polar night.'),
    pole: (t, alt) => `Temirqazyq ${v(t, 'stood', 'stands', 'will stand')} ${alt}° high.`,
    poleWhy: (city) => `That is almost exactly the latitude of ${city}: the height of the stake tells you how far you are from the equator.`,
    poleLow: 'The stake lies right on the horizon: you are at the equator.',
    poleNone: (deg) => `The iron stake can’t be seen from here. It is ${deg}° below the horizon: you are in the southern hemisphere, and the sky turns around the other pole.`,
    names: 'Different regions had different names for these stars.',
    back: 'Back to the sky',
  },
  yourStar: {
    title: 'Your star',
    dist: (name, ly) => `${name}. It is about ${ly} light-years away.`,
    light: (gap, birth) => {
      const m = Math.round(gap * 12), y = Math.floor(gap), n = `${y} ${y === 1 ? 'year' : 'years'}`;
      const when = birth
        ? m < 1 ? 'just as you were born' : m < 4 ? 'when you were a couple of months old' : m < 12 ? 'when you were several months old' : `when you were ${n} old`
        : m < 1 ? 'almost on that very night' : m < 4 ? 'a couple of months after that night' : m < 12 ? 'several months after that night' : `${n} after that night`;
      return `The light you will see this evening left it ${when}.`;
    },
    where: (dir, alt) => `Right now it is ${dir}, ${alt}° high.`,
    day: 'It is daylight now, so you can’t see it.',
    rises: (time, tomorrow) => `Right now it is below the horizon. It rises ${tomorrow ? 'tomorrow ' : ''}at ${time}.`,
    never: 'It never rises above the horizon here. To see it, travel south.',
    neverNorth: 'It never rises above the horizon here. To see it, travel north.',
    find: 'Show it in the sky',
    birthday: 'This is the day I was born',
  },
  gift: {
    act: 'Give to a friend', friend: 'Give a sky to a friend',
    title: 'Give this sky', lead: 'Your friend opens the link and the sky turns to this night by itself. Then they see a star and your words.',
    now: 'The sky on screen is the sky right now. Choose a date, for example your friend’s birthday.',
    to: 'To', toPh: 'For example, Aisha', by: 'From', byPh: 'Your name', say: 'Your words', sayPh: 'A few warm words', birth: 'This is a birthday',
    send: 'Send', preview: 'See it as your friend will', copied: 'Link copied. Now send it to your friend.', manual: 'Copy this link and send it to your friend:',
    privacy: 'The names and the words live only inside the link. Whoever has it can read them.',
    message: (to) => (to ? `${to}, someone gave you a sky` : 'Someone gave you a sky'),
    cover: (to) => (to ? `${to}, someone gave you a sky` : 'Someone gave you a sky'), from: (by) => `From: ${by}`,
    open: 'Open', back: 'Back to the gift', stay: 'Stay under this sky', yours: 'This sky is yours.',
    night: (t, date, time, city) => `${v(t, 'This was the sky', 'This is the sky', 'This will be the sky')} on ${date}${time ? ` at ${time}` : ''} over ${city}.`,
    day: 'It was daylight, and the Sun was hiding the stars. We took it away.',
  },
  poster: {
    title: 'Poster',
    line: 'Your own line', linePh: 'For example, names or a place', left: (n) => `${n} left`,
    figures: 'Drawings instead of lines', sign: 'Title and site address at the bottom',
    savePng: 'Download PNG for print', saveSvg: 'SVG for a print shop', saveStory: 'PNG for stories', close: 'Back to the sky',
    busy: 'Drawing', done: 'Poster saved', fail: 'Couldn’t save it. Try again.',
    approx: 'approximate time', day: 'by day, behind the sunlight', sheet: (d, c) => `Poster: the sky on ${d}, ${c}`,
  },
  aria: {
    sky: 'Sky. Left and right arrows turn time, with Shift they turn you, up and down change the view, Enter opens the form.',
    summary: (city, date, time, seen, moon) => `The sky over ${city}, ${date}, ${time}. ${seen.length ? `Visible: ${seen.join(', ')}` : 'No planets are visible'}${moon === null ? '' : `, the Moon is ${moon}% lit`}.`,
  },
  about: {
    link: 'Sources', title: 'Sources', back: 'To the sky',
    privacy: 'We collect nothing. The date, the city and the words of a gift stay in your browser and in the link you send.',
    names: 'The Kazakh star names come from articles on el.kz, inform.kz, kazpravda.kz and e\u2011history.kz. Different regions had different names for these stars, and the sources disagree in places.',
    accuracy: 'Positions are computed with the astronomy-engine library. Refraction, proper motion of stars and terrain are not included: the hills on the horizon, the clouds, the snow and the New Year tree are drawn, and the site does not know the real weather.',
    dataTitle: 'Data and software',
    data: [
      ['Stars, names, lines, Milky Way', 'd3-celestial by Olaf Frohn, BSD-3-Clause', 'https://github.com/ofrohn/d3-celestial'],
      ['Distances to stars', 'Hipparcos, the new reduction (van Leeuwen 2007), ESA archive', 'https://www.cosmos.esa.int/web/hipparcos'],
      ['Cities', 'GeoNames via all-the-cities, CC BY 4.0', 'https://www.geonames.org'],
      ['Time zone from coordinates', '@photostructure/tz-lookup, CC0', 'https://github.com/photostructure/tz-lookup'],
      ['Sun, Moon, planets', 'astronomy-engine by Don Cross, MIT', 'https://github.com/cosinekitty/astronomy'],
      ['Typeface', 'Ysabeau Office by Christian Thalmann, SIL OFL 1.1', 'https://github.com/CatharsisFonts/Ysabeau'],
      ['Clock digits', 'React Bits, Counter', 'https://reactbits.dev'],
      ['Motion', 'GSAP, standard licence; Lenis, MIT', 'https://gsap.com'],
    ],
  },
};
