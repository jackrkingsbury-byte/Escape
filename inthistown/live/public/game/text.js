// Text helpers: profanity filter, safe display strings, TTS cleanup, emoji detection.
//
// Everything a viewer typed (comment, nickname) goes through cleanForDisplay() before it is drawn and through
// cleanForSpeech() before the narrator reads it. The word list is deliberately short and blunt: it catches the
// common English swears/slurs and their l33t spellings. Matching is per word (after folding l33t/repeats), so
// "Scunthorpe" or "class" are not hit. Masked words are drawn as "★★★★" and spoken as "beep".

// Two lists. SWEARS = everyday swearing: masked by default, but a viewer's COMMENT may keep them when the streamer
// allows it (config chat.swearing "allow": the reader says them, the screen shows them). ALWAYS = slurs, hate,
// sexual words, violence / self-harm: masked everywhere, whatever the setting.
const SWEARS = [
  'fuck', 'fuk', 'fck', 'fucker', 'fucking', 'motherfucker', 'shit', 'shitty', 'bullshit', 'bitch', 'bitches', 'bastard',
  'asshole', 'arsehole', 'ass', 'arse', 'dick', 'dickhead', 'twat', 'wanker', 'wank', 'prick',
  'bollocks', 'piss', 'pissed', 'damn', 'goddamn', 'crap', 'stfu', 'wtf',
  // common dodges ("biatch", "fcuk", "sht"); v→u / ph→f spellings are folded in isBadWord()
  'biatch', 'biotch', 'beatch', 'fcuk', 'fuq', 'fuc', 'sht', 'shyt', 'azz', 'a55', 'btch', 'phuk',
];
const ALWAYS = [
  'cock', 'cunt', 'pussy', 'slut', 'whore', 'hoe', 'tits', 'boobs', 'porn', 'sex', 'sexy',
  'nude', 'nudes', 'horny', 'cum', 'jizz', 'dildo', 'rape', 'rapist', 'nazi', 'hitler', 'kys', 'retard', 'retarded',
  'nigger', 'nigga', 'niga', 'nibba', 'faggot', 'fag', 'dyke', 'tranny', 'spic', 'chink', 'kike', 'paki', 'coon', 'gook',
  'wetback', 'beaner', 'raghead', 'towelhead', 'simp', 'milf', 'onlyfans', 'pedo', 'pedophile', 'cnt', 'nazism',
];
// prefixes that are bad wherever they start a word ("fuckkkk", "shitpost", "niggas")
const SWEAR_PREFIX = ['fuck', 'shit', 'bitch', 'motherf', 'dickh'];
const ALWAYS_PREFIX = ['cunt', 'nigg', 'fagg', 'pussy', 'whore', 'slut', 'rapis', 'pedo'];
// slur / hate stems that are masked ANYWHERE inside a word, so they cannot hide by being glued to other letters
// ("fucknigger", "bigretard", "xxkikexx"). Only stems that are (almost) never part of a normal word: "rape" (grape),
// "coon" (raccoon), "paki" (Pakistan), "spic" (spice), "pedo" (torpedo), "rapist" (therapist) stay whole-word only.
// The rare innocent hit ("snigger", "Scunthorpe") is masked too: better than a slur read out on the stream.
const ALWAYS_INSIDE = ['nigger', 'nigga', 'niggah', 'nigguh', 'faggot', 'fagot', 'kike', 'tranny', 'wetback', 'beaner',
  'raghead', 'towelhead', 'retard', 'cunt', 'whore', 'slut', 'dildo', 'hitler', 'nazi', 'jizz', 'onlyfans', 'pedophil'];
const SWEAR_SET = new Set(SWEARS), ALWAYS_SET = new Set(ALWAYS);
/** is this one of the everyday swears (not a slur / sexual / hate word)? — for tests and the README table */
export const SWEAR_WORDS = Object.freeze([...SWEARS]);

