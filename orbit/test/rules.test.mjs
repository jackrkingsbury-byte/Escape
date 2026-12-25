// node --test orbit/test/rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../rules.js');
const NIGHTS = require('../nights.js');
const teams = [{ id: 'a', name: 'Ants', size: 3 }, { id: 'b', name: 'Bees', size: 4 }, { id: 'c', name: 'Cats', size: 2 }];

test('Tuesdays: the next four, from any day', () => {
  assert.deepEqual(R.tuesdays(new Date(2026, 11, 25, 12), 4), ['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19']);
});
test('Tuesdays: today counts until the start time, then it rolls over', () => {
  assert.equal(R.tuesdays(new Date(2026, 11, 29, 18, 59), 1)[0], '2026-12-29');
  assert.equal(R.tuesdays(new Date(2026, 11, 29, 19, 0), 1)[0], '2027-01-05');
});
test('Tuesdays: still Tuesdays across a clock change', () => {
  for (const s of R.tuesdays(new Date(2027, 2, 1), 40)) { const [y, m, d] = s.split('-'); assert.equal(new Date(y, m - 1, d).getDay(), 2, s); }
});
test('dates and times read like speech', () => {
  assert.equal(R.day('2027-01-05'), '5 January');
  assert.deepEqual(['19:00', '12:05', '00:30'].map(R.clock), ['7:00 pm', '12:05 pm', '12:30 am']);
});

test('a tap gives points, the same tap takes them back, another tap changes them', () => {
  let s = R.award({}, '2.0', 'a', 3); assert.equal(R.total(s, 'a'), 3);
  s = R.award(s, '2.0', 'a', 1); assert.equal(R.total(s, 'a'), 1);
  s = R.award(s, '2.0', 'a', 1); assert.equal(R.total(s, 'a'), 0);
});
test('equal scores share a place and the next place is skipped', () => {
  const s = { x: { a: 2, b: 2, c: 1 } };
  assert.deepEqual(R.ranking(teams, s).map((t) => [t.id, t.place]), [['a', 1], ['b', 1], ['c', 3]]);
});
test('the tie-break only appears when the top is level, both forwards and backwards', () => {
  const list = R.steps(NIGHTS[0]); const tie = list.findIndex((s) => s.kind === 'tie');
  const level = { x: { a: 2, b: 2 } }; const clear = { x: { a: 2 } };
  assert.equal(R.move(list, tie - 1, 1, teams, level), tie);
  assert.equal(R.move(list, tie - 1, 1, teams, clear), tie + 1);
  assert.equal(R.move(list, tie + 1, -1, teams, clear), tie - 1);
  // points won in the tie-break must not hide the tie-break when the host steps back
  assert.equal(R.move(list, tie + 1, -1, teams, { ...level, tie: { a: 1 } }), tie);
});
test('Next and Back stop at the ends', () => {
  const list = R.steps(NIGHTS[0]);
  assert.equal(R.move(list, 0, -1, teams, {}), 0);
  assert.equal(R.move(list, list.length - 1, 1, teams, {}), list.length - 1);
});
test('the clock never goes below zero', () => { assert.equal(R.secondsLeft(1000, 5000), 0); assert.equal(R.secondsLeft(5000, 1001), 4); });

test('did it pay for itself: yes, no, and worse than a normal night', () => {
  assert.deepEqual(R.payback({ normal: 200, tonight: 320, keep: 60, price: 25 }), { extra: 120, kept: 72, after: 47 });
  assert.equal(R.payback({ normal: 200, tonight: 220, keep: 60, price: 25 }).after, -13);
  assert.equal(R.payback({ normal: 200, tonight: 150, keep: 60, price: 25 }).after, -55);
});
test('people needed to cover the price', () => {
  assert.equal(R.breakEven({ spend: 8, keep: 60, price: 25 }), 6);
  assert.equal(R.breakEven({ spend: 5, keep: 50, price: 25 }), 10);
  assert.equal(R.breakEven({ spend: 0, keep: 60, price: 25 }), null);
});
test('the invite says where, when, how many are needed, and never claims anyone has joined', () => {
  const t = R.invite({ place: 'Fern Café', date: '2026-12-29', time: '19:00', need: 4 }, NIGHTS[0]);
  assert.match(t, /Fern Café, Tuesday 29 December, 7:00 pm/); assert.match(t, /done by about 8:15 pm/); assert.match(t, /on when 4 tables say yes/); assert.doesNotMatch(t, /already|joined|spots left|hurry/i);
});
test('the report tells the truth when the night loses money or the answer is no', () => {
  const t = R.report({ plan: { place: '', date: '2026-12-29' }, night: NIGHTS[0], teams, scores: { x: { b: 2 } }, back: ['a'], money: { normal: 200, tonight: 180, keep: 60 }, pay: 'no', price: 25 });
  assert.match(t, /3 tables, 9 people/); assert.match(t, /Winner: Bees, 2 points/); assert.match(t, /1 of 3 tables/);
  assert.match(t, /\$20 less than a normal Tuesday.*falls short by \$37/); assert.match(t, /Would pay \$25 for next Tuesday: no/);
});

test('every night is complete: five rounds, sixteen questions, a tie-break', () => {
  assert.equal(NIGHTS.length, 4);
  for (const n of NIGHTS) {
    assert.deepEqual(n.rounds.map((r) => r.kind), ['same', 'fib', 'list', 'close', 'dare'], n.name);
    assert.equal(n.rounds.reduce((s, r) => s + r.questions.length, 0), 16, n.name);
    assert.ok(n.tie.ask && n.tie.answer);
  }
});
test('no question is used twice across the four nights', () => {
  const all = NIGHTS.flatMap((n) => [n.tie, ...n.rounds.flatMap((r) => r.questions)]).flatMap((q) => q.options || q.ask);
  assert.equal(new Set(all).size, all.length);
});
test('every fact has a source, and the fib is not always in the same place', () => {
  const spots = new Set();
  for (const n of NIGHTS) for (const r of n.rounds) for (const q of r.questions) {
    if (r.kind === 'fib') { assert.equal(q.options.length, 3); assert.equal(q.sources.length, 3); assert.ok(q.truth); q.sources.forEach(([l, u]) => assert.ok(l && /^https:\/\//.test(u))); spots.add(q.fib); }
    if (r.kind === 'close') assert.ok(q.source[0] && (q.source[1] === null || /^https:\/\//.test(q.source[1])));
  }
  assert.equal(spots.size, 3);
});
test('the answers worked out by hand are right', () => {
  const a = Object.fromEntries(NIGHTS.flatMap((n) => [n.tie, ...n.rounds[3].questions]).filter((q) => !q.source[1]).map((q) => [q.ask, Number(q.answer.replace(/,/g, ''))]));
  const want = [60 * 24 * 7, 365 * 24, [1, 2, 3, 4, 5, 6, 7, 8].reduce((s, n) => s + n * n, 0), 365 * 4 + 1, 2 * 21, 28 * 24 * 60, 24 * 60 * 60];
  assert.deepEqual(Object.values(a).sort((x, y) => x - y), want.sort((x, y) => x - y));
});
