// End-to-end multiplayer test: several separate browser sessions (each its own anonymous player)
// play together through the real UI, against the Firebase emulators.
//   npm run emulators            (in one terminal)
//   npm run dev                  (in another)
//   node scripts/multiplayer-test.mjs [url] [outDir]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '.';
const errors = [];
const log = (...a) => console.log(...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, what) => {
  log(`${ok ? 'PASS' : 'FAIL'}  ${what}`);
  if (!ok) failures++;
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

async function player(name) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 680 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`[${name}] ${m.text()}`));
  return { name, ctx, page };
}

const lobbyNames = (p) => p.page.$$eval('.mp-seat:not(.empty) .mp-seat-name', (els) => els.map((e) => e.textContent.replace(' (you)', '').trim()).sort());
const lobbyAnimals = (p) => p.page.$$eval('.mp-seat:not(.empty) .mp-animal', (els) => els.map((e) => e.textContent.trim()).sort());
const readyTags = (p) => p.page.$$eval('.mp-seat .tag.ready', (els) => els.length);
const match = (p) =>
  p.page.evaluate(() => {
    const m = window.__match;
    if (!m) return null;
    const players = {};
    for (const [id, pl] of m.sim.players) players[id] = { x: pl.position.x, y: pl.position.y, alive: pl.isAlive, cause: pl.eliminatedBy };
    return { round: m.match.round, uid: m.uid, ticks: m.ticks, host: !!m.host, roster: m.roster.length, players };
  });
const resultText = (p) => p.page.$eval('.mp-results', (e) => ({ title: e.querySelector('.mp-title').textContent, order: [...e.querySelectorAll('.mp-ranking .name')].map((n) => n.textContent.replace(' (you)', '')) })).catch(() => null);

async function openOnline(p, name, animal) {
  await p.page.goto(url, { waitUntil: 'networkidle' });
  await wait(1200);
  await p.page.getByRole('button', { name: 'Play online' }).click();
  await p.page.waitForSelector('.mp-home');
  await p.page.fill('.mp-field input', name);
  await p.page.getByRole('radio', { name: animal }).click();
}

// ── 1. Host creates a lobby
const host = await player('host');
await openOnline(host, 'Hosty', 'Fox');
await host.page.screenshot({ path: `${out}/mp-01-home.png` });
await host.page.getByRole('button', { name: 'Create lobby' }).click();
await host.page.waitForSelector('.mp-code', { timeout: 20000 });
const code = (await host.page.textContent('.mp-code')).trim();
check(/^[A-HJ-NP-Z2-9]{5}$/.test(code), `room created with code ${code}`);
check(new URL(host.page.url()).searchParams.get('room') === code, 'URL carries the room code');
await host.page.getByRole('button', { name: 'Copy code' }).click();
check((await host.page.evaluate(() => navigator.clipboard.readText())) === code, 'COPY CODE puts the code on the clipboard');

// ── 2. One joins by invite link, one by typing the code
const p2 = await player('p2');
await p2.page.goto(`${url}/?room=${code}`, { waitUntil: 'networkidle' });
await p2.page.waitForSelector('.mp-code', { timeout: 20000 });
await p2.page.getByRole('radio', { name: 'Chicken' }).click();
const p3 = await player('p3');
await openOnline(p3, 'Third', 'Chameleon');
await p3.page.fill('.mp-join input', code.toLowerCase());
await p3.page.getByRole('button', { name: 'Join', exact: true }).click();
await p3.page.waitForSelector('.mp-code', { timeout: 20000 });
const p4 = await player('p4');
await openOnline(p4, 'Fourth', 'Rat');
await p4.page.fill('.mp-join input', code);
await p4.page.getByRole('button', { name: 'Join', exact: true }).click();
await p4.page.waitForSelector('.mp-code', { timeout: 20000 });
const all = [host, p2, p3, p4];
await wait(1500);
const names = await Promise.all(all.map(lobbyNames));
check(names.every((n) => n.length === 4 && JSON.stringify(n) === JSON.stringify(names[0])), `everyone sees the same 4 players: ${names[0].join(', ')}`);
const animals = await Promise.all(all.map(lobbyAnimals));
check(JSON.stringify(animals[0]) === JSON.stringify(['Chameleon', 'Chicken', 'Fox', 'Rat']) && animals.every((a) => JSON.stringify(a) === JSON.stringify(animals[0])), `character choices synchronise: ${animals[0].join(', ')}`);
check((await host.page.$$eval('.tag.host', (e) => e.length)) === 1, 'one host is shown');

