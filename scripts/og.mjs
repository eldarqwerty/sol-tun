/** Картинка для ссылок 1200×630: настоящий кадр сайта и название. */
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ locale: 'ru-RU', reducedMotion: 'reduce', viewport: { width: 1200, height: 630 } })).newPage();
await p.goto('http://localhost:4173/sol-tun/#d=2026-10-10T04:50&at=47.783,67.767&n=Z&v=north');
await p.addStyleTag({ content: `.ui > *, .side { display: none !important } .og { position: fixed; left: 64px; bottom: 44px; line-height: 1 } .og svg { width: 96px; height: 112px; flex: none } .og b { display: flex; align-items: center; gap: 34px; font-size: 124px; font-weight: 300; letter-spacing: -.01em } .og span { font-size: 36px; display: block; margin-top: 16px }` });
await p.evaluate(() => { const d = document.createElement('div'); d.className = 'og'; d.innerHTML = '<b><svg viewBox="2.5 2.5 30 35"><path d="M30.37 8.48A15.5 15.5 0 1 0 30.37 31.52" fill="none" stroke="#E9705C" stroke-width="4" stroke-linecap="round"/><path d="M21 11Q22.17 18.83 30 20Q22.17 21.17 21 29Q19.83 21.17 12 20Q19.83 18.83 21 11Z" fill="#F6F1E4"/></svg>Сол түн</b><span>Небо в ту ночь</span>'; document.querySelector('main').append(d); });
await p.waitForTimeout(5000);
await p.screenshot({ path: 'public/og.png' });
await b.close();
