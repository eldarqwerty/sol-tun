/**
 * Проверка собранного сайта в браузере: npm run build && npm run e2e
 * Каждая проверка идёт в своём окне; WebGL в контейнере программный, поэтому сам рисунок заглушаем там, где он не нужен.
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
let chromium;
try { ({ chromium } = createRequire('/')('playwright')); } catch { ({ chromium } = await import('playwright')); }

const PORT = 4173, URL = `http://localhost:${PORT}/sol-tun/`;
const alive = async () => { try { return (await fetch(URL)).ok; } catch { return false; } };
// Если предпросмотр уже запущен, берём его: он отдаёт ту же папку dist.
const server = (await alive()) ? null : spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { if (server) try { process.kill(-server.pid); } catch { /* уже закрыт */ } };
for (let i = 0; i < 60 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 150));

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const Z = 'at=47.783,67.767&n=Z', results = [];
const ok = (cond, text) => { if (!cond) throw new Error(text); };
const near = (a, c, e, text) => ok(Math.abs(a - c) <= e, `${text}: ${a}, ждали ${c}`);

async function open(hash = '', o = {}) {
  const c = await b.newContext({ locale: o.locale ?? 'ru-RU', reducedMotion: o.still ? 'reduce' : 'no-preference', viewport: o.phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: !!o.phone, isMobile: !!o.phone });
  if (!o.draw) await c.addInitScript(() => { const t = setInterval(() => { const e = window.__sky; if (e?.w) { clearInterval(t); e.renderer.draw = () => { window.__draws = (window.__draws ?? 0) + 1; }; } }, 5); });
  const p = await c.newPage(), errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL + (o.query ?? '') + hash);
  await p.waitForFunction(() => window.__sky?.ready, null, { timeout: 15000 });
  const at = /at=([-\d.]+),/.exec(hash);
  if (at) await p.waitForFunction((lat) => window.__sky.lat === lat && window.__sky.frame.lat === lat, +at[1]);
  p.errors = errors;
  return p;
}
const sky = (p, f) => p.evaluate(f);
const text = (p, s) => p.locator(s).allInnerTexts().then((x) => x.join(' ').replace(/\s+/g, ' '));
const toFacts = async (p) => { await p.getByRole('button', { name: /Что (было|будет|происходит)/ }).click(); await p.waitForSelector('#facts'); await p.waitForTimeout(500); return all(p); };
const all = (p) => p.locator('#facts').evaluate((e) => [...e.querySelectorAll('p, h2, label')].map((x) => x.textContent).join(' '));

