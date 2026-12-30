/**
 * Снимки страницы. Один запуск браузера на все кадры.
 * node scripts/shot.mjs имя::#хэш::d|m|ШxВ|ШxВm::мсДо::js::мсПосле [ещё кадры...]
 * В контейнере нет видеокарты: пока идёт анимация, холст не рисуем, а перед снимком рисуем один полный кадр.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const base = process.env.URL_BASE ?? 'http://localhost:4173/sol-tun/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const job of process.argv.slice(2)) {
  const [name, hash = '', size = 'd', wait = '2500', js = '', after = '1000', opt = ''] = job.split('::');
  const mob = size.endsWith('m'), wh = /^(\d+)x(\d+)/.exec(size); // 360x640m: телефон такого размера
  const c = await b.newContext({
    locale: 'ru-RU', reducedMotion: opt.includes('still') ? 'reduce' : 'no-preference', acceptDownloads: true,
    viewport: wh ? { width: +wh[1], height: +wh[2] } : mob ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    ...(mob ? { hasTouch: true, isMobile: true } : {}),
  });
  await c.addInitScript(() => {
    const t = setInterval(() => {
      const e = window.__sky;
      if (!e?.w) return;
      clearInterval(t);
      window.__full = () => {};
      if (window.__draw) { e.quality = 0.4; e.resize(); window.__full = () => { e.quality = 1; e.resize(); }; return; }
      const r = e.renderer, d = r.draw;
      e.canvas.style.visibility = 'hidden';
      r.draw = () => {};
      window.__full = () => { r.draw = d; e.canvas.style.visibility = ''; };
    }, 10);
  });
  if (opt.includes('draw')) await c.addInitScript(() => { window.__draw = true; });
  const p = await c.newPage();
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) console.log(name, m.type(), m.text()); });
  p.on('pageerror', (e) => console.log(name, 'pageerror', e.message));
  try {
    const [q, h] = hash.startsWith('?') ? hash.split('#') : ['', hash.replace('#', '')];
    await p.goto(base + q + (h ? '#' + h : ''));
    await p.waitForTimeout(+wait);
    if (js) { const r = await p.evaluate(js); if (r !== undefined && r !== null) console.log(name, JSON.stringify(r)); await p.waitForTimeout(+after); }
    await p.evaluate(async () => {
      const e = window.__sky;
      e.wake = () => {}; cancelAnimationFrame(e.raf);
      window.__full(); e.paint();
      await new Promise((r) => setTimeout(r, 400));
    });
    await p.screenshot({ path: `shots/${name}.png`, timeout: 15000 });
  } catch (e) { console.log(name, 'СБОЙ', String(e.message).split('\n')[0]); }
  await c.close();
}
await b.close();
