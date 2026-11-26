// Quick visual check of the art style: node scripts/style-shots.mjs [url] [outDir] [section...]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '.';
const sections = process.argv.slice(4).length ? process.argv.slice(4) : ['1'];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
for (const n of sections) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${url}/?section=${n}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  if (n === '1') await page.screenshot({ path: `${out}/style-menu.png` });
  await page.getByText('PLAY', { exact: true }).click();
  if (n === '1') {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/style-select.png` });
  }
  await page.getByText('START', { exact: true }).click();
  await page.waitForTimeout(1800);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/style-section${n}.png` });
  await page.close();
}
console.log('ERRORS:', errors.length ? [...new Set(errors)].join('\n') : 'none');
await browser.close();
