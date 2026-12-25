// node jol/test/app.e2e.mjs [screenshot-dir]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const URL = 'file://' + path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
const shots = process.argv[2];
let fails = 0;
const ok = (c, m, x = '') => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}${c ? '' : '  got: ' + x}`); if (!c) fails++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const text = () => page.innerText('#view');
const has = async (s, m) => {
  await page.waitForFunction((x) => document.querySelector('#view').innerText.includes(x), s, { timeout: 2000 }).catch(() => {});
  const t = await text(); ok(t.includes(s), m, t.slice(0, 300));
};
const shot = async (n) => {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, `${n}: no sideways scroll`, wide + 'px');
  if (shots) await page.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
};
const btn = (n) => page.getByRole('button', { name: n, exact: false }).first().click();

await page.goto(URL); await page.evaluate(() => document.fonts.ready);
ok(!(await text()).includes('Pool Party'), 'house party is not listed publicly');
await shot('1-home');

// guest: house party
await page.fill('[name=code]', 'pool25'); await btn('Open');
await has('Shown once the host approves you', 'address hidden before approval');
ok(!(await page.content()).includes('1 Example Street'), 'address is not in the page at all');
await page.fill('[name=name]', '<img src=x onerror=alert(1)>'); await btn('Ask to come');
await btn('Demo: say yes'); await has('1 Example Street', 'address shown after approval');
ok(await page.locator('main img').count() === 0, 'names cannot inject HTML');

// guest: paid ticket
await page.goto(URL + '#/'); await page.getByRole('link', { name: /Padel Social/ }).click();
await has('R156.37', 'full price shown before paying'); await shot('2-event');
await page.fill('[name=name]', 'Jamie'); await btn('Pay R156.37');
await has('Show this at the door', 'ticket appears'); ok(await page.locator('.qr svg').count() === 2, 'QR drawn for each ticket');
await shot('3-tickets');

// host: registered event
await page.goto(URL + '#/host'); await shot('4-host');
await page.getByRole('link', { name: /Registered event/ }).click();
await btn('Next'); await has('Give it a name.', 'empty form explains what is missing');
await page.fill('[name=title]', 'Summer Closing Night'); await page.fill('[name=place]', 'Town Hall');
await page.fill('[name=capacity]', '100'); await page.fill('[name=price]', '150');
await has('Sell all 100 and you get R13 549', 'live earnings while typing');
await page.check('[name=alcohol]'); await page.check('[name=venueOk]'); await btn('Next');
await has('have to be 18+', 'alcohol forces 18+'); ok(await page.inputValue('[name=title]') === 'Summer Closing Night', 'form keeps what was typed');
await page.uncheck('[name=alcohol]'); await shot('5-form'); await btn('Next');
ok(await page.getByRole('button', { name: 'Pay (demo)' }).isDisabled(), 'cannot pay before the ID check');
await btn('Demo: under 18'); await has('didn’t pass', 'under-18 host is refused');
const id = page.url().split('/').pop();
await page.goto(URL + '#/'); ok(!(await text()).includes('Summer Closing Night'), 'draft is not listed');
await page.goto(URL + '#/m/' + id); await btn('Demo: pass'); await shot('6-steps'); await btn('Pay (demo)');
await btn('Demo: add 10'); await has('10 of 100', 'guests added'); await has('R1 399', '10 x R150, less 10%, plus the R49 back');
const code = await page.locator('.list .soft').first().innerText();
await page.fill('[name=code]', code); await btn('Check in'); await has(' is in.', 'ticket checks in');
await page.fill('[name=code]', code); await btn('Check in'); await has('already in', 'same ticket is refused twice');
await shot('7-manage');
await page.goto(URL + '#/money'); await has('R600 an event, R3 000 a month', 'what-if sums'); await shot('8-owner');
await page.reload(); await page.goto(URL + '#/m/' + id); await has('10 of 100', 'survives a reload');
await btn('Cancel and refund'); await has('Tap again to cancel', 'cancelling asks first'); await has('10 of 100', 'nothing cancelled on the first tap');
await btn('Tap again to cancel'); await has('R1 563.70 went back', 'cancelling refunds everyone in full');
await page.goto(URL + '#/'); ok(!(await text()).includes('Summer Closing Night'), 'cancelled event leaves the list');

// host: house party
await page.goto(URL + '#/new/house'); ok(await page.locator('[name=price]').count() === 0, 'house party has no price field');
await page.fill('[name=title]', 'Braai'); await page.fill('[name=place]', '2 Example Road'); await btn('Create'); await has('An adult has to be there', 'adult required');
await page.check('[name=adultThere]'); await btn('Create'); await btn('Demo: add 10'); await has('Asking to come', 'host approves guests');
await btn('Let in'); await has('8 of 25', 'approved guest joins the list');

await page.setViewportSize({ width: 1280, height: 850 }); await page.goto(URL + '#/'); await shot('9-desktop');
await page.setViewportSize({ width: 320, height: 640 }); for (const r of ['', 'host', 'new/event', 'money', 'tickets']) { await page.goto(URL + '#/' + r); await shot('320-' + (r.replace('/', '-') || 'home')); }
await btn('Start over'); await btn('Tap again to clear'); await page.waitForTimeout(100); await page.goto(URL + '#/host'); ok(!(await text()).includes('Braai'), 'start over clears the demo');
ok(errors.length === 0, 'no console errors', errors.join(' | '));
await browser.close(); console.log(fails ? `\n${fails} FAILED` : '\nAll passed'); process.exit(fails ? 1 : 0);
