// Every viewer gets their OWN voice (pure, no DOM: used by audio.js / game.js AND by the node tests).
//
//   pickViewerVoice(username, voices, opts) → { name, pitch, rate, index, pool }
//
// • deterministic: hash(username) picks the voice and a pitch / speed offset, so the same person sounds the same
//   every time (and every stream), on the same PC
// • natural voices first: when the browser has "Online (Natural)" / neural voices (Edge has many), only those are
//   used; English voices before other languages
// • Gus and his cousin keep their own voices: their voice names are left out of the pool whenever another voice is
//   left (with only 2-3 Windows voices a viewer may share a voice with Gus; then the pitch is pushed away from his)
// • the pitch / rate offset makes people sound different even when everybody shares the same 2-3 voices
//
// `voices`: SpeechSynthesisVoice-like objects { name, lang } or plain name strings (the server's Windows voices).

/** FNV-1a over the lower-cased name → unsigned 32-bit (stable across browsers and Node) */
export function voiceSeed(name = '') {
  let h = 2166136261;
  for (const ch of String(name).trim().toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  // final avalanche so neighbouring names ("ana1", "ana2") land far apart
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return h >>> 0;
}

const NATURAL = /natural|neural|online|premium|enhanced|wavenet/i;
/** a voice's name + language (strings from the server have no lang: Windows' built-in voices are English) */
function norm(v) {
  if (typeof v === 'string') return { name: v, lang: /english|david|zira|mark|hazel|george|susan|james|catherine|heera|ravi|linda|richard/i.test(v) ? 'en' : '' };
  return { name: String(v?.name || ''), lang: String(v?.lang || '') };
}
export const isEnglish = (v) => /^en\b|^en[-_]/i.test(norm(v).lang) || (!norm(v).lang && /english/i.test(norm(v).name));
export const isNatural = (v) => NATURAL.test(norm(v).name);

/**
 * The voices viewers are drawn from, best first and in a stable order (sorted by name, so the order the browser lists
 * them in does not matter): natural English → English → natural other → everything.
 */
export function voicePool(voices = [], { avoid = [] } = {}) {
  const list = (voices || []).filter((v) => norm(v).name);
  const uniq = [...new Map(list.map((v) => [norm(v).name, v])).values()].sort((a, b) => (norm(a).name < norm(b).name ? -1 : norm(a).name > norm(b).name ? 1 : 0));
  const av = new Set((avoid || []).filter(Boolean).map((n) => String(n).toLowerCase()));
  const tiers = [
    uniq.filter((v) => isEnglish(v) && isNatural(v)),
    uniq.filter((v) => isEnglish(v)),
    uniq.filter((v) => isNatural(v)),
    uniq,
  ];
  for (const t of tiers) {
    if (!t.length) continue;
    const without = t.filter((v) => !av.has(norm(v).name.toLowerCase()));
    // keep Gus's / the cousin's voice out, unless that would leave nobody (then share, and the pitch differs)
    return without.length ? without : t;
  }
  return [];
}

/**
 * The voice for one viewer.
 * @param username  the viewer's unique handle (or display name)
 * @param voices    available voices (objects with name/lang, or name strings)
 * @param opts      { avoid: [voice names of Gus / the guest], baseRate, basePitch, spread (0..1, default 1),
 *                    keepAway: [{ name, pitch }] — a viewer on the same voice as Gus is pushed ≥ 0.18 pitch away }
 * @returns { name|null, pitch, rate, index, pool }  (name null = no voices: the browser default voice is used)
 */
export function pickViewerVoice(username, voices = [], { avoid = [], baseRate = 1, basePitch = 1, spread = 1, keepAway = [] } = {}) {
  const h = voiceSeed(username || '?');
  const pool = voicePool(voices, { avoid });
  const index = pool.length ? h % pool.length : -1;
  const name = index >= 0 ? norm(pool[index]).name : null;
  const sp = Math.max(0, Math.min(1.5, Number(spread) || 0));
  // 9 pitch steps (−0.28 … +0.28) and 7 speed steps (−0.12 … +0.12) from other bits of the hash
  let pitch = Number(basePitch || 1) + (((h >>> 8) % 9) - 4) * 0.07 * sp;
  const rate = Number(baseRate || 1) + (((h >>> 16) % 7) - 3) * 0.04 * sp;
  for (const k of keepAway || []) {
    if (!k || !name || String(k.name || '').toLowerCase() !== name.toLowerCase()) continue;
    const kp = Number(k.pitch ?? 1);
    if (Math.abs(pitch - kp) < 0.18) pitch = kp + (pitch >= kp ? 0.18 : -0.18) * (kp > 1.6 ? -1 : 1);
  }
  const clampP = (x) => Math.round(Math.max(0.5, Math.min(1.7, x)) * 100) / 100;
  const clampR = (x) => Math.round(Math.max(0.75, Math.min(1.3, x)) * 100) / 100;
  return { name, pitch: clampP(pitch), rate: clampR(rate), index, pool: pool.length };
}
