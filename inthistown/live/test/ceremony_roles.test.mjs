// pickRole (ceremony.js): deterministic, 60+ roles, keyword-aware, family-safe.  node --test test/ceremony_roles.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickRole, ROLES } from '../public/game/ceremony.js';

test('60+ distinct roles', () => { assert.ok(ROLES.length >= 60, `only ${ROLES.length}`); assert.equal(new Set(ROLES).size, ROLES.length); });
test('same viewer + same comment = same role', () => {
  for (const [t, n] of [['hi', 'a'], ['can I bring my goose', 'Kayla'], ['', ''], ['😎😎', 'x']]) assert.equal(pickRole(t, n), pickRole(t, n));
});
test('keywords pick a matching role', () => {
  assert.match(pickRole('can I bring my pet goose', 'k'), /Goose|Pigeon|Duck/);
  assert.match(pickRole('I love pizza', 'k'), /Snack|Pizza|Cookie|Taste|Banana/);
  assert.match(pickRole('i just want to sleep', 'k'), /Napper|Pillow|Snooze/);
});
test('every role is short and family-safe', () => {
  const bad = /kill|dead|die|blood|gun|sex|drug|beer|stupid|idiot|hate/i;
  for (const r of ROLES) { assert.ok(r.length <= 26, r); assert.ok(!bad.test(r), r); }
});
test('different viewers spread over the list', () => {
  const s = new Set(); for (let i = 0; i < 200; i++) s.add(pickRole('hello there', 'viewer' + i));
  assert.ok(s.size >= 3);
  const g = new Set(); for (let i = 0; i < 300; i++) g.add(pickRole('zzq', 'v' + i));
  assert.ok(g.size >= 20, `generic spread ${g.size}`);
});
