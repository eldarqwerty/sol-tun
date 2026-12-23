/** Картинка для ссылок 1200×630: настоящий кадр сайта и название. */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ locale: 'ru-RU', reducedMotion: 'reduce', viewport: { width: 1200, height: 630 } })).newPage();
await p.goto('http://localhost:4173/sol-tun/#d=2026-12-23T00:00&at=47.783,67.767&n=Z&v=north');
await p.addStyleTag({ content: `.ui > * { display: none !important } .og { position: fixed; left: 64px; bottom: 44px; line-height: 1 } .og b { display: block; font-size: 124px; font-weight: 300; letter-spacing: -.01em } .og span { font-size: 36px; display: block; margin-top: 16px }` });
await p.evaluate(() => { const d = document.createElement('div'); d.className = 'og'; d.innerHTML = '<b>Сол түн</b><span>Небо в ту ночь</span>'; document.querySelector('main').append(d); });
await p.waitForTimeout(5000);
await p.screenshot({ path: 'public/og.png' });
await b.close();