// ── 3. Errors: unknown room, bad code
const p5 = await player('p5');
await openOnline(p5, 'Nobody', 'Dog');
await p5.page.fill('.mp-join input', 'ZZZZZ');
await p5.page.getByRole('button', { name: 'Join', exact: true }).click();
await p5.page.waitForSelector('.mp-error', { timeout: 15000 });
check(/doesn't exist/.test(await p5.page.textContent('.mp-error')), 'joining a missing room shows a friendly error');

// ── 4. Ready up and start
const startBtn = () => host.page.locator('.mp-lobby-actions .btn.primary');
check(await startBtn().isDisabled(), 'START is disabled until everyone is ready');
await p2.page.getByRole('button', { name: 'Ready', exact: true }).click();
await p3.page.getByRole('button', { name: 'Ready', exact: true }).click();
await wait(800);
check(await startBtn().isDisabled(), 'START stays disabled while one player is not ready');
await p4.page.getByRole('button', { name: 'Ready', exact: true }).click();
await wait(1200);
check((await Promise.all(all.map(readyTags))).every((n) => n === 3), 'ready states synchronise');
await host.page.screenshot({ path: `${out}/mp-02-lobby.png` });
check(!(await startBtn().isDisabled()), 'START is enabled when everyone is ready');
check((await p2.page.locator('.mp-lobby-actions .btn.primary', { hasText: 'Start' }).count()) === 0, 'only the host has a START button');
await startBtn().click();

// ── 5. A late joiner is refused while the match runs
await host.page.waitForSelector('.mp-countdown', { timeout: 10000 });
await p5.page.fill('.mp-join input', code);
await p5.page.getByRole('button', { name: 'Join', exact: true }).click();
await wait(2500);
check(/already started/.test((await p5.page.textContent('.mp-error').catch(() => '')) ?? ''), 'joining a started match is refused with a friendly error');
await p5.ctx.close();

// ── 6. The round: everyone in the same synchronised session
await Promise.all([p2, p3, p4].map((p) => p.page.waitForSelector('.mp-countdown', { timeout: 10000 })));
await p2.page.screenshot({ path: `${out}/mp-03-countdown.png` });
await wait(4500);
const ms = await Promise.all(all.map(match));
check(ms.every((m) => m && m.roster === 4 && m.round === 1), 'all four are in round 1 with the same roster');
check(ms.filter((m) => m.host).length === 1, 'exactly one device runs the authoritative simulation');
const ticks = ms.map((m) => m.ticks);
check(Math.max(...ticks) - Math.min(...ticks) < 30, `clocks agree (ticks ${ticks.join(' / ')})`);

// Host and p2 run (holding right, jumping now and then); p3 stays put and gets caught.
const runner = (p) => {
  let alive = true;
  (async () => {
    await p.page.keyboard.down('KeyD');
    while (alive) {
      await p.page.keyboard.down('Space');
      await wait(300);
      await p.page.keyboard.up('Space');
      await wait(450);
    }
  })().catch(() => {});
  return () => {
    alive = false;
    return p.page.keyboard.up('KeyD').catch(() => {});
  };
};
const stopHost = runner(host);
const stopP2 = runner(p2);
const stopP4 = runner(p4);
await wait(2500);
await p3.page.screenshot({ path: `${out}/mp-04-running-p3-view.png` });
await host.page.screenshot({ path: `${out}/mp-05-running-host-view.png` });

// Remote players move: p3 (standing) sees p2 moving, and roughly where the host has them.
const [h1, v1] = await Promise.all([match(host), match(p3)]);
const p2id = (await match(p2)).uid;
const hostX = h1.players[p2id].x;
const p3sees = v1.players[p2id].x;
check(p3sees > 3, `p3 sees p2's runner moving (x=${p3sees.toFixed(1)})`);
check(Math.abs(hostX - p3sees) < 4, `p3's view of p2 tracks the host's (host ${hostX.toFixed(1)}, p3 ${p3sees.toFixed(1)})`);
const own = (await match(p2)).players[p2id];
check(Math.abs(own.x - hostX) < 4, `p2's predicted position stays close to the host's (p2 ${own.x.toFixed(1)}, host ${hostX.toFixed(1)})`);
const jumping = await p3.page.evaluate((id) => {
  const ys = [];
  return new Promise((res) => {
    const t = setInterval(() => {
      ys.push(window.__match.sim.getPlayer(id).position.y);
      if (ys.length > 30) {
        clearInterval(t);
        res(Math.max(...ys) - Math.min(...ys));
      }
    }, 50);
  });
}, p2id);
check(jumping > 0.8, `p3 sees p2 jumping and falling (height range ${jumping.toFixed(2)} m)`);

// ── 7. Eliminations and the result
const deadline = Date.now() + 90000;
while (Date.now() < deadline && !(await resultText(p3))) await wait(1000);
stopHost();
stopP2();
stopP4();
const views = await Promise.all(all.map(resultText));
check(views.every((v) => v), 'everyone gets the results screen');
check(views.every((v) => v && JSON.stringify(v.order) === JSON.stringify(views[0].order)), `everyone sees the same ranking: ${views[0]?.order.join(' > ')}`);
const finalH = await match(host);
const finalP3 = await match(p3);
const finals = await Promise.all([p2, p4].map(match));
const sameDeaths = [finalP3, ...finals].every((v) => Object.keys(finalH.players).every((id) => finalH.players[id].alive === v.players[id].alive));
if (!sameDeaths) log('  host:', JSON.stringify(finalH.players), '\n  p3:', JSON.stringify(finalP3.players));
check(sameDeaths, 'eliminations agree between host and clients');
const p3id = finalP3.uid;
check(!finalH.players[p3id].alive && ['bramble', 'water'].includes(finalH.players[p3id].cause), `the runner who stood still was eliminated (${finalH.players[p3id].cause})`);
const p3place = views[0]?.order.indexOf('Third');
check(finalH.players[p3id].alive ? p3place === 0 : p3place >= 0, `Third's place matches the host's simulation (place ${p3place + 1})`);
const titles = views.map((v) => v?.title);
log('  result titles:', titles.join(' | '));
check(titles.filter((t) => t === 'You win!').length === 1, 'exactly one player is told they won');
await p3.page.screenshot({ path: `${out}/mp-06-results.png` });

// ── 8. Play again
await host.page.getByRole('button', { name: 'Play again' }).click();
await Promise.all(all.map((p) => p.page.waitForSelector('.mp-countdown', { timeout: 10000 })));
await wait(5000);
const round2 = await Promise.all(all.map(match));
check(round2.every((m) => m?.round === 2), 'PLAY AGAIN starts round 2 for everyone');

// ── 9. A player closes their browser mid-round
await p3.ctx.close();
await wait(6500);
const afterClose = await match(host);
check(afterClose.players[p3id].cause === 'disconnect' || afterClose.players[p3id].alive === false, `a player who closes the browser is out of the round (${afterClose.players[p3id].cause})`);

// ── 10. The host leaves: the match ends cleanly and p2 takes over the room
await host.ctx.close();
await p2.page.waitForSelector('.mp-notice', { timeout: 15000 }).catch(() => {});
const notice = await p2.page.textContent('.mp-notice').catch(() => '');
check(/host/i.test(notice ?? ''), `the remaining player is told the host left ("${notice?.replace('OK', '').trim()}")`);
await p2.page.waitForSelector('.mp-lobby', { timeout: 20000 }).catch(() => {});
check((await p2.page.locator('.mp-lobby').count()) === 1, 'the room returns to the lobby');
check((await p2.page.$$eval('.mp-seat.me .tag.host', (e) => e.length)) === 1, 'the remaining player is now the host');
await p2.page.screenshot({ path: `${out}/mp-07-new-host.png` });

// ── 11. Refresh keeps you in the room
await p2.page.reload({ waitUntil: 'networkidle' });
await p2.page.waitForSelector('.mp-code', { timeout: 20000 }).catch(() => {});
check(((await p2.page.textContent('.mp-code').catch(() => '')) ?? '').trim() === code, 'a refresh rejoins the same room');

// ── 12. Leave
await p2.page.getByRole('button', { name: 'Leave lobby' }).click();
await p2.page.waitForSelector('.mp-home', { timeout: 10000 });
check(true, 'leaving returns to the online home screen');

await browser.close();
log(errors.length ? `\nPage errors:\n${errors.slice(0, 12).join('\n')}` : '\nNo page errors.');
log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
