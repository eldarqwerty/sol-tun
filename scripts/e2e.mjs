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
  const c = await b.newContext({ locale: o.locale ?? 'ru-RU', reducedMotion: o.still ? 'reduce' : 'no-preference', viewport: o.size ? { width: o.size[0], height: o.size[1] } : o.phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: !!o.phone, isMobile: !!o.phone });
  if (!o.draw) await c.addInitScript(() => { const t = setInterval(() => { const e = window.__sky; if (e?.w) { clearInterval(t); e.renderer.draw = () => { window.__draws = (window.__draws ?? 0) + 1; }; } }, 5); });
  if (o.init) await c.addInitScript(o.init);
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
const toFacts = async (p) => { const more = p.locator('.more-btn[aria-expanded=false]'); if (await more.isVisible()) await more.click(); await p.getByRole('button', { name: /Что (было|будет|происходит)/ }).click(); await p.waitForSelector('#facts'); await p.waitForTimeout(500); return all(p); };
const heading = (p) => sky(p, () => window.__sky.heading);
const turnGap = (a, c) => Math.abs(((a - c + 540) % 360) - 180);
const faces = (p, az, e = 0.6) => p.waitForFunction(([a, t]) => !window.__sky.tweens.has('view') && Math.abs(((window.__sky.heading - a + 540) % 360) - 180) < t, [az, e], { timeout: 9000 })
  .catch(async () => { throw new Error(`смотрим на ${await heading(p)}°, ждали ${az}°`); });
const roll = (p) => sky(p, () => Math.abs(Math.asin(window.__sky.frame.proj.R[2])) * 57.3);
/** Какие тексты и кнопки налезли друг на друга или вышли за экран. */
const clashes = (p) => sky(p, () => {
  const out = [], list = [...document.querySelectorAll('.brand, .lang, .question, .s-pre, .s-date, .s-line, .under .cta, .under .link, .under .note, .digits, .hint, .act, .side span')]
    .filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => { const r = document.createRange(); r.selectNodeContents(e); const own = e.matches('.cta, .digits'), b = (own ? e : r).getBoundingClientRect(), air = own ? 0 : parseFloat(getComputedStyle(e).fontSize) * 0.2; /* поля строки сверху и снизу букв */ return { t: own && e.matches('.digits') ? 'часы' : e.textContent.trim(), l: b.left, r: b.right, a: b.top + air, b: b.bottom - air }; }).filter((x) => x.r > x.l);
  list.forEach((x, i) => {
    if (x.l < 0 || x.r > innerWidth + 1 || x.a < -4 || x.b > innerHeight + 4) out.push(`«${x.t}» за краем`);
    for (const y of list.slice(i + 1)) if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 2 && Math.min(x.b, y.b) - Math.max(x.a, y.a) > 1) out.push(`«${x.t}» и «${y.t}»`);
  });
  if (document.documentElement.scrollWidth > innerWidth) out.push(`ширина ${document.documentElement.scrollWidth}`);
  return out;
});
/** Считаем звуковые контексты и запоминаем последний. */
const spy = () => { const A = window.AudioContext; window.__acs = []; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__acs.push(this); } }; const s = AudioBufferSourceNode.prototype.start; window.__notes = 0; AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) window.__notes++; return s.apply(this, a); }; };
const heard = (p) => sky(p, () => ({ contexts: window.__acs.length, state: window.__acs.at(-1)?.state, notes: window.__notes, pressed: document.querySelector('[data-sound]')?.getAttribute('aria-pressed') }));
const audio = (p, state) => p.waitForFunction((s) => window.__acs.at(-1)?.state === s, state, { timeout: 5000 }).catch(async () => { throw new Error(`звук ${JSON.stringify(await heard(p))}, ждали ${state}`); });
const hide = (p, hidden) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
/** То же, когда экран улёгся: горизонт догоняет форму. Настоящее наложение за две секунды не исчезнет. */
const settled = async (p) => { let x = []; for (let i = 0; i < 14; i++) { await p.waitForTimeout(150); x = await clashes(p); if (!x.length) break; } return x; };
const all = (p) => p.locator('#facts').evaluate((e) => [...e.querySelectorAll('p, h2, label')].map((x) => x.textContent).join(' '));