const LEET = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b', '9': 'g', '|': 'i' };
/** fold a word for matching: lower case, l33t → letters, strip non-letters, squeeze repeats ("fuuuuck" → "fuck") */
function fold(w) {
  let s = '';
  for (const ch of w.toLowerCase()) s += LEET[ch] ?? ch;
  s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  return s.replace(/(.)\1+/g, '$1');
}
function foldKeep(w) {   // same but keeps doubles ("ass" must stay "ass")
  let s = '';
  for (const ch of w.toLowerCase()) s += LEET[ch] ?? ch;
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
}
/** sound-alike spellings people use to dodge filters: "fvck" (v→u), "phuck" (ph→f), "kunt" (k→c at the start) */
const soundAlikes = (s) => [s.replace(/v/g, 'u'), s.replace(/ph/g, 'f'), s.replace(/ph/g, 'f').replace(/v/g, 'u'), s.replace(/^k/, 'c')];
function listHit(a, b, set, prefixes) {
  if (set.has(a) || set.has(b)) return true;
  // drop a trailing plural / -ing / -er
  for (const s of [a, b]) for (const suf of ['s', 'es', 'ing', 'in', 'er', 'ers', 'ed', 'y', 'z']) if (s.endsWith(suf) && set.has(s.slice(0, -suf.length))) return true;
  return prefixes.some((p) => a.startsWith(p) || b.startsWith(p));
}
// real words that happen to hold one of those stems: taken out before the "inside" check
const INSIDE_OK = /scunthorpe|snigger|retardant/g;
// short stems that also START real names ("Nazir", "Nazia", "Nazim", "@Nazih", "Kikelomo"): inside a word they count
// only at its END ("lolnazi", "dumbkike", "…nazis"); the whole word and its plural are caught by the lists as usual
const END_ONLY = new Map([['nazi', /nazi[sz]?$/], ['kike', /kike[sz]?$/]]);
const inside = (s) => {
  const t = s.replace(INSIDE_OK, '');
  return ALWAYS_INSIDE.some((x) => (END_ONLY.has(x) ? END_ONLY.get(x).test(t) : t.includes(x)));
};
// "who're", "nazi's": a contraction / possessive is checked as its word ("who're" is not "whore"; "nazi's" still is)
const CONTRACTION = /^([\p{L}\d@$!|+]+)['’](re|s|ll|ve|d|t|m)$/iu;
function badFolded(a, b, allowSwears) {
  return listHit(a, b, ALWAYS_SET, ALWAYS_PREFIX) || inside(a) || inside(b)
    || (!allowSwears && listHit(a, b, SWEAR_SET, SWEAR_PREFIX));
}
// what glues words together without a space: "fuck-nigger", "fuck,nigger", "shit_cunt", "a/b" (not the l33t
// characters ! @ $ | + 1 3 …, which spell letters)
const GLUE_RE = /[-_,.;:/\\'"()*~^&#%=?<>[\]{}…–—·•]+/u;
/**
 * Is `w` a word to mask? opts.allowSwears: everyday swears pass (only for a viewer's comment when the streamer
 * allows swearing); slurs / sexual / hate words are masked either way. Default: everything on both lists is masked.
 */
export function isBadWord(w, { allowSwears = false } = {}) {
  const c = CONTRACTION.exec(String(w || '').trim());
  if (c) return isBadWord(c[1], { allowSwears });
  const a = foldKeep(w), b = fold(w);
  if (!a) return false;
  if (badFolded(a, b, allowSwears)) return true;
  // glued words: each part on its own too ("fuck-nigger" with swears allowed: the "nigger" part is still bad)
  if (GLUE_RE.test(w)) {
    const parts = String(w).split(GLUE_RE).filter(Boolean);
    if (parts.length > 1 && parts.some((p) => isBadWord(p, { allowSwears }))) return true;
  }
  // sound-alike variants: only when the word actually contains one of the swapped letters (cheap, and avoids
  // false hits like "kind" → "cind"); the result must still match the list exactly or by prefix
  if (!/[vk]|ph/.test(a)) return false;
  const va = soundAlikes(a), vb = soundAlikes(b);
  return va.some((x, i) => x !== a && badFolded(x, vb[i], allowSwears));
}

/** Does any word in the text match the bad list? (opts.allowSwears: see isBadWord) */
export function hasProfanity(text = '', opts = {}) {
  const t = String(text);
  // split at punctuation AND (so l33t "sh!t" / "@ss" stay whole) at spaces only
  return t.split(/[\s.,;:!?"'()[\]{}<>/\\-]+/).some((w) => isBadWord(w, opts))
    || t.split(/\s+/).some((w) => isBadWord(w.replace(/^[^\p{L}\p{N}@$!|+]+|[^\p{L}\p{N}]+$/gu, ''), opts));
}

const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b\S+\.(?:com|net|org|io|gg|tv|ly|me|co|xyz|ru|link|shop)(?:\/\S*)?\b/gi;
/** mask bad words (keeps punctuation/emoji), drop links, collapse whitespace, cut to `max` characters */
export function cleanForDisplay(text = '', max = 90) {
  let s = String(text ?? '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ');
  s = s.replace(URL_RE, '🔗');
  s = s.replace(/[^\s]+/g, (w) => {
    // keep leading/trailing punctuation & emoji, test the core
    const m = w.match(/^([^\p{L}\p{N}@$!|+]*)(.*?)([^\p{L}\p{N}]*)$/u);
    const core = m ? m[2] : w;
    if (core && isBadWord(core)) return (m ? m[1] : '') + '★'.repeat(Math.min(5, Math.max(3, core.length))) + (m ? m[3] : '');
    return w;
  });
  s = s.replace(/(.)\1{5,}/gu, '$1$1$1$1').replace(/\s+/g, ' ').trim();     // "aaaaaaaa" → "aaaa"
  const chars = [...s];
  if (chars.length > max) s = chars.slice(0, max - 1).join('').trimEnd() + '…';
  return s;
}

/** a name tag string: nickname (or @handle), filtered, max 18 chars */
export function cleanName(user) {
  const raw = (user && (user.nickname || user.name || user.uniqueId)) || 'viewer';
  let s = cleanForDisplay(raw, 18);
  if (!s || /^★+$/.test(s.replace(/\s/g, ''))) s = (user && user.name && !hasProfanity(user.name)) ? cleanForDisplay(user.name, 18) : 'viewer';
  return s || 'viewer';
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const EMOJI_ALL = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}‍️⃣]/gu;
export function hasEmoji(text = '') { return EMOJI_RE.test(String(text)); }

/** text for the narrator: filtered (bad words → "beep"), no emoji/links/symbol spam, ≤ max chars, ends at a word */
export function cleanForSpeech(text = '', max = 110, opts = {}) {
  let s = String(text ?? '').replace(URL_RE, ' link ').replace(EMOJI_ALL, ' ');
  s = s.replace(/[^\s]+/g, (w) => (isBadWord(w.replace(/[^\p{L}\p{N}@$!|+]/gu, ''), opts) ? 'beep' : w));
  s = s.replace(/[#*_~^<>{}[\]\\|=`]+/g, ' ').replace(/(.)\1{3,}/gu, '$1$1$1').replace(/\s+/g, ' ').trim();
  if (s.length > max) { s = s.slice(0, max); const sp = s.lastIndexOf(' '); if (sp > max * 0.6) s = s.slice(0, sp); s += '…'; }
  return s;
}

/** letters only (any script) — for "name length" style rules */
export const lettersOf = (s = '') => [...String(s)].filter((c) => /\p{L}/u.test(c));

/** escape for innerHTML */
export function esc(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** is this comment the join command? ("!join", "! join", "!JOIN pls") */
export function isJoinCommand(text = '', cmd = '!join') {
  const c = String(cmd || '!join').toLowerCase().replace(/\s+/g, '');
  return String(text).toLowerCase().replace(/\s+/g, '').startsWith(c);
}
