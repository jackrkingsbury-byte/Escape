// "In this town… only ___ get in!" — the town rules.
//
// Every rule is CHECKED against the real data the overlay has received for that viewer (their real name, their real
// comments, when they really joined, real likes/follows/shares). Nothing is random at check time; the only random
// thing is WHICH rule the town announces (and, for 'letter', which letter).
//
// Viewer fields used (filled by game.js from real events):
//   v.nickname, v.name (handle), v.joinedAt (ms), v.comments [{ text, ts }], v.likes, v.followed, v.shared
//
// Rule shape: { id, weight, text(p), check(v, ctx, p) → { pass, why }, when?(ctx) → bool, param?(rand), hint? }
//   hint   — rules viewers can still meet by typing in chat ("say a food! 🍕") have one: game.js keeps such a rule as
//            TONIGHT'S RULE for a few turns (config timings.tonightTurns) with a chip, so the chat can play along
//   text   — what comes after "In this town…", shown on the rule card and read by the narrator
//   why    — the short proof line shown under the verdict ("'Jessie' has an E ✔")
// To turn rules on/off use config.json "rules" (see README); ids are the keys below.

import { lettersOf, hasEmoji } from './text.js';

const fold = (s = '') => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nameOf = (v) => v.nickname || v.name || '';
const short = (s, n = 16) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
const q = (v) => `"${short(v.display || nameOf(v))}"`;
const allText = (v) => (v.comments || []).map((c) => c.text).join(' \n ');
const anyComment = (v, fn) => (v.comments || []).some((c) => fn(c.text || ''));
const hasWord = (text, words) => { const t = ' ' + fold(text).replace(/[^\p{L}\p{N}\s]/gu, ' ') + ' '; return words.some((w) => t.includes(' ' + w + ' ') || (w.length > 4 && t.includes(w))); };
const hasAny = (text, list) => list.some((x) => text.includes(x));

const PLEASE = ['please', 'pls', 'plz', 'plis', 'plez', 'pleaseee', 'pleasee', 'plss', 'porfa', 'por favor', 'bitte', 'svp', 'per favore', 'pliz'];
const GREET = ['hi', 'hello', 'hey', 'heyy', 'yo', 'hola', 'sup', 'howdy', 'hallo', 'bonjour', 'salam', 'hii', 'hiii', 'helo', 'wassup', 'ciao', 'ola', 'oi'];
const FOOD = ['pizza', 'burger', 'taco', 'tacos', 'cake', 'fries', 'chips', 'pasta', 'sushi', 'cheese', 'chicken', 'cookie', 'cookies', 'donut',
  'sandwich', 'noodles', 'ramen', 'rice', 'apple', 'banana', 'chocolate', 'kebab', 'bread', 'candy', 'nuggets', 'icecream', 'ice cream', 'popcorn', 'hotdog', 'pancake', 'waffle'];
