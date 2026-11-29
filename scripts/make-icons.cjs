// Erzeugt PNG-Icons aus apps/web/public/icon.svg (PWA, Windows, Android). Benötigt Playwright/Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'apps/web/public/icon.svg'), 'utf8');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (size, out, opts = {}) => {
    const pad = opts.pad ?? 0;
    const inner = Math.round(size * (1 - 2 * pad));
    const bg = opts.bg ?? 'transparent';
    const radius = opts.round ? '50%' : '0';
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${bg};border-radius:${radius};overflow:hidden">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await p.screenshot({ path: out, omitBackground: true });
  };
  await shot(192, path.join(root, 'apps/web/public/icon-192.png'));
  await shot(512, path.join(root, 'apps/web/public/icon-512.png'));
  await shot(256, path.join(root, 'apps/desktop/build/icon.png'));
  const res = path.join(root, 'apps/web/android/app/src/main/res');
  if (fs.existsSync(res)) {
    for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
      await shot(s, path.join(res, `mipmap-${d}/ic_launcher.png`));
      await shot(s, path.join(res, `mipmap-${d}/ic_launcher_round.png`), { round: true, bg: '#16324f', pad: 0.06 });
      await shot(Math.round(s * 2.25), path.join(res, `mipmap-${d}/ic_launcher_foreground.png`), { pad: 0.2 });
    }
  }
  await b.close();
  console.log('Icons erzeugt.');
})();