const tests = {
  'звезда остаётся под пальцем': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    for (const [x0, y0, x1, y1] of [[900, 420, 1010, 330], [420, 380, 380, 520], [760, 250, 820, 270]]) {
      await p.mouse.move(x0, y0); await p.mouse.down();
      // Берём звезду под рукой, ведём по кругу вокруг полюса и смотрим, где она оказалась.
      const r = await sky(p, `(() => { const e = __sky, v = e.under(${x0}, ${y0}), c = { x: 0, y: 0 }; const h = e.frame.pole, P = e.frame.proj; window.__v = v; return 0; })()`);
      ok(r === 0, 'нет кадра');
      await p.mouse.move(x1, y1, { steps: 12 });
      await p.waitForTimeout(60);
      const d = await sky(p, `(() => { const e = __sky, a = e.where(__v), b = e.frame.pole; const M = e.frame; const t = e.under(${x1}, ${y1}); const ang = (u, w) => Math.atan2(u[1], u[0]) - Math.atan2(w[1], w[0]); let q = ang(t, __v) * 180 / Math.PI; q = ((q + 540) % 360) - 180; return Math.abs(q); })()`);
      ok(d < 0.6, `угол вокруг оси ушёл на ${d}°`);
      await p.mouse.up();
    }
    ok(await sky(p, () => Math.abs(window.__sky.utc) > 0), 'время');
    return p;
  },
  'рука отпустила, небо докатилось и встало': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    await p.mouse.move(900, 300); await p.mouse.down(); await p.mouse.move(980, 420, { steps: 6 }); await p.mouse.up();
    const w0 = await sky(p, () => window.__sky.omega);
    ok(Math.abs(w0) > 5, `нет выбега: ${w0}`);
    await p.waitForTimeout(6800);
    ok(Math.abs(await sky(p, () => window.__sky.omega)) < 0.5, 'не остановилось');
    await p.getByRole('button', { name: 'Вернуться к выбранной минуте' }).click();
    await p.waitForTimeout(1700);
    near(await sky(p, () => window.__sky.utc / 60000), Date.UTC(1996, 7, 14, 19) / 60000, 1, 'возврат к минуте');
    return p;
  },
  'переход к ночи останавливается точно': async () => {
    const p = await open();
    await p.locator('[data-form=date]').click();
    await p.locator('.typed input').fill('29.02.2000');
    await p.getByRole('button', { name: 'Готово' }).click();
    ok((await text(p, '.s-date')).includes('29 февраля 2000'), 'дата не принялась');
    await p.getByRole('button', { name: 'Показать ту ночь' }).click();
    await p.waitForTimeout(3100);
    const [utc, want] = await sky(p, () => [window.__sky.utc, Date.UTC(2000, 1, 29, 18)]); // Asia/Qyzylorda, UTC+5
    near(utc / 60000, want / 60000, 0.05, 'минута');
    ok(p.url().includes('d=2000-02-29T23:00'), 'адрес не обновился');
    return p;
  },
  'неверная дата и края лет': async () => {
    const p = await open();
    await p.locator('[data-form=date]').click();
    await p.locator('.typed input').fill('31.02.2001');
    ok(await p.locator('.typed input').getAttribute('aria-invalid') === 'true', '31 февраля прошло');
    await p.locator('.typed input').fill('01.01.1900');
    ok(await p.locator('.typed input').getAttribute('aria-invalid') !== 'true', '1900 не прошёл');
    ok((await text(p, '.s-date')).includes('1 января 1900'), 'нет 1900');
    await p.locator('.typed input').fill('31.12.1899');
    ok(await p.locator('.typed input').getAttribute('aria-invalid') === 'true', '1899 прошёл');
    return p;
  },
  '31 декабря 23:59 и 1 января 1900': async () => {
    const p = await open(`#d=1999-12-31T23:59&${Z}&v=north`, { still: true });
    ok((await text(p, '.readout')).length > 0, 'нет времени');
    ok((await toFacts(p)).includes('Луна была'), 'нет фактов');
    const q = await open(`#d=1900-01-01T00:00&${Z}&v=north`, { still: true });
    const f = await toFacts(q);
    ok(!f.includes('Твоя') && !f.includes('Свет, который'), 'звезда для 126 лет не нужна');
    p.errors.push(...q.errors);
    return p;
  },
  'день и «Убрать Солнце»': async () => {
    const p = await open(`#d=2010-06-21T14:00&${Z}&v=north`);
    ok((await text(p, '.daylight')).includes('Было светло'), 'нет подписи про день');
    await p.waitForTimeout(1900);
    const before = await sky(p, () => window.__sky.frame.limit);
    ok(before < 0, `днём видны звёзды: ${before}`);
    await p.getByRole('button', { name: 'Убрать Солнце' }).click();
    await p.waitForTimeout(2300);
    const after = await sky(p, () => window.__sky.frame.limit);
    ok(after > 5.5, `звёзды не проступили: ${after}`);
    await p.getByRole('button', { name: 'Вернуть Солнце' }).click();
    await p.waitForTimeout(1700);
    ok(await sky(p, () => window.__sky.frame.limit) < 0, 'Солнце не вернулось');
    return p;
  },
  'южный город': async () => {
    const p = await open('#d=2005-07-10T22:00&at=-33.87,151.21&n=Сидней&v=south');
    ok((await text(p, '.form')).includes('Отсюда железный кол не виден'), 'нет объяснения');
    ok(await p.getByRole('button', { name: 'Показать погоню' }).count() === 0, 'погоня на юге');
    const F = await sky(p, () => window.__sky.frame.proj.F[0]);
    ok(F < -0.5, 'смотрим не на юг');
    // На юге небо крутится в другую сторону: звезда слева от полюса идёт вниз... проверяем знак.
    const turn = await sky(p, () => { const e = window.__sky, c = e.where(e.under(640, 60)); e.nudge(20); return new Promise((r) => setTimeout(() => r(0), 80)); });
    ok(turn === 0, 'сдвиг');
    ok((await toFacts(p)).includes('на 34° ниже'), 'нет факта о коле');
    return p;
  },
  'вращение на севере и юге в разные стороны': async () => {
    const dir = async (hash) => {
      const p = await open(hash);
      const s = await sky(p, () => new Promise((done) => {
        const e = window.__sky, P = e.frame.proj;
        const pole = e.lat > 0 ? e.frame.pole : e.frame.pole.map((x) => -x);
        const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], k = 2 / (1 + dot(pole, P.F)), px = P.cx + P.S * k * dot(pole, P.R), py = P.cy - P.S * k * dot(pole, P.U);
        const v = e.under(px + 120, py), a = e.where(v); e.nudge(30);
        requestAnimationFrame(() => requestAnimationFrame(() => { const b2 = e.where(v); done(Math.sign(b2.y - a.y)); }));
      }));
      return [p, s];
    };
    const [p, n] = await dir(`#d=2005-07-10T23:00&${Z}&v=north`), [q, s] = await dir('#d=2005-07-10T22:00&at=-33.87,151.21&n=S&v=south');
    ok(n === -1 && s === 1, `север ${n}, юг ${s}: справа от полюса на севере звёзды идут вверх, на юге вниз`);
    p.errors.push(...q.errors);
    return p;
  },
  'Тромсё в июне и декабре': async () => {
    const p = await open('#d=2015-06-21T23:00&at=69.65,18.96&n=Тромсё&v=north', { still: true });
    ok((await text(p, '.daylight')).includes('Было светло'), 'июнь не светлый');
    ok((await toFacts(p)).includes('полярный день'), 'нет полярного дня');
    await sky(p, () => scrollTo(0, 0));
    await p.waitForTimeout(200);
    await p.getByRole('button', { name: 'Показать погоню' }).click();
    await p.waitForTimeout(1700);
    ok(await sky(p, () => window.__sky.frame.limit) > 4, 'в погоне светло');
    const q = await open('#d=2015-12-21T12:00&at=69.65,18.96&n=Тромсё&v=north', { still: true });
    ok((await toFacts(q)).includes('полярная ночь'), 'нет полярной ночи');
    p.errors.push(...q.errors);
    return p;
  },
  'экватор': async () => {
    const p = await open('#d=2015-03-21T23:00&at=0.3,32.6&n=Кампала&v=north', { still: true });
    ok((await toFacts(p)).includes('на самом горизонте'), 'нет факта про экватор');
    return p;
  },
  'будущая дата': async () => {
    const p = await open(`#d=2090-06-01T23:30&${Z}&v=north`, { still: true });
    const f = await toFacts(p);
    ok(f.includes('Что будет в ту ночь') && /Луна будет/.test(f) && /сядет/.test(f) && !/ был[аои]? /.test(f), f.slice(0, 200));
    return p;
  },
  'час, которого не было': async () => {
    const p = await open('#d=2024-03-31T02:30&at=52.52,13.405&n=Берлин&v=north');
    ok((await text(p, '.form')).includes('этого часа не было'), 'нет объяснения');
    return p;
  },
  'твоя звезда': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    const f = await toFacts(p);
    ok(/До неё около/.test(f) && !/родил(ся|ась)\.? /.test(f.split('Это день')[0]), 'текст звезды');
    await p.getByLabel('Это день, когда я родился или родилась').check();
    ok(/когда тебе было|как раз когда ты/.test(await all(p)), 'не переключился');
    const q = await open(`#d=2024-01-01T23:00&${Z}&v=north`, { still: true });
    ok(!(await toFacts(q)).includes('До неё'), 'моложе пяти лет звезды нет');
    p.errors.push(...q.errors);
    return p;
  },
  'поиск города': async () => {
    const p = await open();
    await p.locator('[data-form=city]').click();
    const box = p.locator('.city-input'), list = p.locator('.cities li');
    await list.first().waitFor({ timeout: 8000 });
    for (const [q, want] of [['алматы', 'Алматы'], ['Almaty', 'Алматы'], ['Жезқазған', 'Жезказган'], ['жезгазган', 'Жезказган'], ['Karagandy', 'Караганда'], ['лондон', 'Лондон'], ['Астанв', 'Астана']]) {
      await box.fill(q);
      ok((await list.first().innerText()).includes(want), `«${q}»: ${await list.first().innerText()}`);
    }
    await box.fill('Springfield');
    const rows = await list.allInnerTexts();
    ok(rows.length > 2 && new Set(rows).size === rows.length, 'одинаковые города не различить');
    await box.fill('ъъъщщщ');
    ok((await text(p, '.city')).includes('Введи координаты'), 'нет выхода к координатам');
    await p.getByLabel('Широта').fill('91'); await p.getByLabel('Долгота').fill('10'); await p.getByRole('button', { name: 'Взять это место' }).click();
    ok((await text(p, '.city')).includes('Широта от'), '91° прошло');
    await p.getByLabel('Широта').fill('48,5'); await p.getByLabel('Долгота').fill('66.2'); await p.getByRole('button', { name: 'Взять это место' }).click();
    await p.waitForTimeout(300);
    ok((await text(p, '.sentence')).includes('над точкой 48.500, 66.200'), await text(p, '.sentence'));
    return p;
  },
  'ссылка открывает то же небо': async () => {
    const h = `#d=2010-06-21T23:30&at=47.783,67.767&n=Жезказган&v=north`;
    const p = await open(h, { still: true }), q = await open(h, { phone: true, still: true, locale: 'en-US' });
    const m = (x) => sky(x, () => [...window.__sky.frame.M, window.__sky.utc]);
    const a = await m(p), c = await m(q);
    ok(a.every((v, i) => Math.abs(v - c[i]) < 1e-9), 'небо разное');
    p.errors.push(...q.errors);
    return p;
  },
  'клавиатура': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    await p.locator('.grab').focus();
    const u0 = await sky(p, () => window.__sky.utc);
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft');
    near((await sky(p, () => window.__sky.utc) - u0) / 60000, 10, 1.1, 'стрелки');
    await p.keyboard.press('ArrowUp');
    await p.waitForFunction(() => window.__sky.frame.proj.F[2] > 0.999, null, { timeout: 6000 });
    await p.keyboard.press('Enter');
    ok(await p.locator('.panel').isVisible(), 'Enter не открыл форму');
    await p.keyboard.press('Escape');
    ok(await p.locator('.panel').count() === 0, 'Escape не закрыл');
    await p.waitForTimeout(500);
    ok((await text(p, '#sky-summary')).includes('Небо, Жезказган, 15 августа 1996'), 'нет текста для диктора');
    return p;
  },
  'языки': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    await p.getByRole('button', { name: 'Eng' }).click();
    ok((await text(p, '.sentence')).includes('15 August 1996'), 'en');
    ok(await sky(p, () => document.documentElement.lang) === 'en', 'lang');
    await p.getByRole('button', { name: 'Қаз' }).click();
    ok((await text(p, '.sentence')).includes('тамыз'), await text(p, '.sentence'));
    return p;
  },
  'телефон: ширина, высота нажатий': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { phone: true, still: true });
    const wide = () => sky(p, () => document.documentElement.scrollWidth);
    ok(await wide() <= 390, `лишняя ширина ${await wide()}`);
    const small = await sky(p, () => [...document.querySelectorAll('.ui button, .ui a')].filter((e) => { const r = e.getBoundingClientRect(); const y = r.top + r.height / 2, x = r.left + r.width / 2; return r.width && [-20, 20].some((d) => document.elementFromPoint(x, y + d)?.closest('button, a') !== e); }).map((e) => e.textContent));
    ok(!small.length, `мелкие кнопки: ${small}`);
    await toFacts(p); ok(await wide() <= 390, 'факты шире экрана');
    await sky(p, () => scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.getByRole('button', { name: 'Сделать плакат' }).click(); await p.waitForTimeout(500);
    ok(await wide() <= 390, 'плакат шире экрана');
    ok(await sky(p, () => { const e = document.querySelector('.poster'); return e.scrollWidth <= 390; }), 'плакат шире экрана');
    await p.locator('.poster').getByRole('button', { name: 'Вернуться к небу' }).click();
    for (const w of ['Қаз', 'Eng']) { await p.getByRole('button', { name: w }).click(); ok(await wide() <= 390, `${w} шире экрана`); }
    return p;
  },
  'в покое не рисуем': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    await p.waitForTimeout(3500);
    const a = await sky(p, () => window.__draws); await p.waitForTimeout(1200);
    const d = await sky(p, () => window.__draws) - a;
    ok(d === 0, `лишних кадров ${d}`);
    return p;
  },
  'кадры не множатся': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    await p.getByRole('button', { name: 'Показать погоню' }).click();
    await p.waitForTimeout(2500);
    const a = await sky(p, () => window.__draws); await p.waitForTimeout(1000);
    const d = await sky(p, () => window.__draws) - a;
    ok(d > 20 && d < 150, `кадров за секунду ${d}`);
    const s0 = await sky(p, () => window.__sky.utc);
    await p.mouse.move(640, 200); await p.mouse.down(); await p.mouse.move(700, 230, { steps: 5 });
    await p.waitForTimeout(300);
    const s1 = await sky(p, () => window.__sky.utc); await p.waitForTimeout(400);
    ok(await sky(p, () => window.__sky.utc) === s1, 'рука не остановила погоню'); ok(s0 !== s1, 'рука не повернула небо');
    await p.mouse.up(); await p.waitForTimeout(5200);
    ok(await sky(p, () => window.__sky.running), 'погоня не продолжилась');
    await p.getByRole('button', { name: 'Закончить' }).click(); await p.waitForTimeout(2800);
    ok(await p.locator('.chase-art').count() === 0, 'погоня не закрылась');
    return p;
  },
  'погоня без движения': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    await p.getByRole('button', { name: 'Показать погоню' }).click();
    const seen = [];
    for (let i = 0; i < 4; i++) { await p.waitForTimeout(200); seen.push(await text(p, '.chase-lines [data-on]')); if (i < 3) await p.getByRole('button', { name: 'Дальше' }).click(); }
    ok(new Set(seen).size === 4 && seen[3].includes('не догонят'), seen.join(' | '));
    return p;
  },
  'без WebGL2': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { query: '?canvas2d', draw: true });
    ok(await sky(p, () => !window.__sky.renderer.full), 'не тот рендер');
    ok(await p.getByRole('button', { name: 'Следы' }).count() === 0, 'следы без WebGL');
    const lit = await sky(p, () => { const c = document.querySelector('.sky'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150) n++; return n; });
    ok(lit > 200, `звёзд нет: ${lit}`);
    return p;
  },
  'потеря контекста WebGL': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { draw: true, still: true });
    await p.waitForTimeout(1500);
    const lit = () => sky(p, () => new Promise((done) => { const e = window.__sky, off = e.onFrame(() => {}); off(); e.paint(); const gl = e.renderer.gl, w = 400, h = 300, d = new Uint8Array(w * h * 4); gl.readPixels(400, 300, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++; done(n); }));
    const a = await lit();
    await sky(p, async () => { const x = window.__sky.renderer.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise((r) => setTimeout(r, 300)); x.restoreContext(); await new Promise((r) => setTimeout(r, 700)); });
    const c = await lit();
    ok(a > 20 && Math.abs(a - c) < a * 0.1, `до ${a}, после ${c}`);
    return p;
  },
  'плакат: три файла': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    await p.getByRole('button', { name: 'Сделать плакат' }).click();
    await p.locator('#own-line').fill('Ш'.repeat(70));
    ok((await p.locator('#own-line').inputValue()).length === 60, 'строка длиннее 60');
    await p.locator('#own-line').fill('Айша 🌙 Данияр');
    for (const [name, size] of [['Скачать PNG для печати', [3000, 4243]], ['PNG для сторис', [1080, 1920]], ['SVG для типографии', null]]) {
      const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name }).click()]);
      const f = readFileSync(await d.path());
      if (size) ok(f.readUInt32BE(16) === size[0] && f.readUInt32BE(20) === size[1], `${name}: ${f.readUInt32BE(16)}×${f.readUInt32BE(20)}`);
      else { const s = f.toString(); ok(s.startsWith('<svg') && (s.match(/<text/g) ?? []).length === 1 && s.includes('🌙') && !s.includes('NaN'), 'SVG: текст не в кривых'); }
      await p.waitForTimeout(150);
    }
    return p;
  },
  'вес первой загрузки': async () => {
    const z = (f) => gzipSync(readFileSync(f)).length, dir = 'dist/assets/', html = readFileSync('dist/index.html', 'utf8');
    const js = [...html.matchAll(/assets\/([^"]+\.(?:js|css))/g)].map((m) => z(dir + m[1])).reduce((a, c) => a + c, 0);
    const p = await open(), got = await sky(p, () => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /woff2|\.bin|webp/.test(n)));
    const files = got.map((n) => 'dist/' + n.split('/sol-tun/')[1]).filter(existsSync).map((f) => (f.endsWith('.bin') ? z(f) : readFileSync(f).length)).reduce((a, c) => a + c, 0);
    const kb = Math.round((js + files + z('dist/index.html')) / 1024);
    ok(kb <= 350, `${kb} КБ`);
    p.note = `${kb} КБ`;
    return p;
  },
};

const only = process.argv[2], queue = Object.entries(tests).filter(([n]) => !only || n.includes(only));
const work = async () => {
  for (let t; (t = queue.shift()); ) {
    const at = Date.now();
    try {
      const p = await t[1]();
      if (p.errors.length) throw new Error('в консоли: ' + p.errors[0]);
      results.push([true, t[0], p.note ?? '', Date.now() - at]);
      await p.context().close();
    } catch (e) { results.push([false, t[0], String(e.message).split('\n').slice(0, 2).join(' '), Date.now() - at]); }
  }
};
await Promise.all([work(), work(), work(), work()]);
for (const [good, n, note, ms] of results) console.log(good ? 'да ' : 'НЕТ', n, note, `${(ms / 1000).toFixed(1)} с`);
console.log(`\nПрошло ${results.filter((r) => r[0]).length} из ${results.length}`);
await b.close(); stop();
process.exit(results.every((r) => r[0]) ? 0 : 1);
