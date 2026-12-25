import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Load it the way the page does: as a plain script.
const ctx = vm.createContext({ crypto: globalThis.crypto });
vm.runInContext(fs.readFileSync(new URL('../rules.js', import.meta.url), 'utf8'), ctx);
const R = ctx.JolRules;

const now = Date.parse('2027-01-05T10:00:00');
const g = (n, paid = 15000, status = 'going') => ({ id: 'g' + n, code: 'CODE' + n, name: 'G' + n, paid, total: paid ? R.checkout(paid).total : 0, status });
const ev = (over = {}) => ({ type: 'event', status: 'live', feePaid: true, title: 'x', place: 'Hall', capacity: 100, price: 15000, ages: 'all', venueOk: true,
  startsAt: '2027-01-08T18:00', endsAt: '2027-01-08T22:00', guests: [], ...over });

test('100 tickets at R150: Jol R1 500 in total, host R13 549', () => {
  const m = R.money(ev({ guests: Array.from({ length: 100 }, (_, i) => g(i)) }));
  assert.equal(m.sales, 1500000);
  assert.equal(m.jolGets, 150000);
  assert.equal(m.hostGets, 1354900);
});
test('the R49 is the least Jol earns, and a host never owes more', () => {
  assert.equal(R.money(ev()).jolGets, 4900);
  const small = R.money(ev({ guests: [g(1)] }));
  assert.equal(small.jolGets, 4900);
  assert.equal(small.hostGets, 15000);
});
test('money is never lost: host + Jol = sales + register fee', () => {
  for (const n of [0, 1, 3, 4, 17, 99]) {
    const m = R.money(ev({ guests: Array.from({ length: n }, (_, i) => g(i, 3333)) }));
    assert.equal(m.hostGets + m.jolGets, m.sales + 4900);
  }
});
test('booking fee always covers the card cost, without overcharging', () => {
  for (let p = 2000; p <= 100000; p += 777) {
    const c = R.checkout(p), left = c.total - R.cardCost(c.total);
    assert.ok(left >= p && left <= p + 2, `${p} leaves ${left}`);
  }
  assert.equal(R.checkout(0).total, 0);
});
test('refunded and unapproved guests do not count as sales', () => {
  assert.equal(R.money(ev({ guests: [g(1, 15000, 'refunded'), g(2, 15000, 'asked'), g(3)] })).sold, 1);
});
test('host is paid the next working day, never before the event', () => {
  const e = ev({ guests: [g(1)] }); // ends Friday
  assert.equal(R.payoutDate(e.endsAt).getDay(), 1);
  assert.equal(R.payoutStatus(e, now), 'held');
  assert.equal(R.payoutStatus(e, Date.parse('2027-01-11T09:00:00')), 'due');
});
test('events need an ID check and the fee; house parties need neither', () => {
  assert.equal(R.stepsToPublish(ev({ feePaid: false }), { idCheck: null }).join(), 'id,fee');
  assert.equal(R.stepsToPublish(ev({ feePaid: false }), { idCheck: 'failed' }).join(), 'id,fee');
  assert.equal(R.stepsToPublish(ev({ feePaid: false }), { idCheck: 'passed' }).join(), 'fee');
  assert.equal(R.stepsToPublish({ type: 'house' }, { idCheck: null }).length, 0);
});
test('house parties cannot charge, need an adult, and cap at 40', () => {
  const h = ev({ type: 'house', price: 0, capacity: 40, adultThere: true });
  assert.equal(Object.keys(R.problems(h, now)).length, 0);
  assert.ok(R.problems({ ...h, price: 5000 }, now).price);
  assert.ok(R.problems({ ...h, adultThere: false }, now).adultThere);
  assert.ok(R.problems({ ...h, capacity: 41 }, now).capacity);
});
test('event drafts: alcohol forces 18+, venue must agree, dates and prices make sense', () => {
  assert.equal(Object.keys(R.problems(ev(), now)).length, 0);
  assert.equal(Object.keys(R.problems(ev({ price: 0 }), now)).length, 0);
  assert.ok(R.problems(ev({ alcohol: true }), now).ages);
  assert.ok(!R.problems(ev({ alcohol: true, ages: '18' }), now).ages);
  assert.ok(R.problems(ev({ venueOk: false }), now).venueOk);
  assert.ok(R.problems(ev({ startsAt: '2026-01-01T10:00' }), now).startsAt);
  assert.ok(R.problems(ev({ endsAt: '2027-01-08T17:00' }), now).endsAt);
  assert.ok(R.problems(ev({ startsAt: '' }), now).startsAt);
  for (const price of [NaN, 500, 100001]) assert.ok(R.problems(ev({ price }), now).price);
});
test('a house party address stays hidden until the host approves', () => {
  const h = ev({ type: 'house', place: '12 Oak St' });
  assert.equal(R.placeFor(h, null, false), null);
  assert.equal(R.placeFor(h, { status: 'asked' }, false), null);
  assert.equal(R.placeFor(h, { status: 'going' }, false), '12 Oak St');
  assert.equal(R.placeFor(h, null, true), '12 Oak St');
});
test('cannot join when full, over, draft or cancelled', () => {
  assert.ok(R.canJoin(ev(), now).ok);
  assert.ok(!R.canJoin(ev({ capacity: 1, guests: [g(1)] }), now).ok);
  assert.ok(!R.canJoin(ev({ status: 'draft' }), now).ok);
  assert.ok(!R.canJoin(ev({ status: 'cancelled' }), now).ok);
  assert.ok(!R.canJoin(ev(), Date.parse('2027-02-01')).ok);
});
test('a ticket works once', () => {
  const e = ev({ guests: [g(1), g(2, 15000, 'asked')] });
  assert.ok(R.checkIn(e, ' code-1 ', now).ok);
  assert.match(R.checkIn(e, 'CODE1', now).why, /already in/);
  assert.ok(!R.checkIn(e, 'CODE2', now).ok);
  assert.ok(!R.checkIn(e, 'NOPE', now).ok);
});
test('cancelling refunds everything buyers paid, once', () => {
  const e = ev({ guests: [g(1), g(2)] }), each = R.checkout(15000).total;
  assert.equal(R.cancel(e).refunded, each * 2);
  assert.equal(R.cancel(e).refunded, 0);
  assert.equal(R.money(e).sales, 0);
  assert.equal(R.money(e).jolGets, 4900);
  assert.equal(R.payoutStatus(e, now), 'refunded');
});
test('typed amounts', () => {
  assert.equal(R.toCents('R1 500,50'), 150050);
  assert.equal(R.toCents('150'), 15000);
  assert.ok(Number.isNaN(R.toCents('abc')));
  assert.ok(Number.isNaN(R.toCents('')));
  assert.equal(R.rand(1354900), 'R13 549');
});
test('codes avoid look-alikes and never repeat', () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) { const c = R.newCode(6, seen); assert.match(c, /^[A-HJKMNP-Z2-9]{6}$/); assert.ok(!seen.has(c)); seen.add(c); }
});
