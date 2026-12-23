/**
 * Снимки страницы. Один запуск браузера на все кадры.
 * node scripts/shot.mjs имя::#хэш::d|m::мсДо::js::мсПосле [ещё кадры...]
 * В контейнере нет видеокарты, поэтому до снимка рисуем мелко, а сам снимок делаем в полном размере.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const base = process.env.URL_BASE ?? 'http://localhost:4173/sol-tun/';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const job of process.argv.slice(2)) {
  const [name, hash = '', size = 'd', wait = '2500', js = '', after = '1000'] = job.split('::');
  const mob = size === 'm';
  const c = await b.newContext({ locale: 'ru-RU', ...(mob ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }) });
  await c.addInitScript(() => {
    const t = setInterval(() => { if (window.__sky?.w) { window.__sky.quality = 0.3; window.__sky.resize(); clearInterval(t);
      // Ждём видеокадр сразу: иначе у программного рендера копится очередь и страница встаёт.
      const e = window.__sky, r = e.renderer, d = r.draw.bind(r), px = new Uint8Array(4), gl = r.gl; let last = 0;
      if (gl) r.draw = (f) => { d(f); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { if (performance.now() - last < 90) { setTimeout(() => { last = performance.now(); cb(performance.now()); }, 90); } else { last = performance.now(); cb(t); } }); } }, 20);
  });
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
      e.paused.add('shot');
      e.wake = () => {}; cancelAnimationFrame(e.raf);
      e.quality = 1; e.resize();
      await new Promise((r) => setTimeout(r, 60));
    });
    await p.screenshot({ path: `shots/${name}.png`, timeout: 15000 });
  } catch (e) { console.log(name, 'СБОЙ', String(e.message).split('\n')[0]); }
  await c.close();
}
await b.close();
