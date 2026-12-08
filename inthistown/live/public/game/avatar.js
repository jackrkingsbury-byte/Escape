// Viewer → toy-block character spec, generated deterministically from the username.
//
// Same username → same character every stream (skin, hair, top, accessory). Palettes follow src/cast.js
// (extraSpecs) so viewers look like they belong in the channel's town. The engine's own rng() is reused.

import { rng } from '/src/lib/util.js';

const SKINS = ['#f1c7a1', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#f4d0b5', '#a86b4a', '#6b4226', '#d9a074', '#e9b99a'];
const HAIRS = ['short', 'curly', 'spiky', 'bun', 'long', 'afro', 'fade', 'short', 'long', 'puffs', 'tallBun', 'bald', 'grandpa'];
const HAIRC = ['#1a120c', '#3b2416', '#7a4a24', '#c0392b', '#e8c46a', '#2b1d14', '#d97b2b', '#111111', '#5a3424', '#e8e8e8', '#ff4fa3', '#4fb3ff'];
const TOPS = ['tee', 'tee', 'hoodie', 'dress', 'tee', 'cardigan', 'jumper', 'hoodie', 'suit'];
const BRIGHT = ['#ff4fa3', '#ffd23f', '#3ee0c8', '#8a5cff', '#ff7a2f', '#4fb3ff', '#5bd65b', '#ff5a5a', '#f2f2f2', '#ffa6d1', '#1f8f8a', '#d9a62e', '#3f6fb8'];
const BOTTOMS = ['#2f4d8a', '#3a3d46', '#55575e', '#7a6a58', '#1d1d22', '#4a7a4a', '#3c4a63', '#6b3f5e'];
const EMB = [null, 'star', 'stripe', 'heart', 'number', null, 'star', 'heart'];
const ACCS = ['sunglasses', 'glasses', 'cap', 'chain', 'headphones', 'partyHat', 'bowtie', 'mustache', 'beard', 'headphonesOn'];
const SHOES = ['#f2f2f2', '#1d1d22', '#ff4fa3', '#4fb3ff', '#ffd23f', '#6b4428'];

/** string → 31-bit seed (stable across browsers) */
export function seedFrom(str = '') {
  let h = 2166136261;
  for (const ch of String(str).toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2147483647 || 1;
}

/** the character spec for a viewer. `key` is the stable id (unique handle preferred). */
export function viewerSpec(key, { vip = false, lod } = {}) {
  const r = rng(seedFrom(key));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const top = pick(TOPS);
  const hairStyle = pick(HAIRS);
  const spec = {
    id: 'v_' + seedFrom(key),
    skin: pick(SKINS),
    hair: { style: hairStyle, color: hairStyle === 'grandpa' ? '#e8e8e8' : pick(HAIRC), tie: pick(BRIGHT) },
    top: { style: top, color: pick(BRIGHT), accent: pick(BRIGHT), emblem: top === 'suit' ? null : pick(EMB) },
    bottom: { style: top === 'dress' ? 'skirt' : (r() < 0.35 ? 'shorts' : 'pants'), color: pick(BOTTOMS) },
    shoes: pick(SHOES),
    accessories: r() < 0.55 ? [pick(ACCS)] : [],
    partyHatColor: pick(BRIGHT),
    number: 1 + Math.floor(r() * 99),
    scale: 0.88 + r() * 0.16,
    build: 0.92 + r() * 0.2,
    v2: true,
    // a 384 px painted face (the engine's v2 default is 1024): sharp enough for the gate close-up, ~7x less texture
    // memory per face — the engine keeps one per colour combo x expression (texgc.js frees the GPU copies)
    face: { scale: 1.2, stroke: 1.3, res: 384, sclera: true },
  };
  if (spec.accessories.includes('beard') || spec.accessories.includes('mustache')) spec.scale = Math.max(spec.scale, 0.96);
  if (vip) {
    // gold VIP outfit: gold suit, gold sash, top hat + shades. Hair/skin stay theirs so they're still recognisable.
    spec.id += '_vip';
    spec.top = { style: 'suit', color: '#e3a91b', accent: '#fff1a8', emblem: null };
    spec.bottom = { style: 'pants', color: '#7a5410' };
    spec.shoes = '#fff1a8';
    spec.accessories = ['topHat', 'sash', 'sunglasses'];
    spec.sashColor = '#fff6c8';
    spec.capColor = '#e3a91b';
  }
  if (lod) spec.lod = lod;
  return spec;
}
