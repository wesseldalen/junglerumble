// End-to-end smoke test: drives the real game in Chrome, takes screenshots, collects errors.
// Usage: node scripts/browser-test.mjs [url] [outDir]
// Run it against the dev server too: React StrictMode there remounts effects, which catches
// lifecycle bugs the production build hides.
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '.';
const errors = [];
const log = (...a) => console.log(...a);

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  return page;
}
const wait = (a, b) => new Promise((r) => setTimeout(r, typeof a === 'number' ? a : b));
const hud = (page) => page.evaluate(() => document.querySelector('.hud-top')?.textContent ?? '');

// ── 1. Main flow
{
  const page = await newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await wait(3000);
  await page.screenshot({ path: `${out}/01-menu.png` });
  await page.getByRole('button', { name: /How to play/ }).click();
  await wait(500);
  await page.screenshot({ path: `${out}/02-howto.png` });
  await page.getByRole('button', { name: /Got it/ }).click();

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Start run' }).click();
  await wait(1500);
  await page.keyboard.press('Escape');
  await wait(400);
  const paused = await page.getByRole('button', { name: 'Resume' }).count();
  log('pause menu visible:', paused === 1);
  await page.screenshot({ path: `${out}/03-paused.png` });
  const t1 = await hud(page);
  await wait(800);
  const t2 = await hud(page);
  log('timer frozen while paused:', t1 === t2, JSON.stringify(t1));
  await page.getByRole('button', { name: 'Resume' }).click();
  await wait(300);

  // Run, jumping the first gap
  await page.keyboard.down('KeyD');
  await wait(1250);
  await page.keyboard.down('Space');
  await wait(350);
  await page.keyboard.up('Space');
  await wait(900);
  await page.screenshot({ path: `${out}/04-running.png` });
  await page.keyboard.up('KeyD');
  log('HUD after run:', JSON.stringify(await hud(page)));

  // Stand still until the bramble arrives
  for (let i = 0; i < 40 && !(await page.locator('.panel.result').count()); i++) await wait(500);
  await page.screenshot({ path: `${out}/05-gameover.png` });
  log('game over screen:', JSON.stringify(await page.evaluate(() => document.querySelector('.panel.result')?.textContent)));
  await page.keyboard.press('Enter');
  await wait(1500);
  log('restarted (HUD visible, no result):', (await page.locator('.hud').count()) === 1 && (await page.locator('.panel.result').count()) === 0);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await wait(800);
  log('back at menu:', (await page.locator('.logo').count()) === 1);
  await page.context().close();
}

// ── 2. Section tour
for (let n = 2; n <= 5; n++) {
  const page = await newPage();
  await page.goto(`${url}/?section=${n}`, { waitUntil: 'networkidle' });
  await wait(1500);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Start run' }).click();
  await wait(1800);
  await page.keyboard.down('KeyD');
  await wait(n === 2 ? 700 : 900);
  await page.keyboard.up('KeyD');
  await wait(600);
  await page.screenshot({ path: `${out}/1${n}-section${n}.png` });
  log(`section ${n} HUD:`, JSON.stringify(await hud(page)));
  await page.context().close();
}

// ── 3. Phone with touch controls
{
  const page = await newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: 'networkidle' });
  await wait(1500);
  await page.screenshot({ path: `${out}/20-phone-menu.png` });
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  await page.getByRole('button', { name: 'Start run' }).tap();
  await wait(1500);
  const controls = await page.locator('.tbtn').count();
  log('touch buttons:', controls);
  const right = await page.locator('.tbtn.right').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const rp = { x: right.x + right.width / 2, y: right.y + right.height / 2, id: 1 };
  await touch('touchStart', [rp]);
  await wait(900);
  await touch('touchEnd', []);
  await wait(300);
  await page.screenshot({ path: `${out}/21-phone-game.png` });
  log('phone HUD after holding right:', JSON.stringify(await hud(page)));
  await page.context().close();
}

// ── 4. Low quality
{
  const page = await newPage();
  await page.addInitScript(() => localStorage.setItem('junglerumble.settings.v1', JSON.stringify({ quality: 'low' })));
  await page.goto(url, { waitUntil: 'networkidle' });
  await wait(1500);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Start run' }).click();
  await wait(1500);
  await page.screenshot({ path: `${out}/30-low-quality.png` });
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        const t0 = performance.now();
        const tick = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : resolve((n * 1000) / (performance.now() - t0)));
        requestAnimationFrame(tick);
      }),
  );
  log('low-quality fps (headless):', fps.toFixed(0));
  await page.context().close();
}

log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].join('\n') : 'none');
await browser.close();
if (errors.length) process.exit(1);