/** Худший контраст букв с тем, что под ними. Два снимка: с буквами и без букв, но с их тенью. Где они разные, там буква, и под ней меряем фон. Черта под словом не буква. */
const contrast = async (p, lab, list = '.brand, .lang, .question, .s-pre, .s-date, .s-line, .s-line .word, .under .note') => {
  await p.addStyleTag({ content: `:is(${list}) { text-decoration-color: transparent !important; transition: none !important; } :root[data-bare] :is(${list}) { -webkit-text-fill-color: transparent !important; }` });
  const boxes = await p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.left, y: r.top, w: r.width, h: r.height, a: +(getComputedStyle(e).color.match(/[\d.]+/g)[3] ?? 1) }; }), list);
  const full = (await p.screenshot()).toString('base64'); await sky(p, () => document.documentElement.toggleAttribute('data-bare', true));
  const bare = (await p.screenshot()).toString('base64'); await sky(p, () => document.documentElement.toggleAttribute('data-bare', false));
  return lab.evaluate(async ([full, bare, boxes]) => {
    const read = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const A = await read(full), B = await read(bare), L = (v) => v.map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    let worst = 99, where = '';
    for (const b of boxes) for (let y = Math.max(0, b.y | 0); y < b.y + b.h; y++) for (let x = Math.max(0, b.x | 0); x < b.x + b.w; x++) {
      const i = (y * A.width + x) * 4; if (Math.abs(A.data[i] - B.data[i]) < 60) continue;
      const back = [0, 1, 2].map((k) => B.data[i + k]), ink = [246, 241, 228].map((v, k) => v * b.a + back[k] * (1 - b.a)), c = (L(ink) + 0.05) / (L(back) + 0.05);
      if (c < worst) { worst = c; where = b.t; }
    }
    return { worst, where };
  }, [full, bare, boxes]);
};
/** Дата компьютера, какой её увидит страница. */
const dateAt = (utc) => `(() => { const D = Date, k = ${utc - Date.now()}; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + k); } static now() { return D.now() + k; } }; })()`;
const giftOf = (...a) => '&g=' + Buffer.from(a.join('\n')).toString('base64url');
const step = (p, name) => p.waitForSelector(`[data-step=${name}][data-on]`, { timeout: 15000 }).catch(() => { throw new Error(`не дошли до шага ${name}`); });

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
  'степь поворачивает, небо крутит время': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    const cursor = () => sky(p, () => getComputedStyle(document.querySelector('.grab')).cursor);
    await p.mouse.move(700, 722); ok(await cursor() === 'ew-resize', 'над степью не тот курсор');
    const u0 = await sky(p, () => window.__sky.utc), url = p.url();
    await p.mouse.down();
    const az = await sky(p, () => { const e = window.__sky, h = e.under(700, 722); return e.where(h) && e.heading; });
    await p.mouse.move(400, 740, { steps: 10 });
    // Рука ушла в небо, но жест остаётся поворотом.
    await p.mouse.move(300, 300, { steps: 8 });
    const mid = await heading(p);
    ok(turnGap(mid, az) > 15, `не повернулись: ${az} и ${mid}`);
    ok(p.url() === url, 'адрес меняется во время жеста');
    ok(await sky(p, () => window.__sky.utc) === u0, 'поворот сдвинул время');
    await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(500);
    near(turnGap(await heading(p), mid), 0, 0.01, 'рука стояла, выбега быть не должно');
    ok(await sky(p, () => window.__sky.utc) === u0, 'после поворота время ушло');
    ok(await roll(p) < 1e-6, 'горизонт накренился');
    ok(p.url().includes(`&az=${Math.round(mid) % 360}`), `в адресе нет поворота: ${p.url()}`);
    // Быстрый жест: короткий выбег в ту же сторону.
    await p.mouse.move(900, 722); await p.mouse.down(); await p.mouse.move(600, 722, { steps: 5 });
    const a = await heading(p); await p.mouse.up(); await p.waitForFunction(() => !window.__sky.spin, null, { timeout: 5000 });
    const c = await heading(p); await p.waitForTimeout(200);
    ok(turnGap(c, a) > 1 && turnGap(c, a) < 60, `выбег ${turnGap(c, a)}°`);
    ok(await heading(p) === c, 'поворот не остановился');
    // Небо: время идёт, взгляд стоит.
    await p.mouse.move(900, 300); ok(await cursor() === 'grab', 'над небом не тот курсор');
    const u1 = await sky(p, () => window.__sky.utc);
    await p.mouse.down(); await p.mouse.move(800, 360, { steps: 8 }); await p.mouse.move(800, 760, { steps: 8 }); await p.mouse.up();
    ok(Math.abs(await sky(p, () => window.__sky.utc) - u1) > 60000, 'небо не крутит время');
    ok(await heading(p) === c, 'небо повернуло взгляд');
    return p;
  },
  'точка степи остаётся под пальцем': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north&az=100`, { still: true });
    const under = (x, y) => sky(p, `(() => { const P = __sky.projection(), a = (${x} - P.cx) / P.S, b = (P.cy - ${y}) / P.S, q = a * a + b * b, n = 1 / (4 + q); const h = [0, 1, 2].map((i) => (4 - q) * n * P.F[i] + 4 * a * n * P.R[i] + 4 * b * n * P.U[i]); return Math.atan2(-h[1], h[0]) * 57.29578; })()`);
    await p.mouse.move(520, 722); const a = await under(520, 722);
    await p.mouse.down();
    for (const [x, y] of [[600, 730], [980, 745], [200, 770]]) { await p.mouse.move(x, y, { steps: 6 }); await p.waitForTimeout(60); near(turnGap(await under(x, y), a), 0, 0.05, 'точка ушла из-под пальца'); }
    await p.mouse.up();
    // Выбега при reduced motion нет.
    const h = await heading(p); await p.waitForTimeout(300); ok(await heading(p) === h, 'выбег при reduced motion');
    return p;
  },
  'стороны света: юг и Орион': async () => {
    const p = await open(`#d=2026-12-30T23:00&${Z}&v=north`);
    await p.waitForTimeout(4200);
    const utc = await sky(p, () => { window.__sky.paused.add('тест'); window.__rolls = []; window.__sky.onFrame((f) => window.__rolls.push(Math.abs(f.proj.R[2]))); return window.__sky.utc; });
    await p.getByRole('button', { name: 'Повернуться на юг' }).click();
    await faces(p, 180);
    const rolls = await sky(p, () => window.__rolls);
    ok(rolls.length > 10 && Math.max(...rolls) < 1e-6, `крен по пути: ${Math.max(...rolls)}, кадров ${rolls.length}`);
    near(await sky(p, () => window.__sky.utc) / 60000, utc / 60000, 1.5, 'поворот сдвинул время');
    for (const n of ['orion', 'sirius', 'pleiades']) await p.waitForSelector(`[data-name=${n}][data-on]`, { timeout: 4000 });
    const hit = await sky(p, () => { const r = (e) => e.getBoundingClientRect(), S = [...document.querySelectorAll('.side span')].map(r); return [...document.querySelectorAll('.name[data-on]')].filter((e) => { const a = r(e); return S.some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top); }).map((e) => e.textContent); });
    ok(!hit.length, `слова сторон закрыли имена: ${hit}`);
    await p.waitForTimeout(400);
    ok(p.url().endsWith('&az=180'), p.url());
    // Лечь и встать: снова юг.
    await p.getByRole('button', { name: 'Лечь на траву' }).click();
    await p.waitForFunction(() => window.__sky.frame.proj.F[2] > 0.999 && !document.querySelector('.sides').checkVisibility({ visibilityProperty: true }), null, { timeout: 6000 }).catch(() => { throw new Error('не легли'); });
    await p.getByRole('button', { name: 'Встать' }).click(); await faces(p, 180);
    await p.getByRole('button', { name: 'Повернуться на север' }).click(); await faces(p, 0);
    await p.waitForTimeout(400);
    ok(!p.url().includes('az='), 'обычный взгляд попал в адрес');
    return p;
  },
  'Shift со стрелками': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`);
    await p.locator('.grab').focus();
    const u = await sky(p, () => window.__sky.utc);
    await p.keyboard.press('Shift+ArrowRight'); near(await heading(p), 15, 1e-6, 'вправо');
    await p.keyboard.press('Shift+ArrowLeft'); await p.keyboard.press('Shift+ArrowLeft'); near(await heading(p), 345, 1e-6, 'влево через ноль');
    ok(await sky(p, () => window.__sky.utc) === u, 'Shift со стрелкой сдвинул время');
    await p.waitForTimeout(400); ok(p.url().includes('&az=345'), p.url());
    await p.keyboard.press('ArrowRight'); near(await heading(p), 345, 1e-6, 'обычная стрелка повернула');
    return p;
  },
  'взгляд возвращается после погони, фактов и плаката': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north&az=140`);
    await faces(p, 140);
    await p.getByRole('button', { name: 'Показать погоню' }).click(); await faces(p, 0);
    await p.waitForTimeout(300); await p.getByRole('button', { name: 'Закончить' }).click(); await faces(p, 140);
    await p.waitForSelector('.chase-art', { state: 'detached' });
    await p.getByRole('button', { name: 'Сделать плакат' }).click(); await p.waitForTimeout(1500);
    await p.keyboard.press('Escape'); await faces(p, 140);
    await p.waitForSelector('.poster', { state: 'detached' });
    await sky(p, () => scrollTo(0, innerHeight * 2.05)); await p.waitForSelector('#facts');
    await p.waitForFunction(() => window.__sky.custom, null, { timeout: 6000 });
    await sky(p, () => scrollTo(0, 0)); await p.waitForFunction(() => !window.__sky.custom, null, { timeout: 6000 }); await faces(p, 140);
    ok(p.url().includes('&az=140'), p.url());
    return p;
  },
  'день: поворот отменяет Солнце': async () => {
    const p = await open(`#d=2010-06-21T14:00&${Z}&v=north`, { still: true });
    const sun = await heading(p);
    ok(turnGap(sun, 0) > 60, 'днём смотрим не на Солнце');
    await p.getByRole('button', { name: 'Повернуться на север' }).click(); await faces(p, 0);
    await p.waitForTimeout(400); ok(p.url().includes('&az=0'), `днём север не записан: ${p.url()}`);
    await p.getByRole('button', { name: 'Убрать Солнце' }).click(); await p.waitForTimeout(700);
    await p.getByRole('button', { name: 'Вернуть Солнце' }).click(); await p.waitForTimeout(700);
    near(turnGap(await heading(p), 0), 0, 0.01, 'Солнце перетянуло взгляд');
    const q = await open(p.url().slice(p.url().indexOf('#')), { still: true });
    near(turnGap(await heading(q), 0), 0, 0.01, 'ссылка с az открыла не то');
    const s = await open('#d=2005-07-10T22:00&at=-33.87,151.21&n=S&v=south&az=чушь', { still: true });
    near(await heading(s), 180, 0.01, 'Сидней');
    p.errors.push(...q.errors, ...s.errors);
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
    await p.waitForFunction(() => !window.__sky.running, null, { timeout: 6000 });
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
  'первый визит: вопрос, дата, своя ночь': async () => {
    const p = await open('', { still: true });
    ok((await text(p, 'h1')).replace(/\s+/g, ' ') === 'Какое небо было в ночь твоего рождения?', await text(p, 'h1'));
    ok(await p.locator('.controls').count() === 0, 'на первом экране лишние действия');
    // Передумал: вопрос на месте.
    await p.getByRole('button', { name: 'Выбрать дату' }).click(); await p.locator('.typed input').waitFor();
    await p.keyboard.press('Escape'); ok(await p.locator('.question').isVisible(), 'после Escape вопрос пропал');
    let taps = 0; const tap = (name) => { taps++; return p.getByRole('button', { name }).click(); };
    await tap('Выбрать дату');
    await p.locator('.typed input').fill('15.08.1996');
    await tap('Готово');
    ok((await text(p, 'h1')).includes('15 августа 1996'), 'форма не стала предложением');
    ok(await p.getByRole('button', { name: 'Не помню точно' }).isVisible(), 'нет «Не помню точно»');
    ok(await sky(p, () => document.activeElement.textContent) === 'Показать ту ночь', 'фокус потерялся');
    await tap('Показать ту ночь');
    ok(taps <= 4, `нажатий ${taps}`);
    ok(p.url().includes('d=1996-08-15T23:00'), p.url());
    const star = p.getByRole('button', { name: 'Найти твою звезду' });
    await star.waitFor({ timeout: 8000 });
    await star.click(); await p.waitForSelector('#your-star');
    await p.waitForFunction(() => document.activeElement?.id === 'your-star');
    await p.waitForTimeout(300);
    const top = await sky(p, () => document.querySelector('#your-star .fact-big').getBoundingClientRect().top / innerHeight);
    ok(top > 0.45 && top < 0.75, `блок звезды на высоте ${top}`);
    ok(await p.getByLabel('Это день, когда я родился или родилась').isChecked(), 'день рождения не отмечен');
    ok(/когда тебе было|как раз когда ты/.test(await all(p)), 'текст не про рождение');
    // Другое время той же ночи остаётся ночью рождения, другая дата нет.
    await sky(p, () => scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.locator('[data-form=time]').click(); await p.getByRole('option', { name: '22', exact: true }).first().click(); await p.getByRole('button', { name: 'Готово' }).click();
    await p.getByRole('button', { name: 'Показать ту ночь' }).click(); await p.waitForTimeout(300);
    await toFacts(p); ok(await p.locator('.tick input').isChecked(), 'сменили время, и день рождения пропал');
    await sky(p, () => scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.locator('[data-form=date]').click(); await p.locator('.typed input').fill('16.08.1996'); await p.getByRole('button', { name: 'Готово' }).click();
    await p.getByRole('button', { name: 'Показать ту ночь' }).click(); await p.waitForTimeout(300);
    await toFacts(p); ok(!(await p.locator('.tick input').isChecked()), 'другая дата осталась днём рождения');
    return p;
  },
  'первый визит: небо сейчас': async () => {
    const p = await open();
    const u = await sky(p, () => window.__sky.utc);
    await p.getByRole('button', { name: 'Посмотреть небо сейчас' }).click();
    ok(await p.locator('.question').count() === 0 && (await text(p, 'h1')).startsWith('Небо'), 'вопрос не ушёл');
    ok(await p.getByRole('button', { name: 'Показать ту ночь' }).count() === 0, 'оно уже на экране, показывать нечего');
    ok(await p.getByRole('button', { name: 'Сделать плакат' }).isVisible(), 'нет действий');
    ok(Math.abs(await sky(p, () => window.__sky.utc) - u) < 10 * 60000, 'небо зря провернулось');
    await p.waitForTimeout(4500);
    ok(await p.locator('.star-link').count() === 0, 'у сегодняшнего неба звезды нет');
    return p;
  },
  'по ссылке вопроса нет': async () => {
    const c = await b.newContext({ locale: 'ru-RU', viewport: { width: 1280, height: 800 } }), p = await c.newPage();
    p.errors = [];
    // Ловим вопрос с самого первого кадра: мелькнуть он тоже не должен.
    await c.addInitScript(() => new MutationObserver(() => { if (document.querySelector('.question')) window.__asked = true; }).observe(document, { childList: true, subtree: true }));
    await p.goto(URL + '#d=2005-07-10T22:00&at=-33.87,151.21&n=S&v=south'); await p.waitForTimeout(2000);
    ok(!(await sky(p, () => window.__asked)) && (await text(p, 'h1')).includes('10 июля 2005'), 'вопрос мелькнул');
    return p;
  },
  'телефон: «Ещё»': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { phone: true, still: true });
    const seen = (n) => p.locator('.controls').getByText(n, { exact: true }).isVisible(), more = p.getByRole('button', { name: 'Ещё' });
    for (const n of ['Лечь на траву', 'Показать погоню', 'Подарить другу']) ok(await seen(n), `не видно: ${n}`);
    for (const n of ['Сделать плакат', 'Следы', 'Что было в ту ночь', 'Ссылка']) ok(!(await seen(n)), `должно быть спрятано: ${n}`);
    await more.focus(); await p.keyboard.press('Enter');
    ok(await more.getAttribute('aria-expanded') === 'true' && await seen('Следы'), 'не открылось с клавиатуры');
    await p.keyboard.press('Tab'); ok(await sky(p, () => document.activeElement.textContent) === 'Сделать плакат', 'Tab не ведёт внутрь');
    await p.keyboard.press('Escape');
    ok(!(await seen('Следы')) && await sky(p, () => document.activeElement.textContent) === 'Ещё', 'Escape или фокус');
    await more.tap(); ok(await seen('Ссылка'), 'не открылось касанием'); await p.waitForTimeout(200);
    const line = await sky(p, () => [document.querySelector('.form').getBoundingClientRect().top, Math.max(...[...document.querySelectorAll('.side span')].map((e) => e.getBoundingClientRect().bottom))]);
    ok(line[1] <= line[0] + 1, `стороны света легли на форму: ${line}`);
    await more.tap(); ok(!(await seen('Следы')), 'не закрылось касанием');
    const d = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true });
    ok(await d.getByRole('button', { name: 'Следы' }).isVisible() && !(await d.getByRole('button', { name: 'Ещё' }).isVisible()), 'на компьютере всё должно быть на виду');
    p.errors.push(...d.errors);
    return p;
  },
  ...Object.fromEntries([[390, 844], [360, 640], [844, 390]].map((size) => Object.entries({
  [`телефон ${size.join('×')}: ничего не перекрывается`]: async () => {
    const bad = [];
    let last;
    for (const [what, h] of [['вопрос', ''], ['ночь', `#d=1996-08-15T01:00&${Z}hezkazgan&v=north`], ['юг', `#d=1996-08-15T01:00&${Z}hezkazgan&v=north&az=180`], ['день', `#d=1996-08-15T14:00&${Z}hezkazgan&v=north`]]) {
      const p = await open(h, { phone: true, still: true, size });
      if (last) await last.context().close();
      last = p;
      for (const l of ['Рус', 'Қаз', 'Eng']) {
        await p.getByRole('button', { name: l, exact: true }).click();
        for (const x of await settled(p)) bad.push(`${what} ${l}: ${x}`);
        const more = p.locator('.more-btn');
        if (await more.count()) { await more.click(); for (const x of await settled(p)) bad.push(`${what} ${l}, «Ещё»: ${x}`); await more.click(); }
      }
    }
    ok(!bad.length, `${bad.length}: ${bad.slice(0, 12).join('; ')}`);
    return last;
  },
  })[0])),
  'неверная дата и края лет': async () => {
    const p = await open();
    await p.getByRole('button', { name: 'Посмотреть небо сейчас' }).click();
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
    await p.waitForFunction(() => window.__sky.frame.limit > 5.5, null, { timeout: 7000 }).catch(() => { throw new Error('звёзды не проступили'); });
    await p.getByRole('button', { name: 'Вернуть Солнце' }).click();
    await p.waitForFunction(() => window.__sky.frame.limit < 0, null, { timeout: 7000 }).catch(() => { throw new Error('Солнце не вернулось'); });
    return p;
  },
  'облака: днём есть, ночью нет, текст читается': async () => {
    const p = await open(`#d=2026-07-15T14:00&${Z}&v=north`, { draw: true, still: true });
    await p.waitForTimeout(700);
    const lab = await p.context().newPage(), look = () => contrast(p, lab);
    for (const [h, from, to] of [['06:30', 0.3, 1], ['09:00', 0.9, 1], ['12:00', 0.9, 1], ['16:00', 0.9, 1], ['01:00', 0, 0]]) for (const az of ['', '&az=0', '&az=250']) {
      await sky(p, `location.hash = '#d=2026-07-15T${h}&${Z}&v=north${az}'`); await p.waitForTimeout(650);
      const cloud = await sky(p, () => window.__sky.frame.cloud);
      ok(cloud >= from && cloud <= to, `${h}: облака ${cloud}`);
      // Ночью под буквой бывает звезда: это точка, а не фон.
      if (!to) continue;
      const r = await look();
      p.note = `худший контраст ${Math.min(parseFloat((p.note ?? '99').match(/[\d.]+/)[0]), r.worst).toFixed(2)}`;
      ok(r.worst >= 4.5, `${h}${az}: контраст ${r.worst.toFixed(2)} у «${r.where}»`);
    }
    return p;
  },
  '«Сейчас» показывает настоящее время': async () => {
    // Часы компьютера переводим на 02:05 по Жезказгану.
    const shift = Date.UTC(2026, 11, 30, 21, 5, 20) - Date.now();
    const p = await open('', { init: `(() => { const D = Date, k = ${shift}; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + k); } static now() { return D.now() + k; } }; })()` });
    const clockIs = (t) => p.waitForFunction((t) => { const e = window.__sky, d = new Date(e.utc + 5 * 3600000); return !e.running && d.toISOString().slice(11, 16) === t; }, t, { timeout: 6000 }).catch(async () => { throw new Error(`на небе ${await sky(p, () => new Date(window.__sky.utc + 18e6).toISOString())}, ждали ${t}`); });
    await clockIs('02:05');
    await p.getByRole('button', { name: 'Посмотреть небо сейчас' }).click();
    ok((await text(p, 'h1')).includes('31 декабря 2026 в 02:05'), await text(p, 'h1'));
    const now = p.getByRole('button', { name: 'Вернуться к настоящему времени' });
    ok(await now.count() === 0, '«Сейчас» лишнее: и так настоящее время');
    await p.waitForTimeout(1500);
    ok(Math.abs(await sky(p, () => window.__sky.utc - Date.now())) < 6000, 'небо обгоняет часы');
    await p.mouse.move(900, 300); await p.mouse.down(); await p.mouse.move(700, 420, { steps: 8 }); await p.waitForTimeout(120); await p.mouse.up();
    await now.click(); await clockIs('02:05');
    // Из другой ночи «Сейчас» ведёт в эту минуту, а не к выбранной.
    await sky(p, () => { location.hash = '#d=1996-08-15T23:00&at=47.783,67.767&n=Z&v=north'; });
    await p.waitForFunction(() => window.__sky.utc < Date.UTC(1997, 0) && !window.__sky.running, null, { timeout: 9000 });
    await now.click(); await p.waitForFunction(() => window.__sky.live, null, { timeout: 9000 }); await clockIs('02:05');
    ok((await text(p, 'h1')).includes('31 декабря 2026'), await text(p, 'h1'));
    return p;
  },
  'колесо крутит выбор, а не страницу': async () => {
    const p = await open(`#d=1996-08-15T12:30&${Z}&v=north`);
    // Немного пролистали и вернулись: плавная прокрутка уже загружена.
    await p.mouse.move(640, 700); await p.mouse.wheel(0, 60); await p.waitForTimeout(500); await sky(p, () => scrollTo(0, 0)); await p.waitForTimeout(400);
    await p.locator('[data-form=time]').click();
    const cols = p.locator('.wheels ul'), zoom = await sky(p, () => window.__sky.zoomTo);
    const spin = async (i, n) => { const r = await cols.nth(i).boundingBox(); await p.mouse.move(r.x + 30, r.y + 110); for (let k = 0; k < Math.abs(n); k++) { await p.mouse.wheel(0, 100 * Math.sign(n)); await p.waitForTimeout(90); } };
    await spin(0, 3); await spin(1, -4);
    ok((await text(p, 'h1')).includes('15:26'), await text(p, 'h1'));
    await p.mouse.move(1100, 300); await p.mouse.wheel(0, 300); await p.mouse.move(1000, 760); await p.mouse.wheel(0, 300); await p.waitForTimeout(400);
    ok(await sky(p, () => scrollY) === 0, 'страница уехала');
    ok(await sky(p, () => window.__sky.zoomTo) === zoom, 'небо приблизилось');
    await p.getByRole('button', { name: 'Готово' }).click();
    await p.mouse.move(900, 300); await p.mouse.wheel(0, -200); ok(await sky(p, () => window.__sky.zoomTo) > zoom, 'после выбора небо не приближается');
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
    await p.waitForFunction(() => window.__sky.frame.limit > 4, null, { timeout: 8000 }).catch(() => { throw new Error('в погоне светло'); });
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
    await p.getByRole('button', { name: 'Посмотреть небо сейчас' }).click();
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
  'звук: молчит, пока не попросили': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { init: spy });
    await p.mouse.move(800, 300); await p.mouse.down(); await p.mouse.move(860, 340, { steps: 5 }); await p.mouse.up();
    await p.getByRole('button', { name: 'Лечь на траву' }).click(); await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(400);
    const a = await heard(p);
    ok(a.contexts === 0 && a.pressed === 'false', `до включения: ${JSON.stringify(a)}`);
    ok(await sky(p, () => !performance.getEntriesByType('resource').some((r) => r.name.includes('steppe'))), 'звук загрузился заранее');
    const btn = p.getByRole('button', { name: 'Звук' });
    // Вкладку спрятали, пока звук ещё грузится.
    await btn.click(); await hide(p, true); await audio(p, 'suspended'); await hide(p, false); await audio(p, 'running');
    const c = await heard(p);
    ok(c.contexts === 1 && c.pressed === 'true', `после включения: ${JSON.stringify(c)}`);
    // Скрытая вкладка молчит, потом звук возвращается.
    await hide(p, true); await audio(p, 'suspended'); await hide(p, false); await audio(p, 'running');
    await btn.click(); ok((await heard(p)).pressed === 'false', 'не выключился'); await audio(p, 'suspended');
    await hide(p, true); await hide(p, false); await p.waitForTimeout(200);
    ok((await heard(p)).state === 'suspended', 'выключенный звук вернулся вместе с вкладкой');
    // Быстрые нажатия: остаётся последнее.
    for (let i = 0; i < 5; i++) await btn.click();
    await p.waitForTimeout(1500);
    const d = await heard(p);
    ok(d.contexts === 1 && d.pressed === 'true' && d.state === 'running', `после пяти нажатий: ${JSON.stringify(d)}`);
    return p;
  },
  'звук: помнит выбор, но ждёт человека': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { init: [spy, () => localStorage.setItem('sound', '1')].map((f) => `(${f})();`).join('') });
    await p.waitForTimeout(800);
    const a = await heard(p);
    ok(a.contexts === 0 && a.pressed === 'false', `до действия: ${JSON.stringify(a)}`);
    await p.mouse.click(900, 300); await audio(p, 'running');
    await p.waitForFunction(() => document.querySelector('[data-sound]').getAttribute('aria-pressed') === 'true');
    await p.getByRole('button', { name: 'Звук' }).click();
    ok(await sky(p, () => localStorage.getItem('sound')) === '0', 'выключение не запомнилось');
    await p.mouse.click(900, 320); await p.waitForTimeout(200);
    const c = await heard(p);
    ok(c.contexts === 1 && c.pressed === 'false', `включился сам: ${JSON.stringify(c)}`);
    return p;
  },
  'звук: мелодии нет, имена проступают молча': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { init: spy });
    await p.getByRole('button', { name: 'Звук' }).click(); await audio(p, 'running');
    await sky(p, () => { location.hash = location.hash.replace('08-15', '08-16'); });
    await p.waitForTimeout(800); await p.waitForFunction(() => document.querySelectorAll('.name-big[data-on]').length === 3, null, { timeout: 12000 });
    await p.waitForTimeout(2500);
    ok((await heard(p)).notes === 0, `лишних звуков ${(await heard(p)).notes}`);
    return p;
  },
  'шапка: помещается на телефоне на всех языках, со звуком тоже': async () => {
    const p = await open(`#d=2026-07-15T01:00&${Z}&v=north`, { still: true, mobile: true, viewport: { width: 360, height: 740 } });
    await p.locator('[data-sound]').click();
    for (const w of [320, 360, 390]) for (const l of ['ru', 'kk', 'en']) {
      await p.setViewportSize({ width: w, height: 740 }); await p.locator(`.langs-pick [lang=${l}]`).click(); await p.waitForTimeout(150);
      const bad = await sky(p, () => { const b = [...document.querySelectorAll('.brand, .langs-pick, .sound, .volume')].map((e) => e.getBoundingClientRect()); return b.some((r) => r.left < 0 || r.right > innerWidth) || b[0].right > b[1].left || b[1].right > b[2].left || document.documentElement.scrollWidth > innerWidth; });
      ok(!bad, `${w} ${l}: шапка не помещается`);
    }
    // Знак поворачивается вместе с небом: шесть часов это четверть круга.
    const mark = () => sky(p, () => +/rotate\((\S+)/.exec(document.querySelector('.mark g').getAttribute('transform'))[1]);
    const a = await mark(); await sky(p, () => { location.hash = location.hash.replace('T01:00', 'T07:00'); });
    await p.waitForFunction((a) => { const m = +/rotate\((\S+)/.exec(document.querySelector('.mark g').getAttribute('transform'))[1]; return Math.abs((((a - m) % 360) + 360) % 360 - 90.2) < 1; }, a, { timeout: 9000 }).catch(async () => { throw new Error(`знак ${a} и ${await mark()}`); });
    return p;
  },
  'звук: ползунок громкости': async () => {
    const at = `#d=2026-07-15T01:00&${Z}&v=north`, p = await open(at, { init: spy, still: true });
    const range = p.getByRole('slider', { name: 'Громкость' }), btn = p.getByRole('button', { name: 'Звук' });
    ok(await range.count() === 0, 'ползунок виден без звука');
    await btn.click(); await audio(p, 'running');
    const level = (want, what) => p.waitForFunction((w) => Math.abs((window.__levels?.()[3] ?? -1) - w) < 0.02, want, { timeout: 6000 }).catch(async () => { throw new Error(`${what}: ${await sky(p, () => window.__levels?.())}, ждали ${want}`); });
    await level(1.5 * 0.49, 'обычная');
    // Тянем мышью: ползунок едет, небо стоит.
    const b = await range.boundingBox(), utc = await sky(p, () => window.__sky.utc), y = b.y + b.height / 2;
    await p.mouse.move(b.x + 9 + (b.width - 18) * 0.7, y); await p.mouse.down(); await p.mouse.move(b.x + 9 + (b.width - 18) * 0.3, y, { steps: 5 }); await p.mouse.up();
    const v = +await range.inputValue(); ok(Math.abs(v - 30) <= 5, `после мыши ${v}`); await level(1.5 * (v / 100) ** 2, 'тише');
    await range.press('ArrowLeft'); ok(+await range.inputValue() === v - 5, 'стрелка');
    ok(await sky(p, () => window.__sky.utc) === utc, 'небо сдвинулось вместе с ползунком');
    await range.fill('0'); await level(0, 'ноль');
    ok((await heard(p)).pressed === 'true', 'ноль выключил звук');
    await btn.click(); ok(await range.count() === 0, 'ползунок остался без звука');
    await btn.click(); await level(1.5 * 0.49, 'снова включён с нуля');
    await range.fill('40'); ok(await sky(p, () => localStorage.getItem('volume')) === '0.4', 'громкость не запомнилась');
    await p.reload(); await p.waitForFunction(() => window.__sky?.ready); await p.mouse.click(900, 300); await level(1.5 * 0.16, 'после перезагрузки');
    return p;
  },
  'звук: ночью ночь, днём день, без Солнца снова ночь': async () => {
    // Запоминаем громкости: ночь подключена к выходу прямо, день через срез.
    const p = await open(`#d=2026-07-15T01:00&${Z}&v=north`, { init: () => { const s = AudioBufferSourceNode.prototype.start; window.__laps = []; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) window.__laps.push(this); return s.apply(this, a); }; } });
    const files = () => sky(p, () => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.endsWith('.mp3')).map((n) => /(night|day)/.exec(n)[1]).join());
    ok(await files() === '', 'записи загрузились до нажатия');
    await p.getByRole('button', { name: 'Звук' }).click();
    await p.waitForFunction(() => window.__laps.length === 1, null, { timeout: 9000 }).catch(() => { throw new Error('ночь не зазвучала'); });
    ok(await files() === 'night', `ночью загружено: ${await files()}`);
    // На стыке петли волна та же самая: щелчка нет.
    const seam = await sky(p, () => { const s = window.__laps[0], d = s.buffer.getChannelData(0), r = s.buffer.sampleRate, a = Math.round(s.loopStart * r), n = Math.round((s.loopEnd - s.loopStart) * r); let e = 0, q = 0; for (let i = -2000; i < 2000; i++) { e += (d[a + i] - d[a + n + i]) ** 2; q += d[a + i] ** 2; } return [Math.sqrt(e / q), s.loopEnd - s.loopStart]; });
    ok(seam[0] < 0.2 && seam[1] === 90, `стык петли: ${seam}`);
    await sky(p, `location.hash = '#d=2026-07-15T13:00&${Z}&v=north'`);
    await p.waitForFunction(() => window.__laps.length === 2, null, { timeout: 12000 }).catch(() => { throw new Error('день не зазвучал'); });
    ok(await files() === 'night,day', `днём загружено: ${await files()}`);
    const level = (night, what) => p.waitForFunction((night) => { const [n, d] = window.__levels(); return night ? n > 0.4 && d < 0.03 : d > 0.4 && n < 0.03; }, night, { timeout: 12000 }).catch(async () => { throw new Error(`${what}: ${await sky(p, () => window.__levels())}`); });
    await level(false, 'днём');
    await p.getByRole('button', { name: 'Убрать Солнце' }).click(); await level(true, 'без Солнца');
    return p;
  },
  'звук: без Web Audio кнопки нет': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { init: () => { delete window.AudioContext; delete window.webkitAudioContext; } });
    ok(await p.locator('[data-sound]').count() === 0, 'кнопка есть');
    ok(await sky(p, () => window.__sky.ready), 'небо не готово');
    return p;
  },
  'звук: лишних кадров нет': async () => {
    const p = await open(`#d=1996-08-15T01:00&${Z}&v=north`, { still: true, init: spy });
    await p.getByRole('button', { name: 'Звук' }).click(); await audio(p, 'running');
    await p.waitForTimeout(3500);
    const a = await sky(p, () => window.__draws); await p.waitForTimeout(1200);
    const d = await sky(p, () => window.__draws) - a;
    ok(d === 0, `лишних кадров ${d}`);
    return p;
  },
  'подарок: собрать, посмотреть, отправить': async () => {
    const p = await open(`#d=2001-08-15T23:00&${Z}&v=north`, { still: true });
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await p.getByRole('button', { name: 'Подарить другу' }).click();
    await p.getByLabel('Кому').fill('Айша'); await p.getByLabel('От кого').fill('Данияр');
    await p.getByLabel('Твои слова').fill('С днём рождения!\nСмотри вверх. ' + 'я'.repeat(400));
    ok((await p.getByLabel('Твои слова').inputValue()).length === 160, 'длинное не обрезалось');
    ok((await text(p, '.give')).includes('Осталось 0'), 'нет счётчика');
    await p.getByLabel('Твои слова').fill('С днём рождения!\nСмотри вверх.');
    await p.getByRole('button', { name: 'Посмотреть, как увидит друг' }).click();
    await step(p, 'cover'); ok((await text(p, '[data-step=cover]')).includes('Айша, тебе подарили небо'), 'обложка');
    await p.getByRole('button', { name: 'Вернуться к подарку' }).click();
    ok(await p.getByLabel('Кому').inputValue() === 'Айша', 'написанное пропало');
    await p.getByRole('button', { name: 'Скопировать ссылку' }).click(); await p.waitForTimeout(200);
    ok((await text(p, '.give')).includes('Ссылка скопирована'), 'не сказали, что скопировано');
    const url = await sky(p, () => navigator.clipboard.readText());
    ok(url.startsWith(URL + '#d=2001-08-15T23:00&') && url.includes('&g='), url);
    await p.keyboard.press('Escape'); ok(await p.locator('.give').count() === 0 && (await text(p, 'h1')).includes('15 августа 2001'), 'Escape');
    const f = await open(url.slice(URL.length));
    ok(await f.locator('.form').count() === 0, 'мелькнул вопрос');
    await step(f, 'cover'); ok(await sky(f, () => window.__sky.live), 'начинаем не с этой минуты');
    await f.getByRole('button', { name: 'Открыть' }).click(); await step(f, 'night');
    ok((await text(f, '[data-step=night]')).includes('Таким было небо 15 августа 2001 в 23:00'), await text(f, '[data-step=night]'));
    near(await sky(f, () => window.__sky.utc), Date.UTC(2001, 7, 15, 17), 6 * 3600000, 'не та ночь');
    await f.locator('[data-step=night]').getByRole('button').click(); await step(f, 'star');
    ok((await text(f, '[data-step=star]')).includes('светов'), 'нет звезды');
    await f.locator('[data-step=star]').getByRole('button').click(); await step(f, 'words');
    ok((await f.locator('.unwrap-say').innerText()) === 'С днём рождения!\nСмотри вверх.', await f.locator('.unwrap-say').innerText());
    await f.getByRole('button', { name: 'Остаться под этим небом' }).click(); await f.waitForSelector('.controls');
    ok(!f.url().includes('g=') && (await text(f, 'h1')).includes('15 августа 2001'), f.url());
    p.errors.push(...f.errors); await f.context().close();
    return p;
  },
  'подарок: друг дарит дальше': async () => {
    const p = await open(`#d=2001-03-10T14:00&${Z}&v=north` + giftOf(1, 'Айша', '', ''), { still: true });
    for (const s of ['cover', 'night', 'star']) { await step(p, s); if (s === 'night') ok((await text(p, '[data-step=night]')).includes('Мы его убрали'), 'про Солнце'); await p.locator(`[data-step=${s}]`).getByRole('button').click(); }
    await step(p, 'words'); ok((await text(p, '.unwrap-say')).includes('Это небо твоё'), 'без слов пусто');
    await p.getByRole('button', { name: 'Подарить небо другу' }).click();
    await p.waitForSelector('.panel input');
    await p.locator('.panel input').first().fill('05.05.1999'); await p.keyboard.press('Enter');
    await p.getByRole('button', { name: 'Показать ту ночь' }).click();
    await p.waitForSelector('.give', { timeout: 15000 });
    ok((await text(p, '.give-night')).includes('5 мая 1999, 23:00'), await text(p, '.give-night'));
    ok(await p.getByLabel('Кому').inputValue() === '', 'в форме чужие имена');
    return p;
  },
  'подарок: чужой текст остаётся текстом, порченая ссылка открывает небо': async () => {
    const p = await open(`#d=2001-08-15T23:00&${Z}&v=north` + giftOf(1, '<img src=x onerror=window.__bad=1>', '<b>Я</b>', '<script>window.__bad=1</script>'), { still: true });
    await step(p, 'cover'); ok((await text(p, 'h1')).includes('<img src=x'), await text(p, 'h1'));
    ok(await sky(p, () => !window.__bad && !document.querySelector('.unwrap img, .unwrap b, .unwrap script')), 'разметка сработала');
    // Из подарка по обычной ссылке, по другому подарку и по испорченному.
    await sky(p, `location.hash = '#d=1999-05-05T23:00&${Z}&v=north'`); await p.waitForSelector('.form');
    ok(await p.locator('.unwrap').count() === 0, 'подарок остался');
    for (const n of ['Ермек', 'Сая']) { await sky(p, `location.hash = '#d=1999-05-05T23:00&${Z}&v=north${giftOf(0, n, '', 'Привет')}'`); await p.getByText(`${n}, тебе подарили небо`).waitFor(); await p.getByRole('button', { name: 'Открыть' }).click(); await step(p, 'night'); }
    await sky(p, `location.hash = '#d=1999-05-05T23:00&${Z}&v=north&g=AAAA'`); await p.waitForSelector('.form');
    return p;
  },
  'подарок: днём читается, на телефоне помещается': async () => {
    const init = dateAt(Date.UTC(2026, 6, 15, 7)), g = giftOf(1, 'Александра-Виктория Константин', 'Данияр и вся наша компания', 'Помнишь, как мы лежали на крыше и искали спутники? Тогда было холодно, но очень хорошо. Пусть таких ночей у тебя будет много. С днём рождения, дорогой друг!');
    let last;
    for (const o of [{ size: [1280, 800] }, { size: [390, 844], phone: true }, { size: [360, 640], phone: true }, { size: [844, 390], phone: true }]) {
      if (last) await last.context().close();
      const p = last = await open(`#d=2001-03-10T14:00&${Z}&v=north${g}`, { ...o, draw: true, still: true, init });
      for (const l of ['Қаз', 'Eng', 'Рус']) {
        await p.getByRole('button', { name: l, exact: true }).click(); await p.waitForTimeout(700);
        const out = await sky(p, () => { const top = document.querySelector('.top').getBoundingClientRect().bottom, d = document.querySelector('.digits'), t = d?.checkVisibility() ? d.getBoundingClientRect() : null; return [...document.querySelectorAll('.unwrap section')].map((e) => { const r = e.getBoundingClientRect(), a = e.querySelector('.unwrap-acts').lastElementChild.getBoundingClientRect(); return r.top < top - 8 || r.bottom > innerHeight || r.right > innerWidth || (t && a.right > t.left && a.bottom > t.top) ? `${e.dataset.step} ${Math.round(r.top)}–${Math.round(r.bottom)}` : ''; }).filter(Boolean); });
        ok(!out.length, `${o.size} ${l}: не помещается ${out}`);
      }
      const lab = await p.context().newPage(), r = await contrast(p, lab, '.brand, .lang, .unwrap [data-on] :is(h1, p)');
      ok(r.worst >= 4.5, `${o.size}: контраст ${r.worst.toFixed(2)} у «${r.where}»`);
      p.note = `контраст ${r.worst.toFixed(2)}`;
    }
    return last;
  },
  'снег: слова на нём читаются, летом его нет': async () => {
    let low = 99, last;
    for (const size of [[1280, 800], [390, 844]]) {
      if (last) await last.context().close();
      const p = last = await open(`#d=2026-12-31T12:00&${Z}&v=north`, { draw: true, still: true, size, phone: size[0] < 500 }), lab = await p.context().newPage();
      for (const h of ['23:00', '08:40', '12:00', '17:20']) for (const az of ['', '&az=0']) {
        await sky(p, `location.hash = '#d=2026-12-31T${h}&${Z}&v=north${az}'`); await p.waitForTimeout(650);
        ok(await sky(p, () => window.__sky.frame.snow > 0.95 && window.__sky.frame.tree === 1), 'нет снега или ёлки');
        const r = await contrast(p, lab, size[0] < 500 ? '.s-pre, .s-date, .s-line, .s-line .word, .under .note, .hint, .act, .side' : '.hint, .act, .side');
        low = Math.min(low, r.worst); ok(r.worst >= 4.5, `${size} ${h}${az}: контраст ${r.worst.toFixed(2)} у «${r.where}»`);
      }
      await sky(p, `location.hash = '#d=2026-07-15T23:00&${Z}&v=north'`); await p.waitForTimeout(500);
      ok(await sky(p, () => window.__sky.frame.snow === 0 && window.__sky.frame.tree === 0), 'снег в июле');
    }
    last.note = `худший контраст ${low.toFixed(2)}`;
    return last;
  },
  'Луна: «посмотри сейчас» только когда она на небе': async () => {
    // Последняя четверть над Жезказганом: в 5 утра Луна высоко, в 5 вечера под горизонтом.
    const at = async (utc, hash = '') => { const p = await open(hash, { still: true, init: dateAt(utc) }); if (!hash) await p.getByRole('button', { name: 'Посмотреть небо сейчас' }).click(); await toFacts(p); return p; };
    const p = await at(Date.UTC(2026, 11, 31, 0)), look = (q) => q.locator('[data-look]').allTextContents();
    ok(/^\(Можешь посмотреть прямо сейчас: она на .+\.\)$/.test((await look(p))[0] ?? ''), `подсказка: ${await look(p)}`);
    for (const q of [await at(Date.UTC(2026, 11, 31, 12)), await at(Date.UTC(2026, 11, 31, 0), `#d=1996-08-01T01:00&${Z}&v=north`)]) { ok(!(await look(q)).length, `лишняя подсказка: ${await look(q)}`); p.errors.push(...q.errors); await q.context().close(); }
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
    const small = await sky(p, () => [...document.querySelectorAll('.ui button, .ui a, .side')].filter((e) => { if (!e.checkVisibility({ visibilityProperty: true })) return false; const r = e.getBoundingClientRect(); const y = r.top + r.height / 2, x = r.left + r.width / 2; return r.width && [-20, 20].some((d) => document.elementFromPoint(x, y + d)?.closest('button, a') !== e); }).map((e) => e.textContent));
    ok(!small.length, `мелкие кнопки: ${small}`);
    await toFacts(p); ok(await wide() <= 390, 'факты шире экрана');
    await sky(p, () => scrollTo(0, 0)); await p.waitForTimeout(200);
    const more = p.locator('.more-btn[aria-expanded=false]'); if (await more.isVisible()) await more.click();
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
    ok(await p.locator('.poster input[type=radio]').count() === 0, 'у плаката одно издание, выбирать нечего');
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