const FOOD_EMOJI = ['🍕', '🍔', '🌮', '🍰', '🎂', '🍟', '🍝', '🍣', '🧀', '🍗', '🍪', '🍩', '🥪', '🍜', '🍚', '🍎', '🍌', '🍫', '🥙', '🍞', '🍬', '🍦', '🍿', '🌭', '🥞', '🧇'];
const COLOURS = ['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'black', 'white', 'brown', 'grey', 'gray', 'gold', 'silver', 'rainbow'];
const ANIMALS = ['cat', 'dog', 'pigeon', 'bird', 'cow', 'horse', 'fish', 'duck', 'frog', 'monkey', 'lion', 'tiger', 'bear', 'pig', 'goat', 'sheep', 'chicken',
  'rabbit', 'bunny', 'fox', 'wolf', 'shark', 'snake', 'mouse', 'rat', 'hamster', 'panda', 'penguin', 'owl', 'goose', 'capybara', 'dino', 'dinosaur'];
const ANIMAL_EMOJI = ['🐱', '🐈', '🐶', '🐕', '🐦', '🕊', '🐮', '🐴', '🐟', '🦆', '🐸', '🐒', '🐵', '🦁', '🐯', '🐻', '🐷', '🐐', '🐑', '🐔', '🐰', '🦊', '🐺', '🦈', '🐍', '🐭', '🐹', '🐼', '🐧', '🦉', '🦖'];
const WINTER = ['snow', 'cold', 'christmas', 'xmas', 'santa', 'winter', 'freezing', 'ice', 'frozen', 'snowman', 'sleigh', 'reindeer', 'jingle', 'elf', 'presents', 'merry'];
const WINTER_EMOJI = ['❄', '⛄', '☃', '🎄', '🎅', '🤶', '🦌', '🧣', '🧤', '🌨'];
const SPOOKY = ['ghost', 'spooky', 'boo', 'pumpkin', 'witch', 'zombie', 'vampire', 'skeleton', 'halloween', 'scary', 'monster'];
const SPOOKY_EMOJI = ['🎃', '👻', '💀', '🦇', '🕷', '🧟', '🧛', '🧙'];
const SUMMER = ['sun', 'sunny', 'beach', 'hot', 'summer', 'swim', 'pool', 'holiday', 'vacation', 'icecream', 'sea'];
const SUMMER_EMOJI = ['☀', '🌞', '🏖', '🌊', '🍦', '😎', '🩴', '🌴'];
const LOVE = ['love', 'heart', 'valentine', 'cute', 'crush', 'kiss', 'luv'];
const LOVE_EMOJI = ['❤', '💕', '💖', '💗', '💘', '😍', '🥰', '😘', '💌'];

const vowels = 'aeiou';
const winterMonth = (m) => m === 11 || m === 0 || m === 1;

export const RULES = [
  { id: 'letterE', weight: 1.4, text: () => 'only names with the letter E get in!',
    check: (v) => (fold(nameOf(v)).includes('e') ? { pass: true, why: `${q(v)} has an E ✔` } : { pass: false, why: `${q(v)} has no E ✘` }) },
  { id: 'letter', weight: 1.2, param: (r) => 'AOIRSNLTMYKDB'[Math.floor(r() * 13)],
    text: (p) => `only names with the letter ${p} get in!`,
    check: (v, c, p) => (fold(nameOf(v)).includes(p.toLowerCase()) ? { pass: true, why: `${q(v)} has an ${p} ✔` } : { pass: false, why: `${q(v)} has no ${p} ✘` }) },
  { id: 'please', hint: 'say PLEASE 🙏', weight: 1.4, text: () => 'only people who said PLEASE get in!',
    check: (v) => (anyComment(v, (t) => hasWord(t, PLEASE)) ? { pass: true, why: 'They said please ✔' } : { pass: false, why: 'Nobody said please ✘' }) },
  { id: 'longName', weight: 1.1, text: () => 'only people with more than 5 letters in their name get in!',
    check: (v) => { const n = lettersOf(nameOf(v)).length; return n > 5 ? { pass: true, why: `${q(v)} = ${n} letters ✔` } : { pass: false, why: `${q(v)} = only ${n} letter${n === 1 ? '' : 's'} ✘` }; } },
  { id: 'shortName', weight: 0.8, text: () => 'only SHORT names get in! 5 letters or less!',
    check: (v) => { const n = lettersOf(nameOf(v)).length; return n > 0 && n <= 5 ? { pass: true, why: `${q(v)} = ${n} letters ✔` } : { pass: false, why: `${q(v)} = ${n} letters. Too long ✘` }; } },
  { id: 'emoji', hint: 'comment an emoji 😎', weight: 1.2, text: () => 'only people who commented an emoji get in!',
    check: (v) => (anyComment(v, hasEmoji) ? { pass: true, why: 'Emoji spotted ✔' } : { pass: false, why: 'Not a single emoji ✘' }) },
  { id: 'recentJoin', weight: 1.0, text: () => 'only people who joined in the last minute get in!',
    check: (v, c) => { const s = Math.round((c.now - v.joinedAt) / 1000); return s <= 60 ? { pass: true, why: `Joined ${s}s ago ✔` } : { pass: false, why: `Joined ${fmtAgo(s)} ago ✘` }; } },
  { id: 'patient', weight: 0.7, text: () => 'only people who waited more than 2 minutes get in!',
    check: (v, c) => { const s = Math.round((c.now - v.joinedAt) / 1000); return s > 120 ? { pass: true, why: `Waited ${fmtAgo(s)} ✔` } : { pass: false, why: `Only waited ${fmtAgo(s)} ✘` }; } },
  { id: 'saidHuss', hint: 'say HUSS!', weight: 1.0, text: () => 'only people who said HUSS get in!',
    check: (v) => (anyComment(v, (t) => fold(t).includes('huss')) ? { pass: true, why: 'They said HUSS ✔' } : { pass: false, why: 'No HUSS heard ✘' }) },
  { id: 'greeting', hint: 'say hello 👋', weight: 0.9, text: () => 'only people who said HELLO get in! Manners!',
    check: (v) => (anyComment(v, (t) => hasWord(t, GREET) || hasAny(t, ['👋'])) ? { pass: true, why: 'They said hi ✔' } : { pass: false, why: 'No hello. Rude ✘' }) },
  { id: 'question', hint: 'ask a question ❓', weight: 0.7, text: () => 'only people who asked a question get in!',
    check: (v) => (anyComment(v, (t) => /[?？¿]/.test(t)) ? { pass: true, why: 'Question mark found ✔' } : { pass: false, why: 'No question asked ✘' }) },
  { id: 'caps', hint: 'SHOUT IN CAPS 📢', weight: 0.8, text: () => 'only people who SHOUTED IN CAPITALS get in!',
    check: (v) => (anyComment(v, (t) => { const L = lettersOf(t).join(''); return L.length >= 3 && L === L.toUpperCase() && L !== L.toLowerCase(); }) ? { pass: true, why: 'ALL CAPS ✔' } : { pass: false, why: 'too quiet ✘' }) },
  { id: 'chatty', hint: 'comment 3 times 💬', weight: 0.8, text: () => 'only people who commented 3 times get in!',
    check: (v) => { const n = (v.comments || []).length; return n >= 3 ? { pass: true, why: `${n} comments ✔` } : { pass: false, why: `Only ${n} comment${n === 1 ? '' : 's'} ✘` }; } },
  { id: 'quiet', weight: 0.6, text: () => 'only the QUIET ones get in! One comment only!',
    check: (v) => { const n = (v.comments || []).length; return n <= 1 ? { pass: true, why: `${n} comment ✔` } : { pass: false, why: `${n} comments. Too chatty ✘` }; } },
  { id: 'tapped', hint: 'tap the screen ❤️', weight: 0.6, text: () => 'only people who tapped the screen get in!',
    check: (v) => (v.likes > 0 ? { pass: true, why: `${v.likes} taps ✔` } : { pass: false, why: 'Zero taps ✘' }) },
  { id: 'follower', weight: 0.5, text: () => 'only people who followed today get in!',
    check: (v) => (v.followed ? { pass: true, why: 'New follower ✔' } : { pass: false, why: 'Not followed today ✘' }) },
  { id: 'sharer', weight: 0.4, text: () => 'only people who shared the LIVE get in!',
    check: (v) => (v.shared ? { pass: true, why: 'Shared the LIVE ✔' } : { pass: false, why: 'Never shared ✘' }) },
  { id: 'vowelStart', weight: 0.9, text: () => 'only names that START with a vowel get in! A, E, I, O, U!',
    check: (v) => { const f = fold(lettersOf(nameOf(v))[0] || ''); return vowels.includes(f) && f ? { pass: true, why: `${q(v)} starts with ${f.toUpperCase()} ✔` } : { pass: false, why: `${q(v)} starts with ${(f || '?').toUpperCase()} ✘` }; } },
  { id: 'doubleLetter', weight: 0.8, text: () => 'only names with a DOUBLE letter get in! Like Anna!',
    check: (v) => { const m = fold(nameOf(v)).match(/(\p{L})\1/u); return m ? { pass: true, why: `${q(v)} has "${m[0]}" ✔` } : { pass: false, why: `${q(v)}: no double letter ✘` }; } },
  { id: 'numberName', weight: 0.7, text: () => 'only names with a NUMBER in them get in!',
    check: (v) => { const nm = (v.name || '') + ' ' + (v.nickname || ''); const m = nm.match(/\d/); return m ? { pass: true, why: `Has a ${m[0]} ✔` } : { pass: false, why: 'No numbers ✘' }; } },
  { id: 'longComment', hint: 'write 25+ letters ✍️', weight: 0.8, text: () => 'only people who wrote a LONG comment get in! 25 letters!',
    check: (v) => { const n = Math.max(0, ...(v.comments || []).map((c) => [...(c.text || '')].length)); return n >= 25 ? { pass: true, why: `${n} characters ✔` } : { pass: false, why: `Only ${n} characters ✘` }; } },
  { id: 'food', hint: 'say a food! 🍕', weight: 0.8, text: () => 'only HUNGRY people get in! Say a food!',
    check: (v) => (anyComment(v, (t) => hasWord(t, FOOD) || hasAny(t, FOOD_EMOJI)) ? { pass: true, why: 'Food mentioned ✔' } : { pass: false, why: 'No food mentioned ✘' }) },
  { id: 'colour', hint: 'say a colour 🎨', weight: 0.7, text: () => 'only people who said a COLOUR get in!',
    check: (v) => (anyComment(v, (t) => hasWord(t, COLOURS)) ? { pass: true, why: 'Colour spotted ✔' } : { pass: false, why: 'No colours ✘' }) },
  { id: 'animal', hint: 'name an animal 🐶', weight: 0.7, text: () => 'only ANIMAL lovers get in! Name an animal!',
    check: (v) => (anyComment(v, (t) => hasWord(t, ANIMALS) || hasAny(t, ANIMAL_EMOJI)) ? { pass: true, why: 'Animal spotted ✔' } : { pass: false, why: 'No animals ✘' }) },
  { id: 'evenName', weight: 0.6, text: () => 'only names with an EVEN number of letters get in!',
    check: (v) => { const n = lettersOf(nameOf(v)).length; return n % 2 === 0 && n > 0 ? { pass: true, why: `${n} letters, even ✔` } : { pass: false, why: `${n} letters, odd ✘` }; } },
  { id: 'hostLetter', weight: 0.6, when: (c) => !!c.hostInitial, text: (p, c) => `only names that start with ${c.hostInitial}, like the boss, get in!`,
    check: (v, c) => { const f = fold(lettersOf(nameOf(v))[0] || ''); return f === fold(c.hostInitial) ? { pass: true, why: `${q(v)} starts with ${c.hostInitial} ✔` } : { pass: false, why: `${q(v)} starts with ${(f || '?').toUpperCase()} ✘` }; } },
  // ── seasonal (only offered in their months) ──
  { id: 'winter', hint: 'say a winter word ❄️', weight: 1.2, when: (c) => winterMonth(c.month), text: () => 'only people who said a WINTER word get in! Snow! Santa! ❄️',
    check: (v) => (anyComment(v, (t) => hasWord(t, WINTER) || hasAny(t, WINTER_EMOJI)) ? { pass: true, why: 'Winter word ✔' } : { pass: false, why: 'Not festive enough ✘' }) },
  { id: 'spooky', hint: 'say something spooky 🎃', weight: 1.2, when: (c) => c.month === 9, text: () => 'only SPOOKY people get in! Say something scary! 🎃',
    check: (v) => (anyComment(v, (t) => hasWord(t, SPOOKY) || hasAny(t, SPOOKY_EMOJI)) ? { pass: true, why: 'Spooky ✔' } : { pass: false, why: 'Not spooky ✘' }) },
  { id: 'summer', hint: 'say a summer word ☀️', weight: 1.0, when: (c) => c.month >= 5 && c.month <= 7, text: () => 'only people who said a SUMMER word get in! ☀️',
    check: (v) => (anyComment(v, (t) => hasWord(t, SUMMER) || hasAny(t, SUMMER_EMOJI)) ? { pass: true, why: 'Summer vibes ✔' } : { pass: false, why: 'No summer vibes ✘' }) },
  { id: 'love', hint: 'say LOVE ❤️', weight: 1.0, when: (c) => c.month === 1, text: () => 'only people who said LOVE or ❤️ get in!',
    check: (v) => (anyComment(v, (t) => hasWord(t, LOVE) || hasAny(t, LOVE_EMOJI)) ? { pass: true, why: 'Love spotted ✔' } : { pass: false, why: 'No love ✘' }) },
];

function fmtAgo(s) { if (s < 60) return `${s}s`; const m = Math.floor(s / 60), r = s % 60; return r ? `${m}m ${r}s` : `${m}m`; }

/** Which rule ids are switched on by config.rules (null = all; array = only those; object = id → bool; {enabled|disabled}). */
export function enabledRules(cfgRules) {
  const all = RULES.map((r) => r.id);
  if (cfgRules == null) return new Set(all);
  if (Array.isArray(cfgRules)) return new Set(cfgRules.filter((id) => all.includes(id)));
  if (typeof cfgRules === 'object') {
    if (Array.isArray(cfgRules.enabled)) return new Set(cfgRules.enabled.filter((id) => all.includes(id)));
    const s = new Set(all);
    if (Array.isArray(cfgRules.disabled)) cfgRules.disabled.forEach((id) => s.delete(id));
    for (const [k, v] of Object.entries(cfgRules)) if (all.includes(k) && v === false) s.delete(k);
    return s;
  }
  return new Set(all);
}

/** Rule picker: weighted random among enabled rules that apply now, never one of the last 4 used. */
export function makeRulePicker(cfgRules, rand = Math.random) {
  const on = enabledRules(cfgRules);
  const recent = [];
  return function pick(ctx) {
    let pool = RULES.filter((r) => on.has(r.id) && (!r.when || r.when(ctx)));
    if (!pool.length) pool = RULES.filter((r) => r.id === 'letterE');
    const fresh = pool.filter((r) => !recent.includes(r.id));
    if (fresh.length) pool = fresh;
    const total = pool.reduce((a, r) => a + r.weight, 0);
    let x = rand() * total, rule = pool[pool.length - 1];
    for (const r of pool) { x -= r.weight; if (x <= 0) { rule = r; break; } }
    recent.push(rule.id); if (recent.length > 4) recent.shift();
    const p = rule.param ? rule.param(rand) : null;
    return { rule, id: rule.id, hint: rule.hint || '', param: p, text: rule.text(p, ctx), check: (v, c) => rule.check(v, c, p) };
  };
}
