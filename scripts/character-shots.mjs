// Model sheets + select screen screenshots: node scripts/character-shots.mjs [url] [outDir]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
};
for (const id of (process.argv[4] ?? 'rat,croc,otter,dog,cat,parrot,duck,penguin,chicken,chameleon,fox').split(',')) {
  for (const [view, angle, anim] of [['front', 0, 'idle'], ['side', 70, 'run']]) {
    const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
    watch(page);
    await page.goto(`${url}/?preview=${id}&angle=${angle}&anim=${anim}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${out}/char-${id}-${view}.png` });
    await page.close();
  }
}
// Select screen, then pick the rat with the keyboard and start
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
watch(page);
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.getByText('PLAY', { exact: true }).click();
await page.waitForTimeout(2200);
await page.screenshot({ path: `${out}/select.png` });
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(800);
console.log('selected after 3x →:', await page.evaluate(() => document.querySelector('.char-card.on b')?.textContent));
await page.screenshot({ path: `${out}/select-rat.png` });
await page.keyboard.press('Enter');
await page.waitForTimeout(2000);
await page.keyboard.down('KeyD');
await page.waitForTimeout(700);
await page.keyboard.up('KeyD');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/ingame-rat.png` });
console.log('in game:', (await page.locator('.hud').count()) === 1);
console.log('ERRORS:', errors.length ? [...new Set(errors)].join('\n') : 'none');
await browser.close();
