// node orbit/test/app.e2e.mjs [screenshot-dir]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const local = createRequire(import.meta.url);
const R = local('../rules.js'); const NIGHTS = local('../nights.js');
const PAGE = 'file://' + path.join(here, '..', 'index.html');
const shots = process.argv[2];
let fails = 0; let passes = 0;
const ok = (c, m, got = '') => { if (c) passes++; else { fails++; console.log(`FAIL  ${m}  got: ${String(got).slice(0, 300)}`); } };
const browser = await chromium.launch();

async function open(name, opts) {
  const ctx = await browser.newContext({ ...opts, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.install({ time: new Date(2026, 11, 25, 12) });
  await page.goto(PAGE);
  return {
    page, errors, text: () => page.innerText('#view'), tap: (n) => page.getByRole('button', { name: n, exact: true }).first().click(),
    next: () => page.locator('.foot .btn').last().click(),
    fits: async (what, tall) => {
      const m = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
      ok(m.x <= 0, `${name} ${what}: no sideways scroll`, m.x + 'px'); if (tall) ok(m.y <= 1, `${name} ${what}: fits without scrolling`, m.y + 'px');
    },
    shot: async (what, full = true) => { if (shots) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${shots}/${name}-${what}.png`, fullPage: full, animations: 'disabled' }); } },
    addTeams: async (names) => { for (const n of names) { await page.fill('#team', n); await page.getByRole('button', { name: 'Add table', exact: true }).click(); } },
  };
}

// The whole evening on a phone, including mistakes, a reload, a tie and an honest answer about money.
async function phone() {
  const t = await open('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const { page } = t;
  const seats = (box) => page.locator(`${box} svg`).getAttribute('aria-label');
  await t.fits('home'); await t.shot('home');
  await page.locator('#taste .option').nth(1).click();
  ok((await page.innerText('#taste-bits')).includes('That one’s true.'), 'taste: a wrong guess says so'); ok(await page.locator('#taste .option.fib').innerText() === 'The first ketchup was made from tomatoes.', 'taste: shows the fib');
  await page.fill('[data-sum=extra]', '3'); ok((await page.innerText('#sum-line')).includes('you’d be $10.60 short'), 'sums: says when it loses money', await page.innerText('#sum-line'));
  await page.fill('[data-sum=spend]', '0'); ok((await page.innerText('#sum-line')).includes('Never'), 'sums: zero spend never covers it');

  await page.getByRole('link', { name: 'Plan your first Tuesday' }).click(); await page.waitForSelector('#invite');
  ok((await t.text()).includes('29 December'), 'plan: starts on the next Tuesday'); ok(await page.locator('#start').isDisabled(), 'plan: cannot start with nobody');
  await page.fill('#place', '<b>Fern</b> Café'); ok((await page.innerText('#invite')).includes('at <b>Fern</b> Café, Tuesday 29 December, 7:00 pm'), 'plan: a typed name is text, never markup', await page.innerText('#invite'));
  await page.fill('#place', 'Fern Café'); await t.tap('5 January'); ok((await page.innerText('#invite')).includes('5 January'), 'plan: another Tuesday'); await t.tap('29 December');
  await t.addTeams(['Ants', 'Bees', 'ants']); ok((await page.innerText('#toast')).includes('already in'), 'plan: no two tables with one name');
  await t.addTeams(['Cats']); ok(await page.innerText('#start') === 'Start with 3 tables', 'plan: can start under the number, and says so', await page.innerText('#start'));
  ok(await seats('#seats') === '3 of 4 tables in', 'plan: the count is real', await seats('#seats'));
  await t.addTeams(['The Very Long Named Dogs']); ok(await seats('#seats') === 'It’s on 4 tables, 16 people', 'plan: it’s on at four', await seats('#seats'));
  await t.tap('Copy message'); await page.waitForFunction(() => document.getElementById('toast').textContent === 'Copied');
  ok((await page.evaluate(() => navigator.clipboard.readText())).startsWith('Game night at Fern Café'), 'plan: copies the invite');
  await t.fits('plan'); await t.shot('plan'); await t.tap('Start the night');

  const night = NIGHTS[0]; const list = R.steps(night);
  for (const [i, s] of list.entries()) {
    if (s.kind === 'final') break;
    if (s.kind === 'tie') {
      ok((await t.text()).includes('Only for Ants and Bees'), 'tie: only the level tables play', await t.text()); await t.shot('tie');
      await t.next(); ok(await page.locator('.chip').count() === 2, 'tie: only the level tables can win it'); await t.tap('Bees'); await t.next(); continue;
    }
    await t.fits(`${s.kind} ${s.r ?? ''}.${s.q ?? ''}`);
    if (s.kind === 'break' || (s.kind === 'round' && !s.r) || (s.q === 0)) await t.shot(`run-${String(i).padStart(2, '0')}-${s.kind}`);
    if (i === 1) {
      await t.tap('Start the clock'); await page.clock.runFor(10300); ok(await seats('#clock') === '35 seconds', 'clock: counts down', await seats('#clock'));
      ok(await page.locator('#clock .seat.on').count() === 10, 'clock: chairs empty as it runs', await page.locator('#clock .seat.on').count());
      await page.clock.runFor(36000); ok((await page.locator('#clock').textContent()).includes('Pens down'), 'clock: ends at pens down'); await t.shot('pens-down');
    }
    if (s.kind === 'reveal' && s.r === 0 && s.q === 0) { await t.tap('Ants'); await t.tap('Bees'); }
    if (s.kind === 'reveal' && s.r === 1 && s.q === 0) { await t.tap('Cats'); await t.tap('Cats'); } // a mistake, undone
    if (s.kind === 'reveal' && s.r === 2 && s.q === 0) { const c = page.getByRole('button', { name: 'Cats', exact: true }); await c.nth(0).click(); await c.nth(1).click(); } // 3 points corrected to 1
    if (i === 5) { await page.reload(); ok((await t.text()).includes(night.rounds[0].questions[2].ask), 'a reload mid-night lands on the same question', await t.text()); }
    if (i === 10) { await t.tap('Scores'); ok(/1\s*Ants\s*2\s*1\s*Bees\s*2\s*3\s*Cats\s*0/.test(await t.text()), 'scores: level tables share first', await t.text()); await t.shot('scores'); await t.tap('Close scores'); }
    if (i === 12) { await t.tap('Back'); await t.next(); }
    await t.next();
  }
  ok((await t.text()).includes('Bees win!'), 'final: the tie-break decides it', await t.text()); ok(/Cats\s*1/.test(await t.text()), 'final: the correction counted once', await t.text()); await t.fits('final'); await t.shot('final');
  await t.tap('Back'); ok((await t.text()).includes('Tie-break'), 'final: Back returns to the tie-break', await t.text()); await t.next();
  await t.tap('Finish up'); await page.waitForSelector('#report');
  await t.tap('Ants'); await t.tap('Cats'); await page.fill('[data-money=normal]', '200'); await page.fill('[data-money=tonight]', '220');
  ok((await page.innerText('#money-line')).includes('didn’t pay for itself'), 'end: tells the owner when it lost money'); await t.tap('Only for less'); await page.fill('#less', '10');
  const rep = await page.innerText('#report'); ok(rep.includes('In for next Tuesday: 2 of 4 tables') && rep.includes('falls short by $13') && rep.includes('only at $10'), 'end: the report matches what was tapped', rep);
  await t.fits('end'); await t.shot('end'); await t.tap('Set up next Tuesday'); await page.waitForSelector('#invite');
  const p = await t.text(); ok(p.includes('Ants') && p.includes('Cats') && !p.includes('Bees') && p.includes('Played already'), 'next week: only the tables that said yes', p);
  const inv = await page.innerText('#invite'); ok(inv.includes('5 January') && inv.includes('tower'), 'next week: seven days on, a new night', inv);
  await page.evaluate(() => { location.hash = 'run'; }); await page.clock.runFor(100); ok((await t.text()).includes('Plan your Tuesday'), 'a link to a night that is not on goes to the plan');
  ok(!t.errors.length, 'phone: no page errors', t.errors.join(' | ')); await page.context().close();
}

// Every screen of every night with a full room: on a TV, and on the smallest phone.
async function sweep(name, opts, tall, nights) {
  const t = await open(name, opts); const { page } = t;
  await t.fits('home'); await t.shot('home');
  for (const n of nights) {
    await page.evaluate((night) => {
      const names = ['Quizzy Rascal', 'The Mugs', 'Ada and Co', 'Table by the Door', 'No Idea', 'Two Sugars', 'Late Again', 'The Regulars'];
      localStorage.setItem('orbit-tuesdays-1', JSON.stringify({ plan: { place: 'Fern Café', date: '2026-12-29', time: '19:00', need: 4, night }, teams: names.map((x, i) => ({ id: `t${i + 1}`, name: x, size: 4 })), run: { pos: 0, scores: { x: { t1: 1 } }, until: null, tieShown: false } }));
      location.hash = 'run';
    }, n);
    await page.reload(); const list = R.steps(NIGHTS[n]);
    for (const [i, s] of list.entries()) {
      if (s.kind === 'tie') continue;
      await t.fits(`night ${n + 1} ${s.kind} ${s.r ?? ''}.${s.q ?? ''}`, tall);
      if (!s.q && (s.r === undefined || s.r === (n + 1) % 5 || s.r === 1)) await t.shot(`n${n + 1}-${String(i).padStart(2, '0')}-${s.kind}`, false);
      if (s.kind !== 'final') await page.keyboard.press('ArrowRight');
    }
    ok((await t.text()).includes('Quizzy Rascal win!'), `${name}: night ${n + 1} runs to the end from the keyboard`, await t.text());
  }
  await page.evaluate(() => { location.hash = 'plan'; }); await page.waitForSelector('#invite'); await t.fits('plan'); await t.shot('plan');
  await page.evaluate(() => { location.hash = 'end'; }); await page.waitForSelector('#report'); await t.fits('end'); await t.shot('end');
  ok(!t.errors.length, `${name}: no page errors`, t.errors.join(' | ')); await page.context().close();
}

await Promise.all([
  phone(),
  sweep('tv', { viewport: { width: 1280, height: 720 } }, true, [0, 1, 2, 3]),
  sweep('small', { viewport: { width: 320, height: 640 }, colorScheme: 'dark' }, false, [0, 1, 2, 3]),
]).catch((e) => { fails++; console.log('STOPPED', e.message.slice(0, 600)); });
await browser.close();
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
